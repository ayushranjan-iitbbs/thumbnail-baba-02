'use client';

import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, upsertUser } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';

function setCookie(name: string, value: string, days = 7) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${value}; expires=${expires}; path=/; SameSite=Lax`;
}

function deleteCookie(name: string) {
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
}

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setUser, setLoading } = useAuthStore();

  useEffect(() => {
    // Holds the Firestore real-time listener so we can detach when auth changes
    let userDocUnsub: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      // Detach any previous real-time listener before setting up a new one
      if (userDocUnsub) { userDocUnsub(); userDocUnsub = null; }

      if (firebaseUser) {
        try {
          /* Always get fresh token and build user — never block UI on Firestore */
          const token = await firebaseUser.getIdToken().catch(() => '');
          const userData = await upsertUser(firebaseUser);

          if (token) setCookie('tb_auth_token', token);
          setCookie('tb_role', userData.role);
          setUser(userData);

          /* Set up a real-time listener on the user doc. This is THE key for
             production: when /api/razorpay/verify updates the user with a new
             plan, this listener fires within ~1s and the UI immediately
             reflects "Pro Active" without any page reload.

             Also handles: admin granting coins, role changes, plan extensions,
             cross-device sync (user pays on desktop, mobile updates too). */
          userDocUnsub = onSnapshot(
            doc(db, 'users', firebaseUser.uid),
            (snap) => {
              if (!snap.exists()) return;
              const data = snap.data() as any;

              /* Auto-downgrade expired Pro plans CLIENT-SIDE for the UI. We
                 don't write back to Firestore (let the server / cron handle
                 that to avoid race conditions), but we set plan to 'free' in
                 the local store so the navbar instantly shows "Upgrade Pro"
                 once the subscription expires while the user is logged in. */
              const now = Date.now();
              const effectivePlan = (
                (data.plan === 'pro' || data.plan === 'premium') &&
                data.proValidUntil &&
                data.proValidUntil <= now
              ) ? 'free' : (data.plan || 'free');

              setUser({
                uid: firebaseUser.uid,
                email: data.email ?? firebaseUser.email,
                phone: data.phone ?? firebaseUser.phoneNumber,
                displayName: data.displayName ?? firebaseUser.displayName,
                photoURL: data.photoURL ?? firebaseUser.photoURL,
                aiCoins: data.aiCoins ?? data.coins ?? 0,
                coins: data.coins ?? data.aiCoins ?? 0,
                plan: effectivePlan,
                proValidUntil: data.proValidUntil,
                planTier: data.planTier,
                downloadAllowance: data.downloadAllowance ?? 0,
                role: data.role || 'user',
                state: data.state ?? null,
                createdAt: data.createdAt,
                updatedAt: data.updatedAt,
              });

              /* Keep the role cookie in sync — middleware reads this for admin
                 route protection. If the admin grants/revokes a role, the user
                 should see the change without a refresh. */
              setCookie('tb_role', data.role || 'user');
            },
            (err) => {
              console.warn('[AuthProvider] user doc listener error:', err);
            }
          );
        } catch (e) {
          console.error('[AuthProvider]', e);
          /* If anything fails, still set a minimal user so navbar updates */
          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            phone: firebaseUser.phoneNumber,
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            coins: 20,
            aiCoins: 20,
            plan: 'free',
            planTier: undefined,
            downloadAllowance: 0,
            role: 'user',
          });
        }
      } else {
        deleteCookie('tb_auth_token');
        deleteCookie('tb_role');
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      if (userDocUnsub) userDocUnsub();
      unsubscribe();
    };
  }, [setUser, setLoading]);

  return <>{children}</>;
}