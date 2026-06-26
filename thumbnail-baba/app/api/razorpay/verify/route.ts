// Force runtime execution — these routes need request data + server-only APIs
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

/**
 * POST /api/razorpay/verify
 *
 * SECURITY-CRITICAL endpoint. After Razorpay's checkout completes, the browser
 * posts (paymentId, orderId, signature) back to us. We verify the HMAC and
 * credit the user based on the purpose set in the order's notes.
 *
 * Now handles three purposes:
 *   - 'coins'     — increments aiCoins balance
 *   - 'plan'      — upgrades to Pro for a duration + grants downloadAllowance
 *   - 'downloads' — adds to downloadAllowance (top-up packs)
 *
 * Coupon side-effects (if order has a couponCode in notes):
 *   - Increments coupons/{CODE}.usageCount by 1
 *   - Writes couponUsage/{CODE}_{userId} so oncePerUser checks work
 */

export const maxDuration = 20;

function getAdminDb() {
  if (!getApps().length) {
    const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!serviceAccount) {
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT env var not set. ' +
        'Admin: download a service account key from Firebase Console → Project Settings → Service Accounts → Generate new private key, ' +
        'then paste the entire JSON (single line) as FIREBASE_SERVICE_ACCOUNT in your env vars.'
      );
    }
    let parsed: any;
    try { parsed = JSON.parse(serviceAccount); }
    catch { throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON. Make sure you pasted the entire compact JSON on a single line.'); }
    initializeApp({ credential: cert(parsed) });
  }
  return getFirestore();
}

