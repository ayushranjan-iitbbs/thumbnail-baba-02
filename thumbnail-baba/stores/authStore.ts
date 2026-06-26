import { create } from 'zustand';
import { UserData } from '@/lib/firebase';

interface AuthStore {
  user: UserData | null;
  loading: boolean;
  setUser: (user: UserData | null) => void;
  setLoading: (loading: boolean) => void;
  /* Update the user's AI coin balance after a credit purchase, AI consumption,
     or admin grant. Replaces the old updateCoins. */
  updateAiCoins: (aiCoins: number) => void;
  /* Legacy alias — older code still calls updateCoins. Forwards to updateAiCoins
     since the old single "coins" field is now aiCoins. */
  updateCoins: (coins: number) => void;
  /* Update the user's subscription plan + expiry after a Razorpay payment.
     Optionally also updates downloadAllowance if provided. */
  updatePlan: (plan: 'free' | 'pro' | 'premium', proValidUntil?: number, downloadAllowance?: number) => void;
  /* Update the user's download quota after a download or top-up purchase. */
  updateDownloadAllowance: (downloadAllowance: number) => void;
}

/* Normalize a UserData object loaded from Firestore. Older docs have `coins`
   but not `aiCoins`. The app should read `aiCoins` everywhere, so we copy the
   value over here so the UI doesn't need to know about the legacy field. */
function normalizeUser(u: UserData | null): UserData | null {
  if (!u) return null;
  if (u.aiCoins == null && u.coins != null) {
    return { ...u, aiCoins: u.coins };
  }
  if (u.aiCoins == null) {
    return { ...u, aiCoins: 0 };
  }
  return u;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  loading: true,
  setUser: (user) => set({ user: normalizeUser(user) }),
  setLoading: (loading) => set({ loading }),
  updateAiCoins: (aiCoins) => set((state) => ({
    user: state.user ? { ...state.user, aiCoins, coins: aiCoins } : null,
  })),
  updateCoins: (coins) => set((state) => ({
    user: state.user ? { ...state.user, aiCoins: coins, coins } : null,
  })),
  updatePlan: (plan, proValidUntil, downloadAllowance) => set((state) => ({
    user: state.user ? {
      ...state.user,
      plan,
      proValidUntil: proValidUntil ?? state.user.proValidUntil,
      ...(downloadAllowance !== undefined && { downloadAllowance }),
    } : null,
  })),
  updateDownloadAllowance: (downloadAllowance) => set((state) => ({
    user: state.user ? { ...state.user, downloadAllowance } : null,
  })),
}));