'use client';

import { useState } from 'react';
import { Gift, Sparkles, CheckCircle2 } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';
import toast from 'react-hot-toast';

const REWARDS = [
  { day: 1, credits: 2 }, { day: 2, credits: 3 }, { day: 3, credits: 5 },
  { day: 4, credits: 7 }, { day: 5, credits: 10 }, { day: 6, credits: 15 },
  { day: 7, credits: 30 },
];

export default function RewardsPage() {
  const [claimedDay, setClaimedDay] = useState(0);

  const claim = (day: number, credits: number) => {
    if (day !== claimedDay + 1) return toast.error(`Come back tomorrow to claim Day ${claimedDay + 1}`);
    // TODO: wire to /api/rewards/claim → update user.coins
    setClaimedDay(day);
    toast.success(`+${credits} credits added!`);
  };

  return (
    <PageShell title="Daily Rewards" subtitle="Log in every day to earn free credits" icon={Gift} maxWidth="wide">
      <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-full">
            <Sparkles className="w-3.5 h-3.5" /> Streak: {claimedDay} days
          </div>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-7 gap-3">
          {REWARDS.map(r => {
            const claimed = r.day <= claimedDay;
            const canClaim = r.day === claimedDay + 1;
            return (
              <button key={r.day} onClick={() => claim(r.day, r.credits)} disabled={claimed || !canClaim}
                className={`aspect-square rounded-xl flex flex-col items-center justify-center transition-all ${
                  claimed ? 'bg-emerald-50 border-2 border-emerald-300' :
                  canClaim ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg animate-pulse cursor-pointer hover:scale-105' :
                  'bg-gray-50 border border-gray-200 opacity-60'
                }`}>
                {claimed ? <CheckCircle2 className="w-6 h-6 text-emerald-500" /> : (
                  <>
                    <span className={`text-[10px] font-bold ${claimed ? 'text-emerald-600' : canClaim ? 'text-white/80' : 'text-gray-400'}`}>Day {r.day}</span>
                    <span className={`text-lg font-black ${claimed ? 'text-emerald-700' : canClaim ? 'text-white' : 'text-gray-500'}`}>+{r.credits}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-gray-500 text-center mt-6">Streak resets if you miss a day. Day 7 rewards 30 credits = 6 free downloads!</p>
      </div>
    </PageShell>
  );
}