export async function POST(req: NextRequest) {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    return NextResponse.json({ error: 'Razorpay not configured' }, { status: 503 });
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return NextResponse.json({ error: 'Missing payment fields' }, { status: 400 });
  }

  /* Verify HMAC signature — proves the payment is real and not spoofed. */
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (expected !== razorpay_signature) {
    return NextResponse.json({ error: 'Signature mismatch — payment cannot be verified' }, { status: 400 });
  }

  /* Fetch the order from Razorpay so we can read notes (the source of truth
     for what was bought; the client can't be trusted to tell us). */
  const keyId = process.env.RAZORPAY_KEY_ID;
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  let order: any;
  try {
    const res = await fetch(`https://api.razorpay.com/v1/orders/${razorpay_order_id}`, {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (!res.ok) throw new Error(`Razorpay returned ${res.status}`);
    order = await res.json();
  } catch (e: any) {
    return NextResponse.json({ error: `Could not fetch order: ${e.message}` }, { status: 502 });
  }

  const notes = order?.notes || {};
  const userId = notes.userId;
  const purpose = notes.purpose;
  if (!userId) {
    return NextResponse.json({ error: 'Order missing userId in notes' }, { status: 400 });
  }

  let db;
  try { db = getAdminDb(); }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 503 }); }

  /* Idempotency — if we've already credited this payment, return the existing
     result rather than crediting twice. Razorpay's webhook + checkout handler
     can both fire for the same payment. */
  const paymentRef = db.collection('razorpayPayments').doc(razorpay_payment_id);
  const existing = await paymentRef.get();
  if (existing.exists) {
    return NextResponse.json({ ok: true, credited: existing.data()?.credited, idempotent: true });
  }

  const userRef = db.collection('users').doc(userId);
  const credited: any = {};

  if (purpose === 'coins') {
    /* AI coin purchase — increment both aiCoins (canonical) and coins (legacy)
       so old clients still see the credit. */
    const coins = parseInt(notes.coins || '0', 10);
    if (!coins) return NextResponse.json({ error: 'coins missing in order notes' }, { status: 400 });
    await userRef.update({
      aiCoins: FieldValue.increment(coins),
      coins: FieldValue.increment(coins),
    });
    credited.coins = coins;

  } else if (purpose === 'plan') {
    /* Subscription purchase — sets plan to 'pro' and extends proValidUntil.
       Also grants the plan's downloadAllowance (NEW: plans now have download
       quotas instead of being unlimited). Allowance STACKS — buying Pro while
       Standard is still active adds 1200 to the remaining quota. */
    const planId = notes.planId; // 'basic' | 'standard' | 'pro' (NEW) | legacy IDs
    const durationMonths = parseInt(notes.durationMonths || '0', 10);
    const downloadsToGrant = parseInt(notes.downloads || '0', 10);

    /* Fallback duration map for legacy plan IDs and safety net for new IDs
       if durationMonths wasn't passed in notes for some reason. */
    const FALLBACK_DURATIONS: Record<string, number> = {
      basic: 30,
      standard: 90,
      pro: 365,
      // legacy compatibility
      monthly: 30,
      sixmonth: 180,
      yearly: 365,
    };
    const FALLBACK_DOWNLOADS: Record<string, number> = {
      basic: 100,
      standard: 300,
      pro: 1200,
      monthly: 100,
      sixmonth: 300,
      yearly: 1200,
    };

    const days = durationMonths
      ? durationMonths * 30
      : (FALLBACK_DURATIONS[planId] || 30);
    const downloads = downloadsToGrant || FALLBACK_DOWNLOADS[planId] || 0;
    const durationMs = days * 24 * 60 * 60 * 1000;

    const now = Date.now();
    const userSnap = await userRef.get();
    const userData = userSnap.data() || {};
    const currentValidUntil = userData.proValidUntil;
    const startFrom = (currentValidUntil && currentValidUntil > now) ? currentValidUntil : now;
    const validUntil = startFrom + durationMs;

    await userRef.update({
      plan: 'pro',
      planTier: planId,                                       // 'basic' | 'standard' | 'pro' for UI badges
      proValidUntil: validUntil,
      proSince: userData.proSince || FieldValue.serverTimestamp(),
      downloadAllowance: FieldValue.increment(downloads),     // stacks on existing
      totalDownloadsGranted: FieldValue.increment(downloads), // lifetime stat
    });
    credited.plan = 'pro';
    credited.planTier = planId;
    credited.validUntil = validUntil;
    credited.downloadsGranted = downloads;

  } else if (purpose === 'downloads') {
    /* Download top-up pack — just bumps downloadAllowance. Does NOT change
       plan or validity. User can buy these even on free plan to get a few
       downloads without committing to a subscription. */
    const qty = parseInt(notes.downloadPackQty || '0', 10);
    if (!qty) return NextResponse.json({ error: 'downloadPackQty missing in order notes' }, { status: 400 });
    await userRef.update({
      downloadAllowance: FieldValue.increment(qty),
      totalDownloadsGranted: FieldValue.increment(qty),
    });
    credited.downloadsAdded = qty;

  } else {
    return NextResponse.json({ error: `Unknown purpose: ${purpose}` }, { status: 400 });
  }

  /* Record coupon usage if the order used one. We use a deterministic doc ID
     (CODE_userId) so the oncePerUser check is a simple existence test. */
  const couponCode = notes.couponCode;
  if (couponCode && typeof couponCode === 'string') {
    try {
      const couponRef = db.collection('coupons').doc(couponCode);
      const usageRef = db.collection('couponUsage').doc(`${couponCode}_${userId}`);
      await db.runTransaction(async (tx) => {
        tx.set(usageRef, {
          couponCode,
          userId,
          paymentId: razorpay_payment_id,
          orderId: razorpay_order_id,
          purpose,
          discount: parseInt(notes.couponDiscount || '0', 10),
          createdAt: FieldValue.serverTimestamp(),
        });
        tx.update(couponRef, { usageCount: FieldValue.increment(1) });
      });
    } catch (e) {
      console.warn('[verify] could not record coupon usage:', e);
      // Non-fatal — don't fail the credit
    }
  }

  /* Audit log + idempotency anchor */
  await paymentRef.set({
    userId,
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
    purpose,
    notes,
    credited,
    amount: order.amount,
    currency: order.currency,
    couponCode: couponCode || null,
    couponDiscount: parseInt(notes.couponDiscount || '0', 10) || null,
    createdAt: FieldValue.serverTimestamp(),
  });

  return NextResponse.json({ ok: true, credited });
}