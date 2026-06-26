'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Zap, Crown, Sparkles, ArrowRight, Shield } from 'lucide-react';
import Link from 'next/link';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    monthlyPrice: 0,
    yearlyPrice: 0,
    icon: Sparkles,
    color: 'emerald',
    description: 'Perfect to get started',
    features: [
      '20 download credits',
      'Access to free templates',
      'Basic editor tools',
      'Standard resolution export',
      'Watermark on downloads',
      '1 GB storage',
    ],
    notIncluded: ['Pro templates', 'HD export', 'Priority support'],
    cta: 'Get Started Free',
    href: '/auth/signup',
    highlight: false,
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyPrice: 299,
    yearlyPrice: 199,
    icon: Zap,
    color: 'blue',
    description: 'For growing creators',
    features: [
      '500 credits/month',
      'All free + pro templates',
      'Full editor access',
      'HD export (1280×720)',
      'No watermark',
      '10 GB storage',
      'Priority support',
      'Brand kit (fonts, colors)',
    ],
    notIncluded: [],
    cta: 'Start Pro Plan',
    href: '/auth/signup?plan=pro',
    highlight: true,
  },
  {
    id: 'premium',
    name: 'Premium',
    monthlyPrice: 799,
    yearlyPrice: 533,
    icon: Crown,
    color: 'purple',
    description: 'For power creators & teams',
    features: [
      'Unlimited credits',
      'All templates including premium',
      'Advanced editor features',
      '4K export ready',
      'No watermark',
      'Unlimited storage',
      '24/7 priority support',
      'Brand kit + team sharing',
      'Bulk export',
      'API access',
    ],
    notIncluded: [],
    cta: 'Go Premium',
    href: '/auth/signup?plan=premium',
    highlight: false,
  },
];

export default function PricingPage() {
  const [yearly, setYearly] = useState(false);

  return (
    <main className="min-h-screen bg-[#0a0a0f]">
      <Navbar />
      <section className="pt-28 pb-20 px-4 sm:px-6 relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[60vw] h-[40vw] bg-brand-primary/8 rounded-full blur-[120px] pointer-events-none" />

        <div className="max-w-5xl mx-auto relative z-10">
          <div className="text-center mb-12">
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-4xl sm:text-5xl font-extrabold text-white mb-3"
            >
              Simple, transparent{' '}
              <span className="bg-gradient-to-r from-brand-primary to-yellow-400 bg-clip-text text-transparent">
                pricing
              </span>
            </motion.h1>
            <p className="text-white/40 text-base max-w-md mx-auto mb-8">
              Start free. Upgrade when you need more.
            </p>

            {/* Toggle */}
            <div className="inline-flex items-center gap-3 bg-white/5 border border-white/10 rounded-2xl p-1.5">
              <button
                onClick={() => setYearly(false)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${!yearly ? 'bg-brand-primary text-white' : 'text-white/50 hover:text-white'}`}
              >
                Monthly
              </button>
              <button
                onClick={() => setYearly(true)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${yearly ? 'bg-brand-primary text-white' : 'text-white/50 hover:text-white'}`}
              >
                Yearly
                <span className="bg-green-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">-33%</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLANS.map((plan, i) => (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className={`relative rounded-3xl p-6 border transition-all ${
                  plan.highlight
                    ? 'bg-gradient-to-b from-brand-primary/20 to-brand-primary/5 border-brand-primary/50 shadow-glow-orange'
                    : 'bg-white/[0.03] border-white/10 hover:border-white/20'
                }`}
              >
                {plan.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-brand-primary text-white text-xs font-bold px-3 py-1 rounded-full shadow-glow-orange">
                      Most Popular
                    </span>
                  </div>
                )}

                <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${
                  plan.id === 'free' ? 'bg-emerald-500/20' :
                  plan.id === 'pro' ? 'bg-blue-500/20' : 'bg-purple-500/20'
                }`}>
                  <plan.icon className={`w-5 h-5 ${
                    plan.id === 'free' ? 'text-emerald-400' :
                    plan.id === 'pro' ? 'text-blue-400' : 'text-purple-400'
                  }`} />
                </div>

                <h3 className="text-white font-bold text-lg mb-0.5">{plan.name}</h3>
                <p className="text-white/40 text-xs mb-4">{plan.description}</p>

                <div className="mb-5">
                  {plan.monthlyPrice === 0 ? (
                    <span className="text-3xl font-extrabold text-white">Free</span>
                  ) : (
                    <div className="flex items-end gap-1">
                      <span className="text-3xl font-extrabold text-white">
                        ₹{yearly ? plan.yearlyPrice : plan.monthlyPrice}
                      </span>
                      <span className="text-white/40 text-sm mb-1">/mo</span>
                    </div>
                  )}
                  {yearly && plan.monthlyPrice > 0 && (
                    <p className="text-green-400 text-xs mt-1">
                      Save ₹{(plan.monthlyPrice - plan.yearlyPrice) * 12}/year
                    </p>
                  )}
                </div>

                <Link
                  href={plan.href}
                  className={`flex items-center justify-center gap-2 w-full py-2.5 rounded-2xl text-sm font-semibold transition-all mb-5 ${
                    plan.highlight
                      ? 'bg-brand-primary hover:bg-brand-secondary text-white shadow-glow-orange'
                      : 'bg-white/10 hover:bg-white/15 text-white border border-white/10'
                  }`}
                >
                  {plan.cta}
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <ul className="space-y-2.5">
                  {plan.features.map(f => (
                    <li key={f} className="flex items-start gap-2 text-xs text-white/60">
                      <Check className="w-3.5 h-3.5 text-brand-primary mt-0.5 flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>

          {/* Guarantee */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="flex items-center justify-center gap-3 mt-10 text-white/40 text-sm"
          >
            <Shield className="w-4 h-4 text-emerald-400" />
            30-day money-back guarantee. No questions asked.
          </motion.div>
        </div>
      </section>
      <Footer />
    </main>
  );
}
