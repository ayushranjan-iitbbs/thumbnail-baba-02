import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth, setPersistence, browserLocalPersistence,
} from 'firebase/auth';
import {
  getFirestore, doc, setDoc, getDoc, serverTimestamp,
  initializeFirestore, persistentLocalCache,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);

/* Initialize Firestore with persistent cache so offline reads work */
let _db;
try {
  _db = initializeFirestore(app, {
    localCache: persistentLocalCache(),
  });
} catch {
  _db = getFirestore(app);
}
export const db = _db;

export const storage = getStorage(app);

if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch(() => {});
}

export interface UserData {
  uid: string;
  email: string | null;
  phone: string | null;
  displayName: string | null;
  photoURL: string | null;
  /* AI coins — spent on AI image generation. 1 coin per AI image in editor,
     5 coins per AI Thumbnail design. Purchased via the "Buy AI Credits" modal.
     Optional because legacy user docs created before this field existed only
     have `coins`. The auth store's normalizeUser() fills aiCoins in on load. */
  aiCoins?: number;
  /* Legacy field kept for backward compatibility — old user docs have `coins`
     instead of `aiCoins`. The auth store normalizes this on load. */
  coins?: number;
  /* Subscription plan — gates DOWNLOAD access (not AI). The plan is what
     determines whether the user can download thumbnails. Free users can only
     create + preview; subscribers (any of monthly/sixmonth/yearly) can download. */
  plan: 'free' | 'pro' | 'premium';
  /* Timestamp (ms) when the user's pro subscription expires. After this date,
     downloads are blocked unless the user re-subscribes or the plan auto-renews. */
  proValidUntil?: number | null;
  planTier?: 'basic' | 'standard' | 'pro';
  downloadAllowance?: number;
  role: 'user' | 'admin';
  state?: string | null;
  preferredCategory?: string | null; // User's preferred thumbnail category (e.g., 'trending', 'education')
  createdAt?: any;
  updatedAt?: any;
}

function isAdminPhone(phone: string | null): boolean {
  if (!phone) return false;
  const adminPhones = (process.env.NEXT_PUBLIC_ADMIN_PHONES || '')
    .split(',')
    .map(p => p.trim())
    .filter(Boolean);
  return adminPhones.includes(phone);
}

/**
 * Builds a default user object from Firebase Auth user.
 * Falls back to this if Firestore is unreachable.
 */
function buildDefaultUser(firebaseUser: any): UserData {
  const phone = firebaseUser.phoneNumber || null;
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email || null,
    phone,
    displayName: firebaseUser.displayName || null,
    photoURL: firebaseUser.photoURL || null,
    coins: 20,
    plan: 'free',
    role: isAdminPhone(phone) ? 'admin' : 'user',
  };
}

/**
 * Upserts user to Firestore. If Firestore is unreachable,
 * returns a default user object built from the Firebase Auth user
 * so the UI can still show profile / role.
 */
export async function upsertUser(firebaseUser: any): Promise<UserData> {
  const fallback = buildDefaultUser(firebaseUser);

  try {
    const ref = doc(db, 'users', firebaseUser.uid);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      const userData: UserData = {
        ...fallback,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, userData);
      return userData;
    }

    const data = snap.data() as UserData;
    const role = isAdminPhone(data.phone) ? 'admin' : (data.role || 'user');
    await setDoc(ref, { updatedAt: serverTimestamp(), role }, { merge: true });
    return { ...data, role };
  } catch (e: any) {
    /* Firestore unreachable → don't block login, return fallback */
    console.warn('[Firebase] Firestore unreachable, using fallback user:', e?.message);
    return fallback;
  }
}