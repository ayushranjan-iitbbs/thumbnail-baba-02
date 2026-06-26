// Force runtime execution — needs to read Firestore at request time
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST /api/coupon-validate
 *
 * Body: { code: string, userId?: string }
 *
 * Reads the coupon doc from Firestore (collection `coupons`, docId = code
 * uppercase) and validates:
 *   - exists + active flag is true
 *   - not expired (expiresAt timestamp in the future, or no expiry set)
 *   - usageLimit not exceeded (usageCount < usageLimit, or no limit set)
 *   - if oncePerUser is true, the user hasn't used this coupon before
 *
 * Returns the discount type ('percent' | 'flat') and value so the client
 * can show a live preview. The actual discount application happens
 * server-side again in /api/razorpay/create-order when the order is placed,
 * so a client bypassing this endpoint can't get a fake discount.
 */

import { NextRequest, NextResponse } from 'next/server';
import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

/* Re-use the same admin SDK initialization pattern as razorpay routes. */
let adminApp: App | null = null;
function getAdminApp(): App {
  if (adminApp) return adminApp;
  const existing = getApps();
  if (existing.length > 0) {
    adminApp = existing[0];
    return adminApp;
  }
  const svcJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!svcJson) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT env var is not set');
  }
  let svc: any;
  try {
    svc = JSON.parse(svcJson);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
  }
  adminApp = initializeApp({
    credential: cert({
      projectId: svc.project_id,
      clientEmail: svc.client_email,
      privateKey: (svc.private_key || '').replace(/\\n/g, '\n'),
    }),
  });
  return adminApp;
}

export async function POST(req: NextRequest) {
  try {
    const { code, userId } = await req.json();
    if (!code || typeof code !== 'string') {
      return NextResponse.json({ error: 'Coupon code is required' }, { status: 400 });
    }

    const normalizedCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,32}$/.test(normalizedCode)) {
      return NextResponse.json({ error: 'Invalid coupon format' }, { status: 400 });
    }

    const db = getFirestore(getAdminApp());
    const couponRef = db.collection('coupons').doc(normalizedCode);
    const snap = await couponRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: 'Coupon not found' }, { status: 404 });
    }
    const c = snap.data() || {};

    if (c.active === false) {
      return NextResponse.json({ error: 'This coupon is no longer active' }, { status: 400 });
    }

    // Expiry check — expiresAt is a Firestore timestamp or null
    if (c.expiresAt) {
      const expiresMs = c.expiresAt.toMillis ? c.expiresAt.toMillis() : Number(c.expiresAt);
      if (Date.now() > expiresMs) {
        return NextResponse.json({ error: 'This coupon has expired' }, { status: 400 });
      }
    }

    // Usage limit check
    if (typeof c.usageLimit === 'number' && c.usageLimit > 0) {
      const used = typeof c.usageCount === 'number' ? c.usageCount : 0;
      if (used >= c.usageLimit) {
        return NextResponse.json({ error: 'This coupon has reached its usage limit' }, { status: 400 });
      }
    }

    // Once-per-user check — look up the usage doc keyed by (couponCode, userId).
    if (c.oncePerUser === true && userId) {
      const usageId = `${normalizedCode}_${userId}`;
      const usageDoc = await db.collection('couponUsage').doc(usageId).get();
      if (usageDoc.exists) {
        return NextResponse.json({ error: 'You have already used this coupon' }, { status: 400 });
      }
    }

    // Validate type + value sanity
    const type = c.type === 'flat' ? 'flat' : 'percent';
    const value = Number(c.value);
    if (!Number.isFinite(value) || value <= 0) {
      return NextResponse.json({ error: 'Coupon is misconfigured' }, { status: 400 });
    }
    if (type === 'percent' && value > 100) {
      return NextResponse.json({ error: 'Coupon is misconfigured' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      code: normalizedCode,
      type,
      value,
      description: c.description || null,
    });
  } catch (e: any) {
    console.error('[coupon validate]', e);
    return NextResponse.json(
      { error: e?.message || 'Could not validate coupon' },
      { status: 500 },
    );
  }
}