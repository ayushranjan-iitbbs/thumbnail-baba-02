'use client';

import { useState } from 'react';
import { HelpCircle, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import PageShell from '@/components/layout/PageShell';

const FAQS = [
  { q: 'How do credits work?', a: 'Every download costs 5 credits. New users get 20 credits free, which is enough for 4 downloads of any template or your own custom design. Buy more credits anytime from the profile menu.' },
  { q: 'Can I use the templates commercially?', a: 'Yes. All downloads can be used on YouTube, Instagram, Facebook, and any commercial channel. Templates by other users on the public gallery are also free for commercial use.' },
  { q: 'Do downloads expire?', a: 'No. Once you download a thumbnail, it\'s yours forever. We don\'t add watermarks, time limits, or hidden charges.' },
  { q: 'How do I become Pro?', a: 'Pro users get unlimited downloads, premium-only templates, and AI features without credit costs. Upgrade via "Upgrade to Pro" in your profile menu. Plans start at ₹199/month.' },
  { q: 'Can I share my own templates?', a: 'Yes! Save your design, share the link, and others can use it as a starting point. Top creators may be featured in the public template gallery.' },
  { q: 'What payment methods do you accept?', a: 'We accept UPI, debit/credit cards, and net banking via Razorpay. All payments are processed securely.' },
  { q: 'How do I cancel my Pro subscription?', a: 'Go to Profile Settings → Subscription → Cancel. You\'ll retain Pro features until the end of your current billing cycle.' },
  { q: 'I lost access to my account. What now?', a: 'Sign in with the same phone number you registered with — your account, designs, and credits will be restored. Contact support if you no longer have that number.' },
];

export default function FaqPage() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <PageShell title="Frequently Asked Questions" subtitle="Quick answers to common questions" icon={HelpCircle} maxWidth="normal">
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        {FAQS.map((faq, i) => (
          <div key={i} className="border-b border-gray-100 last:border-b-0">
            <button
              onClick={() => setOpen(open === i ? null : i)}
              className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-gray-50 transition-colors"
            >
              <span className="font-semibold text-gray-900 pr-4">{faq.q}</span>
              <ChevronDown className={`w-5 h-5 text-gray-400 flex-shrink-0 transition-transform ${open === i ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence>
              {open === i && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <p className="px-6 pb-4 text-gray-600 leading-relaxed">{faq.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
      <p className="text-center text-sm text-gray-500 mt-6">
        Still have questions? <a href="/contact" className="text-indigo-600 font-semibold">Contact us</a>
      </p>
    </PageShell>
  );
}