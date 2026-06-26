'use client';

/* AddDownloadsModal — for users who've exhausted their plan's download quota
   and want to top up without upgrading their plan. Each pack adds N downloads
   to the user's `downloadAllowance` field in Firestore.

   Currently exposes a single 25-downloads-for-₹149 pack as per the new pricing,
   but designed to support multiple packs by editing the PACKS const.

   Supports coupon codes the same way the subscription PricingModal does. */

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  X, Loader2, Download, Tag, CheckCircle2, ShoppingCart,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/authStore';
import { openRazorpayCheckout } from '@/lib/razorpay';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

export interface DownloadPack {
  id: string;
  downloads: number;
  price: number; // ₹ in rupees
  popular?: boolean;
  badge?: string;
}

export const DOWNLOAD_PACKS: DownloadPack[] = [
  { id: 'pack-25',  downloads: 25,  price: 149,  popular: true, badge: 'STARTER' },
  // Easy to add more packs in future, e.g.
  // { id: 'pack-100', downloads: 100, price: 499, badge: 'VALUE' },
];

interface CouponState {
  code: string;
  type: 'percent' | 'flat';
  value: number;
}

export default function AddDownloadsModal({ onClose }: { onClose: () => void }) {
  const [selectedId, setSelectedId] = useState<string>(DOWNLOAD_PACKS[0].id);
  const [loading, setLoading] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponState | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const { user } = useAuthStore();
  const selected = DOWNLOAD_PACKS.find(p => p.id === selectedId)!;

  /* Compute discount in rupees for the currently selected pack. */
  const discount = (() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.type === 'percent') {
      return Math.min(Math.round((selected.price * appliedCoupon.value) / 100), selected.price);
    }
    return Math.min(appliedCoupon.value, selected.price);
  })();
  const finalPrice = selected.price - discount;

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
      setAppliedCoupon({ code, type: data.type, value: data.value });
      toast.success(`Coupon applied: ${data.type === 'percent' ? `${data.value}% off` : `₹${data.value} off`}`);
    } catch (e: any) {
      setAppliedCoupon(null);
      toast.error(e.message || 'Could not validate coupon');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handlePay = async () => {
    if (!user) return toast.error('Please login first');
    setLoading(true);
    try {
      const orderRes = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: selected.price,
          purpose: 'downloads',
          downloadPack: { downloads: selected.downloads, price: selected.price },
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
        description: `${selected.downloads} Download Top-up`,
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
            toast.success(`Added ${selected.downloads} downloads! 🎉`, { id: 'pay' });
            onClose();
            setTimeout(() => window.location.reload(), 1200);
          } catch (e: any) {
            toast.error(e.message || 'Verification failed', { id: 'pay' });
          }
        },
        modal: { ondismiss: () => setLoading(false) },
      });
      if (!opened) {
        toast.error('Could not open Razorpay');
        setLoading(false);
      }
    } catch (e: any) {
      toast.error(e.message || 'Something went wrong');
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 text-white relative"
          style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
        >
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
          >
            <X className="w-4 h-4 text-white" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-white/20 flex items-center justify-center backdrop-blur">
              <Download className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider opacity-80">Top-up</p>
              <h3 className="text-lg font-black">Add More Downloads</h3>
            </div>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Pack selector — single pack for now but layout supports multiple */}
          <div className="space-y-2">
            {DOWNLOAD_PACKS.map(pack => {
              const isSelected = selectedId === pack.id;
              return (
                <button
                  key={pack.id}
                  onClick={() => setSelectedId(pack.id)}
                  className={`w-full p-4 rounded-xl border-2 text-left transition-all ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/30'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                        isSelected ? 'bg-indigo-500 text-white' : 'bg-amber-50 text-amber-600'
                      }`}>
                        <Download className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-black text-gray-900">{pack.downloads} Downloads</p>
                        <p className="text-xs text-gray-500">HD quality, watermark-free</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-black text-gray-900">₹{pack.price}</p>
                      {pack.badge && (
                        <span className="text-[9px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                          {pack.badge}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Coupon input */}
          {!appliedCoupon ? (
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={e => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Coupon code"
                  className="w-full pl-8 pr-2 py-2 border border-dashed border-indigo-200 rounded-lg text-xs font-mono uppercase tracking-wider outline-none focus:border-indigo-400 bg-indigo-50/30"
                  onKeyDown={e => e.key === 'Enter' && handleApplyCoupon()}
                />
              </div>
              <button
                onClick={handleApplyCoupon}
                disabled={validatingCoupon || !couponInput.trim()}
                className="px-3 py-2 rounded-lg font-bold text-xs text-white disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
              >
                {validatingCoupon ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Apply'}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                <p className="text-xs font-semibold text-emerald-800 truncate">
                  <span className="font-mono">{appliedCoupon.code}</span> applied
                </p>
              </div>
              <button
                onClick={() => { setAppliedCoupon(null); setCouponInput(''); }}
                className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900"
              >
                REMOVE
              </button>
            </div>
          )}

          {/* Price breakdown */}
          <div className="bg-gray-50 rounded-xl p-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-gray-600">
              <span>Pack price</span>
              <span>₹{selected.price.toLocaleString('en-IN')}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Coupon discount</span>
                <span>− ₹{discount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="border-t border-gray-200 pt-1.5 flex justify-between font-black text-gray-900">
              <span>Total</span>
              <span>₹{finalPrice.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Pay button */}
          <button
            onClick={handlePay}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white font-bold text-sm shadow-md hover:scale-[1.02] active:scale-100 transition-transform disabled:opacity-50 disabled:scale-100"
            style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
            {loading ? 'Processing…' : `Pay ₹${finalPrice.toLocaleString('en-IN')}`}
          </button>

          <p className="text-[10px] text-center text-gray-400">
            Secure payment via Razorpay. Downloads are added instantly on payment success.
          </p>
        </div>
      </motion.div>
    </div>
  );
}