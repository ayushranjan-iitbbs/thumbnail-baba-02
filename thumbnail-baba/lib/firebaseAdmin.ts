import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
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

export function getAdminDb() {
  return getFirestore(getAdminApp());
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}

export async function verifyFirebaseIdToken(idToken?: string): Promise<DecodedIdToken> {
  if (!idToken) {
    throw new Error('Authentication token is missing');
  }
  return getAdminAuth().verifyIdToken(idToken);
}

export async function requireAdminUser(idToken?: string) {
  const decoded = await verifyFirebaseIdToken(idToken);
  const db = getAdminDb();
  const userSnap = await db.collection('users').doc(decoded.uid).get();
  const userData = userSnap.exists ? userSnap.data() : null;
  if (!userData || userData.role !== 'admin') {
    throw new Error('Unauthorized');
  }
  return decoded;
}
