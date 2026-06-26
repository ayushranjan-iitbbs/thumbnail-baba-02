'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Wallet, Coins, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/stores/authStore';
import { openRazorpayCheckout } from '@/lib/razorpay';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

interface CoinPack {
  id: string;
  price: number;   // ₹ in rupees
  coins: number;
  popular?: boolean;
}

const PACKS: CoinPack[] = [
  { id: 'pack-1', price: 199, coins: 150 },
  { id: 'pack-2', price: 399, coins: 350, popular: true },
  { id: 'pack-3', price: 599, coins: 550 },
];

export default function AddCoinsModal({ onClose }: { onClose: () => void }) {
  const [selectedId, setSelectedId] = useState<string>(PACKS[1].id);
  const [loading, setLoading] = useState(false);
  const { user } = useAuthStore();
  const selected = PACKS.find(p => p.id === selectedId)!;

  const handlePay = async () => {
    if (!user) return toast.error('Please login first');
    setLoading(true);
    try {
      const orderRes = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: selected.price,
          purpose: 'coins',
          coinPack: { coins: selected.coins, price: selected.price },
          userId: user.uid,
        }),
      });
      const order = await orderRes.json();
      if (!orderRes.ok) throw new Error(order.error || 'Could not create order');

      const opened = await openRazorpayCheckout({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Thumbnail BABA',
        description: `${selected.coins} Coins Pack`,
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
            toast.success(`${selected.coins} coins added! 🪙`, { id: 'pay' });
            onClose();
            // Force re-read of user data so coins update everywhere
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
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 text-white"
          style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
        >
          <div className="flex items-center gap-2.5">
            <Wallet className="w-5 h-5" />
            <h3 className="font-black text-lg tracking-wider">ADD CREDITS</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-8 space-y-6">
          <p className="text-center text-xl sm:text-2xl font-black text-gray-900 tracking-wider">
            ENTER AMOUNT
          </p>

          {/* Pack cards */}
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {PACKS.map(pack => {
              const isSel = selectedId === pack.id;
              return (
                <button
                  key={pack.id}
                  onClick={() => setSelectedId(pack.id)}
                  className={`relative rounded-2xl py-5 px-3 transition-all overflow-hidden ${
                    isSel
                      ? 'shadow-lg ring-2'
                      : 'border border-gray-200 bg-white hover:border-indigo-300'
                  }`}
                  style={isSel ? {
                    background: '#eef2ff',
                    borderColor: indigo.base,
                    boxShadow: `0 10px 24px -8px ${indigo.base}50`,
                  } as any : undefined}
                >
                  {pack.popular && (
                    <div
                      className="absolute -top-2 -right-2 w-24 h-24 overflow-hidden pointer-events-none"
                    >
                      <div
                        className="absolute top-4 -right-7 w-32 text-center text-[10px] font-black tracking-wider py-1 text-white shadow"
                        style={{
                          transform: 'rotate(45deg)',
                          background: 'linear-gradient(90deg, #f97316, #ef4444)',
                        }}
                      >
                        POPULAR
                      </div>
                    </div>
                  )}
                  <p className={`text-xl sm:text-2xl font-black ${isSel ? '' : 'text-gray-900'}`}
                    style={isSel ? { color: indigo.base } : undefined}>
                    Rs.{pack.price}
                  </p>
                  <div className="flex items-center justify-center gap-1 mt-1">
                    <Coins className={`w-3.5 h-3.5 ${isSel ? '' : 'text-amber-500'}`}
                      style={isSel ? { color: indigo.base } : undefined} />
                    <p className={`text-xs font-semibold ${isSel ? '' : 'text-gray-600'}`}
                      style={isSel ? { color: indigo.base } : undefined}>
                      {pack.coins} Coins
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Pay Now */}
          <button
            onClick={handlePay}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-full font-bold text-white shadow-lg disabled:opacity-50"
            style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Wallet className="w-5 h-5" />}
            Pay Now ₹{selected.price}
          </button>

          <p className="text-center text-[11px] text-gray-500">
            Secure payment via Razorpay · UPI · Cards · NetBanking · Wallets
          </p>
        </div>
      </motion.div>
    </div>
  );
}