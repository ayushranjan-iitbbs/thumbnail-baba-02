'use client';

import { Smartphone, Bell, Zap, Sparkles } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';

export default function AppPage() {
  return (
    <PageShell title="Download the App" subtitle="Create thumbnails on the go" icon={Smartphone} maxWidth="normal">
      <div className="bg-white rounded-2xl p-8 sm:p-12 shadow-sm text-center">
        <div className="w-24 h-24 mx-auto mb-6 rounded-3xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center text-white">
          <Smartphone className="w-12 h-12" />
        </div>
        <h2 className="text-2xl font-black text-gray-900 mb-2">Coming Soon</h2>
        <p className="text-gray-600 mb-8">Our mobile app is in active development. Get notified when it launches.</p>

        <div className="grid sm:grid-cols-3 gap-4 mt-8 mb-8 text-left">
          {[
            { icon: Zap,       t: 'Lightning Fast', b: 'Designed for mobile-first editing with touch gestures' },
            { icon: Bell,      t: 'Push Notifications', b: 'Get notified about new templates and AI features' },
            { icon: Sparkles,  t: 'AI Studio',      b: 'Generate thumbnails on your phone with AI prompts' },
          ].map(({ icon: Icon, t, b }) => (
            <div key={t} className="border border-gray-100 rounded-xl p-4 bg-gray-50">
              <Icon className="w-5 h-5 text-indigo-500 mb-2" />
              <p className="font-bold text-gray-900 text-sm">{t}</p>
              <p className="text-xs text-gray-600 mt-1">{b}</p>
            </div>
          ))}
        </div>

        <div className="inline-flex flex-col sm:flex-row gap-3 mt-4">
          <button disabled className="bg-black text-white px-6 py-3 rounded-xl opacity-50 cursor-not-allowed">
            <span className="block text-[10px] uppercase tracking-wider">Download on the</span>
            <span className="block font-bold text-lg">App Store</span>
          </button>
          <button disabled className="bg-black text-white px-6 py-3 rounded-xl opacity-50 cursor-not-allowed">
            <span className="block text-[10px] uppercase tracking-wider">Get it on</span>
            <span className="block font-bold text-lg">Google Play</span>
          </button>
        </div>
      </div>
    </PageShell>
  );
}