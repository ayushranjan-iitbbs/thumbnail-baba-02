'use client';

import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { Ban, Sparkles, X } from 'lucide-react';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

interface Props {
  onClose: () => void;
  onUpgrade: () => void;     // open pricing modal / coins modal
  required?: number;
  current?: number;
}

/* Modal shown when a user tries to use a template/feature without enough credits.
   Mirrors the reference design but in our indigo/amber palette. */
export default function InsufficientCreditsModal({ onClose, onUpgrade, required = 5, current = 0 }: Props) {
  const router = useRouter();

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="relative w-full max-w-md rounded-3xl overflow-hidden shadow-2xl bg-white"
        onClick={e => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white shadow-md hover:bg-gray-50 flex items-center justify-center z-20"
        >
          <X className="w-4 h-4 text-gray-600" />
        </button>
        {/* Top section — indigo gradient with the big "no" circle */}
        <div
          className="relative py-10 px-6 text-center text-white"
          style={{
            background: `linear-gradient(135deg, ${indigo.dark}, ${indigo.mid}, ${indigo.base})`,
          }}
        >
          <h3 className="font-black text-2xl mb-6">Insufficient Credits!</h3>
          <div className="flex items-center justify-center">
            <div className="relative w-24 h-24 rounded-full bg-amber-400 flex items-center justify-center shadow-2xl ring-4 ring-white/20">
              <Ban className="w-12 h-12 text-red-500" strokeWidth={2.5} />
            </div>
          </div>
          <p className="text-sm mt-5 opacity-90">
            You need <strong className="text-amber-300">{required} credits</strong> to use this template.
            <br />
            You currently have <strong className="text-amber-300">{current}</strong>.
          </p>
        </div>

        {/* Bottom amber section with action buttons */}
        <div className="bg-amber-400 p-6 space-y-3">
          <button
            onClick={() => { onClose(); onUpgrade(); }}
            className="w-full bg-white py-4 rounded-xl font-black text-base tracking-wide shadow-lg hover:shadow-xl transition-shadow"
            style={{ color: indigo.base }}
          >
            UPGRADE TO EDIT
          </button>
          <button
            onClick={() => { onClose(); router.push('/'); }}
            className="w-full py-3.5 rounded-xl font-bold text-base border-2 border-amber-900/30 text-amber-900 hover:bg-amber-300 transition-colors"
          >
            Back to Home
          </button>
          <p className="flex items-center justify-center gap-2 text-amber-900 text-xs font-bold pt-1">
            <Sparkles className="w-4 h-4" />
            40% off in ₹599 plan — Hurry up!
          </p>
        </div>
      </motion.div>
    </div>
  );
}