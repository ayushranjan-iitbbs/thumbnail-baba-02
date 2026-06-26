'use client';

import { motion } from 'framer-motion';
import Navbar from '@/components/layout/Navbar';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

interface Props {
  title: string;
  subtitle?: string;
  icon?: any;
  children: React.ReactNode;
  /* Content max-width:
     - 'narrow' (~720px): reading-optimized for legal/text pages (Terms, Privacy)
     - 'normal' (~960px): forms and medium dashboards (Contact, Suggest)
     - 'wide'   (~1280px): grids, leaderboards, dashboards — default
     - 'full'   (~1536px): full-bleed for grids needing max columns */
  maxWidth?: 'narrow' | 'normal' | 'wide' | 'full';
}

/* Both header and body now share the SAME width so they line up cleanly on
   desktop. On narrow viewports they still center and shrink naturally. */
const widthClass = {
  narrow: 'max-w-3xl',     // ~720px — reading width
  normal: 'max-w-5xl',     // ~960px — form pages
  wide:   'max-w-7xl',     // ~1280px — default, matches main app shell
  full:   'max-w-screen-2xl', // ~1536px — gallery / max grid
};

export default function PageShell({ title, subtitle, icon: Icon, children, maxWidth = 'wide' }: Props) {
  const widthCls = widthClass[maxWidth];

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="px-4 sm:px-6 lg:px-8 pt-6 pb-16">
        {/* Header card — same width as content below */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className={`relative ${widthCls} mx-auto mb-6 rounded-2xl overflow-hidden text-white`}
          style={{ background: `linear-gradient(135deg, ${indigo.dark}, ${indigo.mid}, ${indigo.base})` }}
        >
          <div className="absolute inset-0 opacity-25 pointer-events-none" style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.07) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }} />
          <div className="relative flex items-center gap-4 px-5 py-6 sm:px-8 sm:py-7">
            {Icon && (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center flex-shrink-0">
                <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-black truncate">{title}</h1>
              {subtitle && <p className="text-white/80 text-xs sm:text-sm lg:text-base mt-1">{subtitle}</p>}
            </div>
          </div>
        </motion.div>

        {/* Content — same width */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className={`${widthCls} mx-auto`}
        >
          {children}
        </motion.div>
      </main>
    </div>
  );
}