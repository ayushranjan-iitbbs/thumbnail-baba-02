'use client';

import { Trophy, Crown, Medal } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';

const MOCK = [
  { name: 'Rahul S.',   downloads: 1280, badge: 'Diamond' },
  { name: 'Priya K.',   downloads: 945,  badge: 'Platinum' },
  { name: 'Amit V.',    downloads: 782,  badge: 'Platinum' },
  { name: 'Neha M.',    downloads: 654,  badge: 'Gold' },
  { name: 'Vikram T.',  downloads: 521,  badge: 'Gold' },
  { name: 'Sneha R.',   downloads: 412,  badge: 'Silver' },
  { name: 'Kunal P.',   downloads: 389,  badge: 'Silver' },
  { name: 'Anjali B.',  downloads: 301,  badge: 'Bronze' },
];

const colors: any = {
  Diamond:  'from-cyan-400 to-blue-600',
  Platinum: 'from-gray-300 to-gray-500',
  Gold:     'from-amber-400 to-yellow-600',
  Silver:   'from-slate-300 to-slate-500',
  Bronze:   'from-orange-400 to-orange-600',
};

export default function LeaderboardPage() {
  return (
    <PageShell title="Leaderboard" subtitle="Top creators this month" icon={Trophy} maxWidth="wide">
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        {MOCK.map((entry, i) => (
          <div key={i} className={`flex items-center gap-4 px-5 py-4 border-b border-gray-100 last:border-b-0 ${i < 3 ? 'bg-gradient-to-r from-amber-50/40 to-white' : ''}`}>
            <div className="w-10 h-10 flex items-center justify-center flex-shrink-0">
              {i === 0 ? <Crown className="w-7 h-7 text-yellow-500" /> :
               i === 1 ? <Medal className="w-7 h-7 text-gray-400" /> :
               i === 2 ? <Medal className="w-7 h-7 text-orange-500" /> :
               <span className="font-black text-gray-400">{i + 1}</span>}
            </div>
            <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${colors[entry.badge]} flex items-center justify-center text-white font-bold`}>
              {entry.name[0]}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 truncate">{entry.name}</p>
              <p className="text-xs text-gray-500">{entry.downloads.toLocaleString()} downloads</p>
            </div>
            <span className={`text-[10px] font-black px-2 py-1 rounded-full text-white bg-gradient-to-r ${colors[entry.badge]}`}>{entry.badge}</span>
          </div>
        ))}
      </div>
      <p className="text-center text-xs text-gray-500 mt-4">Rankings reset on the 1st of every month. Top 3 win bonus credits.</p>
    </PageShell>
  );
}