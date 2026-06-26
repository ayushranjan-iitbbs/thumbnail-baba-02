import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb, requireAdminUser } from '@/lib/firebaseAdmin';
import { Timestamp } from 'firebase-admin/firestore';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function getBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) return null;
  const [scheme, token] = authHeader.split(' ');
  return scheme === 'Bearer' && token ? token : null;
}

async function requireAdmin(req: NextRequest) {
  const token = getBearerToken(req);
  if (!token) {
    throw new Error('Unauthorized');
  }
  await requireAdminUser(token);
}

function serializeCoupon(doc: any) {
  const data = doc.data() || {};
  return {
    id: doc.id,
    type: data.type || 'percent',
    value: Number(data.value) || 0,
    active: data.active !== false,
    oncePerUser: data.oncePerUser === true,
    description: data.description || null,
    usageLimit: typeof data.usageLimit === 'number' ? data.usageLimit : null,
    usageCount: typeof data.usageCount === 'number' ? data.usageCount : 0,
    expiresAt: data.expiresAt?.toMillis ? new Date(data.expiresAt.toMillis()).toISOString() : data.expiresAt || null,
    createdAt: data.createdAt?.toMillis ? new Date(data.createdAt.toMillis()).toISOString() : data.createdAt || null,
    updatedAt: data.updatedAt?.toMillis ? new Date(data.updatedAt.toMillis()).toISOString() : data.updatedAt || null,
  };
}

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const db = getAdminDb();
    const snapshot = await db.collection('coupons').get();
    const coupons: any[] = [];
    snapshot.forEach(doc => {
      coupons.push(serializeCoupon(doc));
    });
    return NextResponse.json({ ok: true, coupons });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Could not fetch coupons' }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
    const body = await req.json();
    const code = (body.code || '').trim().toUpperCase();
    const type = body.type === 'flat' ? 'flat' : 'percent';
    const value = Number(body.value);
    const active = body.active !== false;
    const oncePerUser = body.oncePerUser === true;
    const description = body.description?.trim() || null;
    const usageLimit = body.usageLimit != null && Number.isFinite(Number(body.usageLimit)) ? Number(body.usageLimit) : null;
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;

    if (!code || !/^[A-Z0-9_-]{2,32}$/.test(code)) {
      return NextResponse.json({ error: 'Invalid coupon code' }, { status: 400 });
    }
    if (!Number.isFinite(value) || value <= 0) {
      return NextResponse.json({ error: 'Coupon value must be a positive number' }, { status: 400 });
    }
    if (type === 'percent' && value > 100) {
      return NextResponse.json({ error: 'Percent value cannot exceed 100' }, { status: 400 });
    }

    const db = getAdminDb();
    const couponRef = db.collection('coupons').doc(code);
    const existing = await couponRef.get();
    const payload: any = {
      type,
      value,
      active,
      oncePerUser,
      description,
      updatedAt: Timestamp.now(),
    };

    if (usageLimit !== null) {
      payload.usageLimit = usageLimit;
    } else {
      payload.usageLimit = null;
    }

    if (expiresAt) {
      payload.expiresAt = Timestamp.fromDate(expiresAt);
    } else {
      payload.expiresAt = null;
    }

    if (!existing.exists) {
      payload.createdAt = Timestamp.now();
      payload.usageCount = 0;
    }

    await couponRef.set(payload, { merge: true });
    const saved = await couponRef.get();
    const coupon = serializeCoupon(saved);
    return NextResponse.json({ ok: true, coupon });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Could not save coupon' }, { status: 401 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireAdmin(req);
    const body = await req.json();
    const code = (body.code || '').trim().toUpperCase();
    if (!code || !/^[A-Z0-9_-]{2,32}$/.test(code)) {
      return NextResponse.json({ error: 'Invalid coupon code' }, { status: 400 });
    }
    const db = getAdminDb();
    await db.collection('coupons').doc(code).delete();
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Could not delete coupon' }, { status: 401 });
  }
}
