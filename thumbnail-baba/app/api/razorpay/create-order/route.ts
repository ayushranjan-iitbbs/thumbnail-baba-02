// Force runtime execution — these routes need request data + server-only APIs
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

/**
 * POST /api/razorpay/create-order
 *
 * Creates a Razorpay order on the server. Now supports coupon codes which
 * are re-validated server-side and applied to the final amount.
 *
 * Body:
 *   {
 *     amount: number,                  // base price in INR (server may discount)
 *     purpose: 'coins' | 'plan' | 'downloads',
 *     planId?: 'basic' | 'standard' | 'pro',
 *     planName?: string,
 *     durationMonths?: number,
 *     downloads?: number,              // downloads granted by the plan
 *     coinPack?: { coins: number, price: number },
 *     downloadPack?: { downloads: number, price: number },
 *     couponCode?: string | null,
 *     userId: string,
 *   }
 *
 * Response:
 *   { orderId, amount (paise, post-discount), currency, keyId,
 *     originalAmount, discountApplied, couponCode? }
 */

export const maxDuration = 15;

const RAZORPAY_API = 'https://api.razorpay.com/v1/orders';

let adminApp: App | null = null;
function getAdminApp(): App {
  if (adminApp) return adminApp;
  const existing = getApps();
  if (existing.length > 0) { adminApp = existing[0]; return adminApp; }
  const svcJson = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!svcJson) throw new Error('FIREBASE_SERVICE_ACCOUNT env var is not set');
  let svc: any;
  try { svc = JSON.parse(svcJson); }
  catch { throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON'); }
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
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return NextResponse.json(
      { error: 'Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.' },
      { status: 503 },
    );
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const {
    amount,
    purpose,
    planId,
    planName,
    durationMonths,
    downloads,
    coinPack,
    downloadPack,
    couponCode,
    userId,
  } = body || {};

  if (typeof amount !== 'number' || amount < 1) {
    return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
  }
  if (!userId || typeof userId !== 'string') {
    return NextResponse.json({ error: 'userId is required' }, { status: 400 });
  }

  /* ── Re-validate the coupon server-side and compute the actual discount ──
     The client already validated it to show the preview, but we don't trust
     that — re-fetch the coupon doc, re-check active/expiry/usage limits, and
     compute the discount against `amount` again. If validation fails for any
     reason, we silently drop the coupon (rather than fail the whole order) so
     the user can still complete checkout at full price. */
  let finalAmount = amount;
  let discountApplied = 0;
  let resolvedCouponCode: string | null = null;
  let couponSnapshot: any = null;

  if (couponCode && typeof couponCode === 'string') {
    try {
      const db = getFirestore(getAdminApp());
      const normalized = couponCode.trim().toUpperCase();
      const couponSnap = await db.collection('coupons').doc(normalized).get();

      if (couponSnap.exists) {
        const c = couponSnap.data() || {};
        let usable = c.active !== false;
        if (c.expiresAt) {
          const exp = c.expiresAt.toMillis ? c.expiresAt.toMillis() : Number(c.expiresAt);
          if (Date.now() > exp) usable = false;
        }
        if (typeof c.usageLimit === 'number' && c.usageLimit > 0) {
          const used = typeof c.usageCount === 'number' ? c.usageCount : 0;
          if (used >= c.usageLimit) usable = false;
        }
        if (c.oncePerUser === true) {
          const usageDoc = await db.collection('couponUsage').doc(`${normalized}_${userId}`).get();
          if (usageDoc.exists) usable = false;
        }

        if (usable) {
          const type = c.type === 'flat' ? 'flat' : 'percent';
          const value = Number(c.value);
          if (Number.isFinite(value) && value > 0 && !(type === 'percent' && value > 100)) {
            let disc = type === 'percent'
              ? Math.round((amount * value) / 100)
              : value;
            disc = Math.min(disc, amount);
            finalAmount = amount - disc;
            discountApplied = disc;
            resolvedCouponCode = normalized;
            couponSnapshot = { type, value, ref: couponSnap.ref };
          }
        }
      }
    } catch (e) {
      console.warn('[create-order] coupon validation failed silently:', e);
      // Don't fail the order — proceed at full price
    }
  }

  // Razorpay expects amounts in paise. Minimum order = ₹1 = 100 paise.
  const amountInPaise = Math.max(100, Math.round(finalAmount * 100));

  const receipt = `tb_${userId.slice(0, 16)}_${Date.now()}`.slice(0, 40);

  /* Notes — verify endpoint reads these to know what to credit on success. */
  const notes: Record<string, string> = {
    userId,
    purpose: purpose || 'coins',
    originalAmount: String(amount),
    finalAmount: String(finalAmount),
  };
  if (planId) notes.planId = planId;
  if (planName) notes.planName = planName;
  if (durationMonths) notes.durationMonths = String(durationMonths);
  if (downloads) notes.downloads = String(downloads);
  if (coinPack?.coins) notes.coins = String(coinPack.coins);
  if (coinPack?.price) notes.coinPackPrice = String(coinPack.price);
  if (downloadPack?.downloads) notes.downloadPackQty = String(downloadPack.downloads);
  if (downloadPack?.price) notes.downloadPackPrice = String(downloadPack.price);
  if (resolvedCouponCode) {
    notes.couponCode = resolvedCouponCode;
    notes.couponDiscount = String(discountApplied);
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  try {
    const res = await fetch(RAZORPAY_API, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt,
        notes,
      }),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      return NextResponse.json(
        { error: e?.error?.description || `Razorpay returned ${res.status}` },
        { status: res.status },
      );
    }
    const order = await res.json();
    return NextResponse.json({
      orderId: order.id,
      amount: amountInPaise,
      currency: 'INR',
      keyId,
      originalAmount: amount,
      discountApplied,
      finalAmount,
      couponCode: resolvedCouponCode,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || 'Failed to create Razorpay order' },
      { status: 502 },
    );
  }
}