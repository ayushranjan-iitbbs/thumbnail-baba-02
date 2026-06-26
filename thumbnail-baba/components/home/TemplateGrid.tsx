'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, Lock, ImageIcon, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { collection, query, orderBy, limit, getDocs, startAfter, QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import TemplatePreviewModal from '@/components/templates/TemplatepreviewModal';
import InsufficientCreditsModal from '@/components/billing/InsufficientCreditsModal';
import PricingModal from '@/components/billing/PricingModal';
import AuthModal from '@/components/auth/AuthModal';

interface Template {
  id: string;
  title: string;
  category?: string;
  thumbnail?: string;
  url?: string;
  isPro?: boolean;
  width?: number;
  height?: number;
  createdAt?: any;
}

interface Props {
  category?: string;
  search?: string;
}

const PAGE_SIZE = 32;
const CREDITS_PER_TEMPLATE = 5;

export default function TemplateGrid({ category = 'all', search = '' }: Props) {
  const router = useRouter();
  const { user } = useAuthStore();

  const [allTemplates, setAllTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState(false);

  /* Modals */
  const [previewTmpl, setPreviewTmpl] = useState<Template | null>(null);
  const [showInsufficient, setShowInsufficient] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [showAuth, setShowAuth] = useState(false);

  /* Fetch ordered by createdAt only — no composite index needed */
  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      setError(false);
      setLastDoc(null);
      setHasMore(true);

      try {
        const qRef = query(
          collection(db, 'templates'),
          orderBy('createdAt', 'desc'),
          limit(PAGE_SIZE)
        );

        const snap = await getDocs(qRef);
        if (cancelled) return;

        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Template));
        setAllTemplates(docs);
        setLastDoc(snap.docs[snap.docs.length - 1] || null);
        setHasMore(snap.docs.length === PAGE_SIZE);
      } catch (e) {
        if (!cancelled) {
          console.warn('[TemplateGrid] fetch failed', e);
          setError(true);
          setAllTemplates([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, []);

  /* Apply category + search filters client-side */
  const filtered = allTemplates.filter(t => {
    if (category !== 'all' && t.category !== category) return false;
    if (search && !(t.title || '').toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const loadMore = async () => {
    if (!lastDoc || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const qRef = query(
        collection(db, 'templates'),
        orderBy('createdAt', 'desc'),
        startAfter(lastDoc),
        limit(PAGE_SIZE)
      );
      const snap = await getDocs(qRef);
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Template));
      setAllTemplates(prev => [...prev, ...docs]);
      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === PAGE_SIZE);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoadingMore(false);
    }
  };

  /* Use Template flow:
     1. Must be logged in
     2. Pro users: free pass — go straight to editor
     3. Free users: must have >= CREDITS_PER_TEMPLATE coins
     4. Insufficient → open insufficient-credits modal */
  const handleUseTemplate = (tmpl: Template) => {
    if (!user) {
      setPreviewTmpl(null);
      setShowAuth(true);
      return;
    }
    const isPro = user.plan === 'pro' || user.plan === 'premium';
    const coins = user.coins ?? 0;
    if (!isPro && coins < CREDITS_PER_TEMPLATE) {
      setPreviewTmpl(null);
      setShowInsufficient(true);
      return;
    }
    setPreviewTmpl(null);
    router.push(`/editor?template=${tmpl.id}`);
  };

  const gridCls = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4";

  return (
    <>
      <section className="max-w-7xl mx-auto px-3 sm:px-5 pt-10 pb-6">
        {loading ? (
          <div className={gridCls}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-lg overflow-hidden bg-white shadow-sm border border-gray-100">
                <div className="aspect-video skeleton" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-indigo-50 to-purple-50 flex items-center justify-center mb-4">
              <Sparkles className="w-9 h-9 text-indigo-300" />
            </div>
            <h3 className="text-gray-900 font-bold text-lg mb-1.5">
              {error
                ? 'Unable to load templates'
                : search
                  ? 'No templates match your search'
                  : category !== 'all'
                    ? `No ${category} templates yet`
                    : 'No active templates yet'
              }
            </h3>
            <p className="text-gray-400 text-sm max-w-sm">
              {error
                ? 'Please check your internet connection and try again.'
                : search
                  ? `We couldn't find anything for "${search}". Try a different keyword.`
                  : 'Templates will appear here once they are added. Check back soon!'
              }
            </p>
          </div>
        ) : (
          <>
            <div className={gridCls}>
              <AnimatePresence mode="popLayout">
                {filtered.map((tmpl, idx) => (
                  <motion.button
                    key={tmpl.id}
                    type="button"
                    onClick={() => setPreviewTmpl(tmpl)}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: idx < 16 ? idx * 0.025 : 0 }}
                    className="group relative bg-white rounded-lg overflow-hidden border border-gray-100 shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer text-left w-full"
                  >
                    <div className="relative overflow-hidden" style={{ aspectRatio: '16/9' }}>
                      {(tmpl.thumbnail || tmpl.url) ? (
                        <img
                          src={tmpl.thumbnail || tmpl.url}
                          alt={tmpl.title || ''}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full bg-gray-100 flex items-center justify-center">
                          <ImageIcon className="w-8 h-8 text-gray-300" />
                        </div>
                      )}

                      {/* Eye icon — clarifies the card opens a preview */}
                      <div className="absolute top-2 right-2 z-10">
                        <div className="w-8 h-8 bg-black/40 group-hover:bg-black/60 backdrop-blur-sm rounded-full flex items-center justify-center text-white transition-colors">
                          <Eye className="w-4 h-4" />
                        </div>
                      </div>

                      {tmpl.isPro && (
                        <div className="absolute top-2 left-2 z-10">
                          <span className="flex items-center gap-1 bg-yellow-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
                            <Lock className="w-2.5 h-2.5" /> PRO
                          </span>
                        </div>
                      )}

                      {/* Hover hint — replaces the old Edit button */}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all duration-200 flex items-center justify-center z-[5] pointer-events-none">
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-white/90 text-gray-900 text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg">
                          Click to preview
                        </span>
                      </div>
                    </div>
                  </motion.button>
                ))}
              </AnimatePresence>
            </div>

            {hasMore && (
              <div className="text-center mt-8">
                <button
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-8 py-3 rounded-full transition-all text-sm shadow-sm disabled:opacity-50"
                >
                  {loadingMore ? 'Loading...' : 'Load More Templates'}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Preview modal */}
      <AnimatePresence>
        {previewTmpl && (
          <TemplatePreviewModal
            template={previewTmpl}
            onClose={() => setPreviewTmpl(null)}
            onUse={handleUseTemplate}
          />
        )}
      </AnimatePresence>

      {/* Insufficient credits — shown when user lacks the required credits */}
      <AnimatePresence>
        {showInsufficient && (
          <InsufficientCreditsModal
            required={CREDITS_PER_TEMPLATE}
            current={user?.coins ?? 0}
            onClose={() => setShowInsufficient(false)}
            onUpgrade={() => setShowPricing(true)}
          />
        )}
      </AnimatePresence>

      {/* Pricing — opened from insufficient-credits "Upgrade to edit" */}
      <AnimatePresence>
        {showPricing && <PricingModal onClose={() => setShowPricing(false)} />}
      </AnimatePresence>

      {/* Auth — if user clicked Use Template while logged out */}
      <AnimatePresence>
        {showAuth && <AuthModal onClose={() => setShowAuth(false)} initialView="login" />}
      </AnimatePresence>
    </>
  );
}