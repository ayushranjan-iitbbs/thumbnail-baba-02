'use client';

import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, ChevronLeft, ChevronRight, Edit3 } from 'lucide-react';
import CustomSizeModal from '@/components/home/CustomSizeModal';
import { CATEGORIES } from '@/lib/constants';

interface HeroProps {
  onSearch?: (q: string) => void;
  onCategory?: (cat: string) => void;
  activeCategory?: string;
}

export default function Hero({ onSearch, onCategory, activeCategory = 'all' }: HeroProps) {
  const [query, setQuery] = useState('');
  const [showCustomSize, setShowCustomSize] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const scrollBy = (dir: 'left' | 'right') => {
    if (!scrollRef.current || !containerRef.current) return;
    const containerW = containerRef.current.offsetWidth;
    let visibleItems = 3;
    if (window.innerWidth >= 1280) visibleItems = 9;
    else if (window.innerWidth >= 768) visibleItems = 6;
    else if (window.innerWidth >= 640) visibleItems = 4;
    const itemW = containerW / visibleItems;
    scrollRef.current.scrollBy({
      left: dir === 'left' ? -itemW * visibleItems : itemW * visibleItems,
      behavior: 'smooth',
    });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch?.(query);
  };

  return (
    <>
      {/* Sticky wrapper: hero stays pinned to the top of the viewport when
         the page scrolls. `top-14 sm:top-16` matches Navbar height so it sits
         flush below the navbar. `z-30` keeps it above the template grid but
         below modals (which use z-100+). */}
      <div className="sticky top-14 sm:top-16 z-30 bg-gray-50 px-3 sm:px-6 pt-3 pb-8">
        <div
          className="relative rounded-2xl"
          style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 30%, #312e81 60%, #4338ca 85%, #6366f1 100%)' }}
        >
          {/* Grid overlay */}
          <div
            className="absolute inset-0 rounded-2xl pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.07) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.07) 1px,transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />

          {/* Create design — opens the custom-size modal instead of routing to /editor */}
          <div className="relative z-10 flex justify-end px-5 pt-4">
            <button
              onClick={() => setShowCustomSize(true)}
              className="flex items-center gap-1.5 border border-white/40 text-white text-xs font-medium px-4 py-1.5 rounded-full hover:bg-white/10 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" /> Create design
            </button>
          </div>

          {/* Icons row */}
          <div className="relative z-10 flex items-center px-2 pt-2 pb-12">

            <button
              onClick={() => scrollBy('left')}
              className="flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>

            <div ref={containerRef} className="flex-1 overflow-hidden mx-1">
              <motion.div
                ref={scrollRef}
                className="flex overflow-x-auto scrollbar-hide"
                style={{ scrollSnapType: 'x mandatory' }}
                initial="hidden"
                animate="show"
                variants={{
                  hidden: {},
                  show: {
                    transition: {
                      staggerChildren: 0.06,
                      delayChildren: 0.1,
                    },
                  },
                }}
              >
                {CATEGORIES.map(cat => (
                  <motion.button
                    key={cat.id}
                    variants={{
                      hidden: { opacity: 0, y: 16, scale: 0.85 },
                      show: {
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: {
                          type: 'spring',
                          stiffness: 200,
                          damping: 20,
                          mass: 0.8,
                        },
                      },
                    }}
                    onClick={() => onCategory?.(cat.id)}
                    style={{ scrollSnapAlign: 'start' }}
                    className="group flex flex-col items-center flex-shrink-0 py-2
                      w-1/3 sm:w-1/4 md:w-1/6 xl:w-[11.11%]
                      px-1 sm:px-2 md:px-3"
                    whileHover={{ y: -3, scale: 1.06 }}
                    whileTap={{ scale: 0.92 }}
                    transition={{ type: 'spring', stiffness: 350, damping: 18 }}
                  >
                    {/* Static icon — no idle float/bob animation */}
                    <div
                      style={{
                        width: 'clamp(50px, 7.5vw, 74px)',
                        height: 'clamp(50px, 7.5vw, 74px)',
                        borderRadius: '50%',
                        overflow: 'hidden',
                        flexShrink: 0,
                        outline: activeCategory === cat.id ? '3px solid white' : 'none',
                        outlineOffset: '2px',
                      }}
                    >
                      <img
                        src={cat.icon}
                        alt={cat.label}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </div>

                    <span
                      className="text-white font-bold text-center leading-tight mt-2"
                      style={{ fontSize: 'clamp(9px, 1.1vw, 12px)', maxWidth: '88px' }}
                    >
                      {cat.label}
                    </span>
                  </motion.button>
                ))}
              </motion.div>
            </div>

            <button
              onClick={() => scrollBy('right')}
              className="flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>

          {/* Search bar — half-hangs below the gradient panel */}
          <div className="absolute bottom-0 translate-y-1/2 left-0 right-0 flex justify-center px-6 z-20">
            <form onSubmit={handleSearch} className="w-full max-w-lg">
              <div className="relative shadow-xl" style={{ borderRadius: '9999px' }}>
                <input
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Search templates..."
                  style={{ borderRadius: '9999px' }}
                  className="w-full bg-white px-6 py-3.5 pr-14 text-gray-600 placeholder-gray-400 text-sm outline-none border border-gray-100 focus:ring-2 focus:ring-indigo-200 transition-all block"
                />
                <button
                  type="submit"
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <Search className="w-5 h-5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Custom size modal */}
      <AnimatePresence>
        {showCustomSize && <CustomSizeModal onClose={() => setShowCustomSize(false)} />}
      </AnimatePresence>
    </>
  );
}