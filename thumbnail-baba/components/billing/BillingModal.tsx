'use client';

/* BillingModal — standalone modal opened from the profile dropdown's
   "Billing & Transactions" menu item.

   Shows the user's current subscription status (plan name, validity, days
   remaining), their AI coin balance, and the full list of past Razorpay
   payments (both subscription purchases and coin pack purchases) loaded from
   the `razorpayPayments` collection.

   Designed as production billing UX:
   - Plan card with color-coded status (indigo Pro / amber expiring / gray free)
   - AI credits balance card with usage hints
   - Transaction history with receipts (date, amount, type, payment ID)
   - Help banner pointing to support for refunds / invoices

   No composite Firestore indexes needed — uses single-field where(userId == X)
   plus client-side sort, so it works immediately with no Firebase setup. */

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  X, Loader2, Receipt, Crown, Sparkles, CheckCircle2,
  Calendar, IndianRupee, Hash, ExternalLink, Plus,
} from 'lucide-react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import PricingModal from './PricingModal';
import AddCoinsModal from './AddCoinsModal';
import AddDownloadsModal from './AddDownloadModel';

interface Props {
  onClose: () => void;
}

interface Payment {
  id: string;
  userId?: string;
  paymentId?: string;
  orderId?: string;
  purpose?: 'plan' | 'coins';
  amount?: number;
  currency?: string;
  notes?: any;
  credited?: any;
  createdAt?: any;
}

