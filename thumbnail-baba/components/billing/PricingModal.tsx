'use client';

/* PricingModal — the Pro subscription buyer.

   Updated to the new pricing tiers:
   - Basic     ₹499  for 1 month  → 100 downloads
   - Standard  ₹1299 for 3 months → 300 downloads
   - Pro       ₹4999 for 1 year   → 1200 downloads

   Each plan caps downloads at a number (not unlimited like before). This
   number is tracked in Firestore on the user's `downloadAllowance` field
   and decremented on each download. Plans STACK their allowance when
   bought on top of an existing plan — buying Pro while on Standard adds
   1200 to the remaining 300, giving 1500 total. The longest validity
   window is preserved.

   Coupon flow (new):
   The user can type a coupon code which is verified via /api/coupon-validate.
   The server reads the coupon doc from Firestore, checks that it's active,
   not expired, not over usage limit, and returns the discount value. We
   apply the discount client-side to compute the final ₹ amount, then send
   the coupon code in the create-order body so the server can re-validate
   it during the actual payment. */

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  X, Crown, Check, Loader2, ShoppingCart, Tag, CheckCircle2, AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { collection, getDocs, query, where, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import { openRazorpayCheckout } from '@/lib/razorpay';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

interface PricingPlan {
  id: 'basic' | 'standard' | 'pro';
  name: string;
  badge: string;
  price: number;          // ₹ in rupees (not paise)
  originalPrice: number;
  durationMonths: number; // for proValidUntil calc
  downloads: number;      // download allowance granted
  popular?: boolean;
  features: { icon: string; text: string }[];
}

export const PLANS: PricingPlan[] = [
  {
    id: 'basic',
    name: 'Basic',
    badge: '15% OFF',
    price: 499,
    originalPrice: 599,
    durationMonths: 1,
    downloads: 100,
    features: [
      { icon: '📥', text: '100 Downloads (HD)' },
      { icon: '⏳', text: 'Validity – 1 Month' },
      { icon: '🪄', text: 'AI Background Remove' },
      { icon: '🚫', text: 'Watermark-Free' },
      { icon: '🏷️', text: 'Commercial License' },
      { icon: '🔧', text: 'Basic Support' },
    ],
  },
  {
    id: 'standard',
    name: 'Standard',
    badge: 'POPULAR',
    price: 1299,
    originalPrice: 1797,
    durationMonths: 3,
    downloads: 300,
    popular: true,
    features: [
      { icon: '📥', text: '300 Downloads (HD)' },
      { icon: '⏳', text: 'Validity – 3 Months' },
      { icon: '🪄', text: 'AI Background Remove' },
      { icon: '🚫', text: 'Watermark-Free' },
      { icon: '🏷️', text: 'Commercial License' },
      { icon: '💬', text: 'WhatsApp Support' },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    badge: '30% OFF',
    price: 4999,
    originalPrice: 7188,
    durationMonths: 12,
    downloads: 1200,
    features: [
      { icon: '📥', text: '1200 Downloads (HD)' },
      { icon: '⏳', text: 'Validity – 12 Months' },
      { icon: '🛠️', text: '1 Month AI Tools Free' },
      { icon: '🪄', text: 'AI Background Remove' },
      { icon: '🎨', text: '15 Custom Thumbnail Requests' },
      { icon: '🚫', text: 'Watermark-Free' },
      { icon: '🏷️', text: 'Commercial License' },
      { icon: '💬', text: 'WhatsApp + Call Support' },
    ],
  },
];

interface CouponState {
  code: string;
  type: 'percent' | 'flat';
  value: number;          // % or ₹ depending on type
  discountRupees: number; // resolved discount for the currently-focused plan
}

interface Payment {
  id: string;
  purpose?: string;
  amount?: number;
  notes?: Record<string, any>;
  createdAt?: any;
}

export default function PricingModal({ onClose }: { onClose: () => void }) {
  const [loading, setLoading] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponState | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [subscriptions, setSubscriptions] = useState<Payment[]>([]);
  const { user, updatePlan } = useAuthStore();

  useEffect(() => {
    if (!user?.uid) return;
    (async () => {
      try {
        const snap = await getDocs(query(
          collection(db, 'razorpayPayments'),
          where('userId', '==', user.uid),
          limit(50),
        ));
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) } as Payment))
          .filter((p) => p.purpose === 'plan');
        docs.sort((a, b) => {
          const aTime = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
          const bTime = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
          return bTime - aTime;
        });
        setSubscriptions(docs);
      } catch {
        setSubscriptions([]);
      }
    })();
  }, [user?.uid]);

  const now = Date.now();
  const proActive = !!(user && ((user.plan === 'pro' || user.plan === 'premium') && (!user.proValidUntil || user.proValidUntil > now)));
  const currentPlanLabel = user?.planTier
    ? `${user.planTier.charAt(0).toUpperCase()}${user.planTier.slice(1)}`
    : (proActive ? 'Active Pro' : 'Free Plan');
  const daysLeft = user?.proValidUntil && user.proValidUntil > now
    ? Math.max(1, Math.ceil((user.proValidUntil - now) / (24 * 60 * 60 * 1000)))
    : null;
  const downloadsRemaining = (user as any).downloadAllowance ?? 0;

  /* Validate the coupon code by calling /api/coupons/validate. The server
     reads the coupon doc, checks expiry / usage limits, and returns its
     type+value. We don't store the discount per-plan since the percent vs
     flat semantics differ — instead we recompute discountRupees per plan
     at render time. */
  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return toast.error('Enter a coupon code');

    setValidatingCoupon(true);
    try {
      const res = await fetch('/api/coupon-validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, userId: user?.uid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid coupon');

      setAppliedCoupon({
        code,
        type: data.type,
        value: data.value,
        discountRupees: 0, // resolved per-plan below
      });
      toast.success(`Coupon applied: ${data.type === 'percent' ? `${data.value}% off` : `₹${data.value} off`}`);
    } catch (e: any) {
      setAppliedCoupon(null);
      toast.error(e.message || 'Could not validate coupon');
    } finally {
      setValidatingCoupon(false);
    }
  };

  /* Strip the coupon from state so the user can enter another one. */
  const clearCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
  };

  /* Compute the discount in rupees for a specific plan given the current
     coupon. Percent discounts are capped at the plan price so we never go
     negative; flat discounts are also capped. */
  const computeDiscount = (plan: PricingPlan): number => {
    if (!appliedCoupon) return 0;
    let disc = 0;
    if (appliedCoupon.type === 'percent') {
      disc = Math.round((plan.price * appliedCoupon.value) / 100);
    } else {
      disc = appliedCoupon.value;
    }
    return Math.min(disc, plan.price);
  };

  const handleBuy = async (plan: PricingPlan) => {
    if (!user) return toast.error('Please login first');
    setLoading(plan.id);
    try {
      const orderRes = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: plan.price, // server applies the coupon to compute the actual amount
          purpose: 'plan',
          planId: plan.id,
          planName: plan.name,
          durationMonths: plan.durationMonths,
          downloads: plan.downloads,
          userId: user.uid,
          couponCode: appliedCoupon?.code || null,
        }),
      });
      const order = await orderRes.json();
      if (!orderRes.ok) throw new Error(order.error || 'Could not create order');

      const opened = await openRazorpayCheckout({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Thumbnail BABA',
        description: `${plan.name} Plan${appliedCoupon ? ` (${appliedCoupon.code})` : ''}`,
        order_id: order.orderId,
        prefill: {
          name: user.displayName || '',
          email: user.email || '',
          contact: user.phone || '',
        },
        theme: { color: indigo.base },
        handler: async (resp) => {
          toast.loading('Verifying payment…', { id: 'pay' });
          try {
            const vRes = await fetch('/api/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(resp),
            });
            const v = await vRes.json();
            if (!vRes.ok) throw new Error(v.error || 'Verification failed');
            toast.success(`Welcome to ${plan.name}! 🎉`, { id: 'pay' });
            if (v.credited?.validUntil) {
              updatePlan('pro', Number(v.credited.validUntil), v.credited?.downloadsGranted);
            }
            onClose();
            setTimeout(() => window.location.reload(), 1200);
          } catch (e: any) {
            toast.error(e.message || 'Verification failed', { id: 'pay' });
          }
        },
        modal: { ondismiss: () => setLoading(null) },
      });
      if (!opened) {
        toast.error('Could not open Razorpay');
        setLoading(null);
      }
    } catch (e: any) {
      toast.error(e.message || 'Something went wrong');
      setLoading(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white shadow-md hover:bg-gray-50 flex items-center justify-center z-30"
        >
          <X className="w-4 h-4 text-gray-600" />
        </button>

        {/* Header */}
        <div className="flex-shrink-0 sticky top-0 z-20 bg-white border-b border-gray-100 text-center pt-6 pb-3 px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black text-gray-900">Choose your plan</h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">Unlock unlimited templates and HD downloads</p>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto">
          {/* Coupon input */}
          <div className="px-4 sm:px-6 pt-4">
            <div className="max-w-md mx-auto">
              {!appliedCoupon ? (
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={e => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Have a coupon code?"
                      className="w-full pl-9 pr-3 py-2.5 border border-dashed border-indigo-200 rounded-lg text-sm font-mono uppercase tracking-wider outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50 bg-indigo-50/30"
                      maxLength={32}
                      onKeyDown={e => e.key === 'Enter' && handleApplyCoupon()}
                    />
                  </div>
                  <button
                    onClick={handleApplyCoupon}
                    disabled={validatingCoupon || !couponInput.trim()}
                    className="px-4 py-2.5 rounded-lg font-bold text-sm text-white disabled:opacity-50"
                    style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
                  >
                    {validatingCoupon ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Apply'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <p className="text-sm font-semibold text-emerald-800 truncate">
                      <span className="font-mono">{appliedCoupon.code}</span> applied —{' '}
                      {appliedCoupon.type === 'percent' ? `${appliedCoupon.value}% off` : `₹${appliedCoupon.value} off`}
                    </p>
                  </div>
                  <button onClick={clearCoupon} className="text-xs font-semibold text-emerald-700 hover:text-emerald-900">
                    Remove
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Current plan summary */}
          <div className="px-4 sm:px-6 pt-4">
            <div className="rounded-3xl bg-slate-50 border border-slate-200 p-4 sm:p-5 mb-4">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Subscription</p>
                  <h3 className="mt-2 text-lg font-semibold text-slate-900">{currentPlanLabel}</h3>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Status</p>
                  <p className={`mt-1 font-semibold ${proActive ? 'text-emerald-600' : 'text-slate-900'}`}>
                    {proActive ? 'Active' : 'Free'}
                  </p>
                </div>
              </div>
              <div className="grid gap-3 grid-cols-1 sm:grid-cols-4">
                <div className="rounded-2xl bg-white border border-slate-200 p-3">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Valid until</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {proActive && user?.proValidUntil
                      ? new Date(user.proValidUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                      : 'N/A'}
                  </p>
                  {daysLeft != null && <p className="text-[11px] text-slate-500 mt-1">{daysLeft} days left</p>}
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-3">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Downloads Remaining</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {proActive ? downloadsRemaining : '0'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">of your plan</p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-3">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">AI Generations</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">
                    {(user as any)?.aiCoins ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">credits left</p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-3">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Action</p>
                  <button
                    onClick={() => document.getElementById('pricing-plans')?.scrollIntoView({ behavior: 'smooth' })}
                    className="mt-2 w-full rounded-full bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                  >
                    Upgrade plan
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Plan cards */}
          <div id="pricing-plans" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 p-4 sm:p-6">
            {PLANS.map(plan => {
            const isPopular = plan.popular;
            const isBuying = loading === plan.id;
            const discount = computeDiscount(plan);
            const finalPrice = plan.price - discount;
            return (
              <div
                key={plan.id}
                className={`relative rounded-2xl border-2 overflow-hidden flex flex-col ${
                  isPopular
                    ? 'border-transparent text-white shadow-2xl scale-100 md:scale-105 z-10'
                    : 'border-gray-200 bg-white'
                }`}
                style={isPopular ? {
                  background: `linear-gradient(160deg, ${indigo.mid}, ${indigo.base}, ${indigo.light})`,
                } : undefined}
              >
                {/* Diagonal badge */}
                <div className="absolute top-0 left-0 w-24 h-24 overflow-hidden pointer-events-none">
                  <div
                    className="absolute top-3 -left-7 w-32 text-center text-[10px] font-black tracking-wider py-1 text-white shadow"
                    style={{
                      transform: 'rotate(-45deg)',
                      background: isPopular
                        ? 'linear-gradient(90deg, #f59e0b, #ef4444)'
                        : 'linear-gradient(90deg, #fb923c, #ef4444)',
                    }}
                  >
                    {plan.badge}
                  </div>
                </div>

                {/* Plan name + price */}
                <div className="pt-8 px-5 pb-3 text-right">
                  <p className={`text-xs font-bold uppercase tracking-widest mb-0.5 ${isPopular ? 'text-white/80' : 'text-gray-500'}`}>
                    {plan.name}
                  </p>
                  {discount > 0 ? (
                    <>
                      <p className={`text-4xl font-black ${isPopular ? 'text-white' : 'text-gray-900'}`}>
                        ₹{finalPrice.toLocaleString('en-IN')}
                      </p>
                      <p className={`text-base line-through ${isPopular ? 'text-white/60' : 'text-gray-400'}`}>
                        ₹{plan.price.toLocaleString('en-IN')}
                      </p>
                      <p className={`text-[10px] font-bold ${isPopular ? 'text-amber-200' : 'text-emerald-600'}`}>
                        You save ₹{discount.toLocaleString('en-IN')}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className={`text-4xl font-black ${isPopular ? 'text-white' : 'text-gray-900'}`}>
                        ₹{plan.price.toLocaleString('en-IN')}
                      </p>
                      <p className={`text-base line-through ${isPopular ? 'text-white/60' : 'text-gray-400'}`}>
                        ₹{plan.originalPrice.toLocaleString('en-IN')}
                      </p>
                    </>
                  )}
                </div>

                {/* Features */}
                <ul className="flex-1 px-4 py-2 space-y-2">
                  {plan.features.map((f, i) => (
                    <li
                      key={i}
                      className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg ${
                        isPopular ? 'bg-white/10 backdrop-blur-sm' : ''
                      }`}
                    >
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
                        isPopular ? 'bg-white/30 text-white' : 'bg-emerald-500 text-white'
                      }`}>
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                      <span className={isPopular ? 'text-white' : 'text-gray-700'}>
                        {f.icon} {f.text}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Buy button */}
                <div className="px-4 py-4">
                  <button
                    onClick={() => handleBuy(plan)}
                    disabled={isBuying}
                    className={`w-full flex items-center justify-center gap-2 py-3 rounded-full font-bold text-sm tracking-wide disabled:opacity-50 ${
                      isPopular ? 'bg-white' : 'text-white'
                    }`}
                    style={!isPopular ? {
                      background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})`,
                    } : { color: indigo.base }}
                  >
                    {isBuying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
                    {isBuying ? 'Loading…' : 'BUY NOW'}
                  </button>
                </div>
              </div>
            );
          })}
          </div>

          {/* Past subscriptions */}
          <div className="px-4 sm:px-6 pb-4">
            <div className="rounded-3xl bg-slate-50 border border-slate-200 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Past subscriptions</p>
                  <h4 className="mt-2 text-sm font-semibold text-slate-900">Your recent plan purchases</h4>
                </div>
                <span className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Latest first</span>
              </div>
              {subscriptions.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-4 text-sm text-slate-600">
                  No plan purchases yet. Choose a plan above to start your subscription.
                </div>
              ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {subscriptions.map((payment) => {
                    const planId = payment.notes?.planId;
                    const planLabel =
                      planId === 'basic' ? 'Basic' :
                      planId === 'standard' ? 'Standard' :
                      planId === 'pro' ? 'Pro' : 'Pro Subscription';
                    const paidAmount = ((payment.amount || 0) / 100).toLocaleString('en-IN');
                    return (
                      <div key={payment.id} className="rounded-2xl bg-white border border-slate-200 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{planLabel}</p>
                            <p className="text-[11px] text-slate-500 mt-1">
                              {payment.createdAt?.toDate
                                ? payment.createdAt.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                                : 'Date unavailable'}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold text-slate-900">₹{paidAmount}</p>
                            <p className="text-[11px] text-emerald-600 mt-1">Paid</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Add-on hint */}
          <div className="px-4 sm:px-6 pb-6">
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-100 rounded-xl px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                <span className="text-lg">📥</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-amber-900 text-sm">Need more downloads?</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  Top up with the 25-download add-on for just <strong>₹149</strong>. Available from Billing & Transactions.
                </p>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}