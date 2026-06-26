'use client';

import { useState } from 'react';
import { Share2, Copy, CheckCircle2, Gift, Users, Sparkles } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';
import { useAuthStore } from '@/stores/authStore';
import toast from 'react-hot-toast';

export default function ReferPage() {
  const { user } = useAuthStore();
  const [copied, setCopied] = useState(false);

  const referralCode = user?.uid?.slice(0, 8).toUpperCase() || 'GUEST';
  const referralUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/?ref=${referralCode}`
    : `https://thumbnailbaba.in/?ref=${referralCode}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      toast.success('Link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch { toast.error('Could not copy'); }
  };

  return (
    <PageShell title="Share & Earn" subtitle="Invite friends, earn credits together" icon={Share2} maxWidth="wide">
      <div className="space-y-6">
        {/* Hero card */}
        <div className="bg-gradient-to-br from-emerald-500 to-emerald-700 rounded-2xl p-8 text-white text-center">
          <Gift className="w-12 h-12 mx-auto mb-3" />
          <h2 className="text-2xl font-black mb-1">Earn ₹10 + 50 credits</h2>
          <p className="text-white/90 text-sm">…for every friend who signs up and makes their first download.</p>
        </div>

        {/* Referral link */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">Your referral link</p>
          <div className="flex items-center gap-2">
            <input value={referralUrl} readOnly onClick={(e) => (e.target as HTMLInputElement).select()}
              className="flex-1 px-4 py-3 border border-gray-200 rounded-lg outline-none text-sm" />
            <button onClick={copy} className="w-12 h-12 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center">
              {copied ? <CheckCircle2 className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-2">Code: <strong className="text-indigo-600">{referralCode}</strong></p>
        </div>

        {/* How it works */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm">
          <h3 className="font-bold text-gray-900 mb-4">How it works</h3>
          <div className="space-y-4">
            {[
              { icon: Share2,    t: 'Share your link', b: 'Send it to friends via WhatsApp, social, or email' },
              { icon: Users,     t: 'Friend signs up', b: 'They get 30 bonus credits when joining via your link' },
              { icon: Sparkles,  t: 'You earn rewards', b: 'You get ₹10 cash + 50 credits when they download' },
            ].map(({ icon: Icon, t, b }, i) => (
              <div key={i} className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-4 h-4 text-emerald-600" />
                </div>
                <div>
                  <p className="font-semibold text-gray-900 text-sm">{t}</p>
                  <p className="text-xs text-gray-600 mt-0.5">{b}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageShell>
  );
}