export default function BillingModal({ onClose }: Props) {
  const { user } = useAuthStore();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [coinsOpen, setCoinsOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  // Keyboard shortcut + body scroll lock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  // Load payment history. Single where(userId) avoids composite index requirement.
  useEffect(() => {
    if (!user?.uid) return;
    (async () => {
      try {
        const snap = await getDocs(query(
          collection(db, 'razorpayPayments'),
          where('userId', '==', user.uid),
          limit(50),
        ));
        const docs = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) } as Payment));
        // Newest first — createdAt may be a pending serverTimestamp for very recent writes
        docs.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? Date.now();
          const tb = b.createdAt?.toMillis?.() ?? Date.now();
          return tb - ta;
        });
        setPayments(docs);
      } catch (e: any) {
        console.error('[Billing] Failed to load payments:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.uid]);

  if (!user) return null;

  // Plan status — same source-of-truth logic as the navbar
  const now = Date.now();
  const isAdmin = user.role === 'admin';
  const isProActive = isAdmin || (
    (user.plan === 'pro' || user.plan === 'premium') &&
    (!user.proValidUntil || user.proValidUntil > now)
  );
  const daysLeft = user.proValidUntil && user.proValidUntil > now
    ? Math.max(1, Math.ceil((user.proValidUntil - now) / (24 * 60 * 60 * 1000)))
    : null;
  const expiringSoon = daysLeft != null && daysLeft <= 7;
  const aiCoins = (user as any).aiCoins ?? user.coins ?? 0;
  const currentPlanLabel = isAdmin
    ? 'Admin (Unlimited)'
    : isProActive
      ? (user.planTier ? `${user.planTier.charAt(0).toUpperCase()}${user.planTier.slice(1)} Pro` : 'Pro Active')
      : 'Free Plan';

  return (
    <>
      <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4" onClick={onClose}>
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          style={{ maxHeight: 'calc(100vh - 32px)' }}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-indigo-50 flex items-center justify-center">
                <Receipt className="w-4.5 h-4.5 text-indigo-600" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 text-base leading-tight">Billing & Transactions</h3>
                <p className="text-[11px] text-gray-500">Your subscription and payment history</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable body */}
          <div
            className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 space-y-4"
            style={{ scrollBehavior: 'smooth', WebkitOverflowScrolling: 'touch', minHeight: 0 }}
          >
            {/* ─── Current Plan ─── */}
            <div className="rounded-2xl overflow-hidden shadow-sm border border-gray-100">
              <div
                className="px-5 py-4 text-white relative"
                style={{
                  background: isProActive
                    ? (expiringSoon
                        ? 'linear-gradient(135deg, #b45309, #d97706, #f59e0b)'
                        : 'linear-gradient(135deg, #1e1b4b, #312e81, #4338ca)')
                    : 'linear-gradient(135deg, #475569, #64748b)',
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-wider opacity-80 mb-1">Current Plan</p>
                    <p className="text-xl font-black flex items-center gap-2">
                      <Crown className="w-5 h-5 flex-shrink-0" />
                      <span className="truncate">
                        {currentPlanLabel}
                      </span>
                    </p>
                  </div>
                  {!isProActive && (
                    <button
                      onClick={() => setPricingOpen(true)}
                      className="bg-white text-indigo-600 font-bold text-xs px-3 py-1.5 rounded-full hover:scale-105 transition-transform flex-shrink-0"
                    >
                      Upgrade
                    </button>
                  )}
                  {isProActive && !isAdmin && (
                    <button
                      onClick={() => setPricingOpen(true)}
                      className="bg-white/20 backdrop-blur text-white font-semibold text-xs px-3 py-1.5 rounded-full hover:bg-white/30 transition-colors flex-shrink-0 border border-white/30"
                    >
                      Extend
                    </button>
                  )}
                  {!isAdmin && (
                    <button
                      onClick={() => setDownloadOpen(true)}
                      className="bg-white text-indigo-600 font-bold text-xs px-3 py-1.5 rounded-full hover:scale-105 transition-transform flex-shrink-0"
                    >
                      Add 25 downloads
                    </button>
                  )}
                </div>
              </div>
              <div className="bg-white px-5 pb-5 pt-1 text-sm text-gray-700 space-y-3">
                {isProActive && !isAdmin && user.proValidUntil ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Plan expires</span>
                      <span className={`font-semibold ${expiringSoon ? 'text-amber-600' : 'text-gray-900'}`}>
                        {new Date(user.proValidUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        {daysLeft != null && <span className="ml-1 text-xs opacity-70">({daysLeft}d left)</span>}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Downloads remaining</span>
                      <span className="font-semibold text-gray-900">{(user as any).downloadAllowance ?? 0}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">AI generation</span>
                      <span className="font-semibold text-gray-900">Pay-per-use + credits</span>
                    </div>
                  </>
                ) : isAdmin ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Admin access</span>
                      <span className="font-semibold text-gray-900">Unlimited downloads</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Billing actions</span>
                      <span className="font-semibold text-gray-900">Manage subscriptions</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Current plan</span>
                      <span className="font-semibold text-gray-900">Free</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Downloads</span>
                      <span className="font-semibold text-gray-900">Preview only</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Upgrade to</span>
                      <span className="font-semibold text-gray-900">Pro plans</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-gray-100 shadow-sm bg-white overflow-hidden">
              <div className="bg-gray-50 px-5 py-4 space-y-2 text-sm">
                {isProActive && !isAdmin && user.proValidUntil && (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-gray-700">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>Valid until</span>
                    </div>
                    <span className={`font-bold ${expiringSoon ? 'text-amber-600' : 'text-gray-900'}`}>
                      {new Date(user.proValidUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      {daysLeft != null && <span className="ml-1 text-xs opacity-70">({daysLeft}d left)</span>}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-gray-700">
                    <CheckCircle2 className={`w-4 h-4 ${isProActive ? 'text-emerald-500' : 'text-gray-300'}`} />
                    <span>Downloads</span>
                  </div>
                  <span className="font-bold text-gray-900">
                    {isAdmin ? 'Unlimited HD' : isProActive ? `${(user as any).downloadAllowance ?? 0} remaining` : 'Requires Pro'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-gray-700">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>AI image generation</span>
                  </div>
                  <span className="font-bold text-gray-900">Pay-per-use</span>
                </div>
              </div>
            </div>

            {/* ─── AI Credits ─── */}
            <div className="rounded-2xl border border-gray-100 shadow-sm bg-white overflow-hidden">
              <div className="px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center flex-shrink-0">
                    <Sparkles className="w-5 h-5 text-amber-500" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-gray-500">AI Credits Balance</p>
                    <p className="text-2xl font-black text-gray-900">{aiCoins}</p>
                  </div>
                </div>
                <button
                  onClick={() => setCoinsOpen(true)}
                  className="text-white font-bold text-xs px-3 py-2 rounded-full hover:scale-105 transition-transform flex-shrink-0 flex items-center gap-1.5"
                  style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Credits
                </button>
              </div>
              <div className="bg-amber-50/40 px-5 py-2.5 text-[11px] text-amber-900 border-t border-amber-100 flex items-center justify-between">
                <span>1 credit / AI image in editor</span>
                <span>5 credits / AI thumbnail</span>
              </div>
            </div>

            {/* ─── Transaction History ─── */}
            <div>
              <h4 className="font-semibold text-gray-900 text-sm mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-gray-400" />
                  Transaction History
                </span>
                {payments.length > 0 && <span className="text-[11px] text-gray-400 font-normal">{payments.length} total</span>}
              </h4>
              {loading ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                </div>
              ) : payments.length === 0 ? (
                <div className="bg-gray-50 rounded-xl p-6 text-center">
                  <Receipt className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm text-gray-500 font-medium">No transactions yet</p>
                  <p className="text-xs text-gray-400 mt-0.5">Your payments will appear here</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {payments.map((p) => {
                    const isPlan = p.purpose === 'plan';
                    const planId = p.notes?.planId;
                    const planLabel =
                      planId === 'monthly'  ? 'Monthly Pro' :
                      planId === 'sixmonth' ? '6-Month Pro' :
                      planId === 'yearly'   ? 'Yearly Pro'  : 'Pro Subscription';
                    return (
                      <div key={p.id} className="bg-white border border-gray-100 rounded-xl p-3 hover:border-indigo-200 transition-colors">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                                isPlan ? 'bg-indigo-50' : 'bg-amber-50'
                              }`}>
                                {isPlan
                                  ? <Crown className="w-3.5 h-3.5 text-indigo-600" />
                                  : <Sparkles className="w-3.5 h-3.5 text-amber-500" />}
                              </div>
                              <p className="font-semibold text-sm text-gray-900 truncate">
                                {isPlan ? planLabel : `${p.notes?.coins || p.credited?.coins || 0} AI Credits`}
                              </p>
                            </div>
                            <div className="ml-9 space-y-0.5">
                              <p className="text-[10px] text-gray-400 flex items-center gap-1 truncate">
                                <Hash className="w-2.5 h-2.5 flex-shrink-0" />
                                <span className="truncate font-mono">{p.paymentId || p.id}</span>
                              </p>
                              {p.createdAt?.toDate && (
                                <p className="text-[10px] text-gray-400">
                                  {p.createdAt.toDate().toLocaleString('en-IN', {
                                    day: 'numeric', month: 'short', year: 'numeric',
                                    hour: 'numeric', minute: '2-digit', hour12: true,
                                  })}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="font-bold text-gray-900 flex items-center gap-0.5 justify-end">
                              <IndianRupee className="w-3 h-3" />
                              {((p.amount || 0) / 100).toLocaleString('en-IN')}
                            </p>
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full mt-1">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              Paid
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Help banner */}
            <div className="rounded-xl bg-indigo-50/40 border border-indigo-100 p-3 flex items-start gap-2.5">
              <Receipt className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-indigo-900 leading-relaxed flex-1">
                For invoices, refunds, or billing questions, visit our <a href="/contact" className="font-semibold underline hover:text-indigo-700">Contact</a> page.
                Payments are processed securely via Razorpay.
              </p>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Nested modals for the in-place upgrade / add credits CTAs */}
      {pricingOpen && <PricingModal onClose={() => setPricingOpen(false)} />}
      {coinsOpen && <AddCoinsModal onClose={() => setCoinsOpen(false)} />}
      {downloadOpen && <AddDownloadsModal onClose={() => setDownloadOpen(false)} />}
    </>
  );
}