// Force runtime execution — uses Firebase Admin SDK + reads request body
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST /api/auth/check-phone
 *
 * Body: { phone: string }  e.g. "+919876543210"
 *
 * Returns: { registered: boolean }
 *
 * Uses the Firebase Admin SDK (privileged access, bypasses security rules)
 * to look up whether a user document with this phone exists in Firestore.
 *
 * Called BEFORE Firebase Auth's signInWithPhoneNumber so we don't waste SMS
 * credits on unregistered numbers — and so users who type the wrong number
 * don't get a confusing "you got logged out" experience after the OTP.
 */

import { NextRequest, NextResponse } from 'next/server';
import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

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
  try {
    const body = await req.json();
    const phone = (body?.phone || '').trim();

    // Basic shape validation — must look like +91 followed by 10 digits
    if (!/^\+91\d{10}$/.test(phone)) {
      return NextResponse.json({ error: 'Invalid phone format' }, { status: 400 });
    }

    const db = getFirestore(getAdminApp());
    const snap = await db.collection('users').where('phone', '==', phone).limit(1).get();

    return NextResponse.json({ registered: !snap.empty });
  } catch (e: any) {
    console.error('[check-phone] error:', e);
    // On internal error, return registered: true so legitimate users aren't blocked.
    // The post-OTP existence check in AuthModal is still there as a backstop.
    return NextResponse.json(
      { registered: true, warning: 'Check skipped due to server error' },
      { status: 200 },
    );
  }
}