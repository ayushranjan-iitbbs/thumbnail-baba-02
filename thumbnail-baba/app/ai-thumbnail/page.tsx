'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, Sparkles, Coins, X, Loader2, Download, Image as ImageIcon, ChevronDown, Wallet, Plus,
} from 'lucide-react';
import { collection, getDocs, query, where, orderBy, limit, addDoc, serverTimestamp, doc, updateDoc } from 'firebase/firestore';
import { ref as storageRef, getDownloadURL, uploadString } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import { withAuth } from '@/components/providers/withAuth';
import Navbar from '@/components/layout/Navbar';
import AddCoinsModal from '@/components/billing/AddCoinsModal';
import toast from 'react-hot-toast';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

const COIN_COST_PER_GEN = 5;

type Mode = 'thumbnail' | 'reels' | 'poster';

const MODES: { id: Mode; label: string; w: number; h: number }[] = [
  { id: 'thumbnail', label: 'Thumbnail', w: 1280, h: 720 },
  { id: 'reels',     label: 'Reels',     w: 1080, h: 1920 },
  { id: 'poster',    label: 'Poster',    w: 1024, h: 1280 },
];

const STYLES = [
  { id: 'edu-1',     label: 'Educational Design-1', hint: 'educational thumbnail design, clean modern look, vibrant colors' },
  { id: 'edu-2',     label: 'Educational Design-2', hint: 'classroom style educational poster, blackboard chalk feel' },
  { id: 'gaming',    label: 'Gaming Design',        hint: 'epic gaming thumbnail, dramatic lighting, action shot, neon highlights' },
  { id: 'news',      label: 'News Design',          hint: 'breaking news thumbnail, bold headlines, urgent feel' },
  { id: 'tech',      label: 'Tech Design',          hint: 'modern tech aesthetic, sleek minimalist, blue and white tones' },
  { id: 'tutorial',  label: 'Tutorial Design',      hint: 'how-to tutorial thumbnail, step-by-step visual hierarchy' },
  { id: 'finance',   label: 'Finance Design',       hint: 'finance/business thumbnail, professional look, graphs charts' },
  { id: 'lifestyle', label: 'Lifestyle Design',     hint: 'lifestyle vlog thumbnail, warm tones, candid photography style' },
];

interface AiGeneration {
  id: string;
  prompt: string;
  src: string;
  mode?: Mode;
  style?: string;
  createdAt?: any;
}

function AiThumbnailPage() {
  const { user, updateCoins } = useAuthStore();
  const [mode, setMode] = useState<Mode>('thumbnail');
  const [style, setStyle] = useState(STYLES[0]);
  const [styleOpen, setStyleOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [refImage, setRefImage] = useState<{ src: string; name: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [history, setHistory] = useState<AiGeneration[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [coinsOpen, setCoinsOpen] = useState(false);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);

  /* Load history from Firestore */
  useEffect(() => {
    if (!user?.uid) { setLoadingHistory(false); return; }
    (async () => {
      try {
        const snap = await getDocs(query(
          collection(db, 'aiGenerations'),
          where('userId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(40),
        ));
        setHistory(snap.docs.map(d => ({ id: d.id, ...d.data() } as AiGeneration)));
      } catch {
        setHistory([]);
      } finally {
        setLoadingHistory(false);
      }
    })();
  }, [user?.uid]);

  const handleGenerate = async () => {
    if (!user) return toast.error('Please login first');
    if (!prompt.trim()) return toast.error('Please describe your thumbnail');

    const coins = (user as any).aiCoins ?? user.coins ?? 0;
    if (coins < COIN_COST_PER_GEN) {
      toast.error(`You need ${COIN_COST_PER_GEN} AI coins to generate. Buy AI coins from your profile menu.`);
      setCoinsOpen(true);
      return;
    }

    setGenerating(true);
    toast.loading('Generating your design…', { id: 'aigen' });

    try {
      // Build the prompt with style hint
      const fullPrompt = `${prompt.trim()}. Style: ${style.hint}`;
      const modeInfo = MODES.find(m => m.id === mode)!;

      const res = await fetch('/api/ai-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: fullPrompt,
          imageDataUrl: refImage?.src,
          width: modeInfo.w,
          height: modeInfo.h,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Generation failed');

      // Deduct coins client-side optimistically + sync to Firestore (both
      // aiCoins and legacy coins fields so older code paths still work).
      const newCoins = coins - COIN_COST_PER_GEN;
      updateCoins(newCoins);
      try {
        await updateDoc(doc(db, 'users', user.uid), { aiCoins: newCoins, coins: newCoins });
      } catch (e) {
        console.warn('Could not sync coin deduction to Firestore', e);
      }

      // Upload to Firebase Storage + record in Firestore
      try {
        const path = `ai-generations/${user.uid}/${Date.now()}.png`;
        const sref = storageRef(storage, path);
        await uploadString(sref, json.dataUrl, 'data_url');
        const url = await getDownloadURL(sref);
        const docRef = await addDoc(collection(db, 'aiGenerations'), {
          userId: user.uid,
          prompt: fullPrompt,
          src: url,
          mode,
          style: style.id,
          storagePath: path,
          createdAt: serverTimestamp(),
        });
        const newItem: AiGeneration = {
          id: docRef.id,
          prompt: fullPrompt,
          src: url,
          mode,
          style: style.id,
        };
        setHistory(prev => [newItem, ...prev]);
        setPreviewIdx(0);
      } catch (e) {
        // Even if Storage upload fails, show the generated image inline
        const fallbackItem: AiGeneration = {
          id: `tmp-${Date.now()}`,
          prompt: fullPrompt,
          src: json.dataUrl,
          mode,
          style: style.id,
        };
        setHistory(prev => [fallbackItem, ...prev]);
        setPreviewIdx(0);
      }

      const usedReference = refImage && json.provider === 'openai-edit';
      toast.success(
        usedReference
          ? 'Design created from your reference ✨'
          : 'Design generated ✨',
        { id: 'aigen' },
      );
    } catch (e: any) {
      toast.error(e.message || 'Generation failed', { id: 'aigen' });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-violet-50">
      <Navbar />

      {/* Header */}
      <div className="max-w-6xl mx-auto px-4 pt-6 pb-8">
        <div className="flex flex-col items-center gap-3">
          <h1
            className="text-2xl sm:text-3xl font-black text-center"
            style={{ color: indigo.dark }}
          >
            AI Thumbnail Studio
          </h1>
          <p className="text-sm text-gray-500 text-center max-w-md">
            Describe your design, pick a style, and let AI create it. Each generation costs <strong>{COIN_COST_PER_GEN} coin</strong>.
          </p>

          {/* Mode tabs */}
          <div className="flex items-center gap-2 mt-2 p-1.5 bg-white rounded-full shadow-md">
            {MODES.map(m => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`px-4 sm:px-6 py-2 rounded-full text-sm font-semibold transition-all ${
                    active ? 'text-white' : 'text-gray-600 hover:bg-gray-50'
                  }`}
                  style={active ? {
                    background: `linear-gradient(135deg, ${indigo.light}, ${indigo.base})`,
                    boxShadow: `0 4px 14px ${indigo.base}40`,
                  } : undefined}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main generation card */}
      <div className="max-w-6xl mx-auto px-4">
        {/* Style picker row */}
        <div className="flex items-center gap-3 mb-4">
          <span className="text-sm font-semibold text-gray-700">Style:</span>
          <div className="relative">
            <button
              onClick={() => setStyleOpen(v => !v)}
              className="flex items-center gap-2 bg-white px-4 py-2 rounded-full text-sm font-semibold border border-gray-200 hover:border-indigo-400 transition-colors min-w-[200px]"
              style={{ color: indigo.base }}
            >
              <span>{style.label}</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${styleOpen ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence>
              {styleOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="absolute top-full left-0 mt-2 w-64 bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden z-20"
                >
                  {STYLES.map(s => (
                    <button
                      key={s.id}
                      onClick={() => { setStyle(s); setStyleOpen(false); }}
                      className={`w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-indigo-50 transition-colors ${
                        s.id === style.id ? 'bg-indigo-50 text-indigo-700' : 'text-gray-700'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Generation card — indigo gradient like screenshot 2 but in our palette */}
        <div
          className="rounded-3xl p-4 sm:p-6 shadow-2xl"
          style={{
            background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base}, ${indigo.light})`,
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-4">
            {/* Prompt textarea */}
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              rows={6}
              placeholder="Describe your thumbnail (e.g. 'A teacher explaining maths on a chalkboard, bright colors, surprised expression')"
              className="w-full bg-white rounded-2xl p-4 text-sm outline-none focus:ring-2 focus:ring-white/40 resize-none placeholder:text-gray-400 text-gray-800"
              style={{ minHeight: '160px' }}
            />

            {/* Reference image upload */}
            <label
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = ev => setRefImage({ src: ev.target?.result as string, name: f.name });
                r.readAsDataURL(f);
              }}
              className="relative bg-white border-2 border-dashed border-white/40 rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:border-white/80 transition-colors p-3 min-h-[160px] overflow-hidden"
            >
              {refImage ? (
                <>
                  <img src={refImage.src} className="absolute inset-0 w-full h-full object-contain p-2" alt="" />
                  <button
                    onClick={(e) => { e.preventDefault(); setRefImage(null); }}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </>
              ) : (
                <>
                  <Upload className="w-7 h-7 mb-2 text-gray-400" />
                  <p className="text-sm font-bold text-gray-700">Upload Image</p>
                  <p className="text-xs text-gray-400 mt-0.5">Click or drag & drop</p>
                  <p className="text-[10px] text-gray-300 mt-1">(optional)</p>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0]; if (!f) return;
                  const r = new FileReader();
                  r.onload = ev => setRefImage({ src: ev.target?.result as string, name: f.name });
                  r.readAsDataURL(f);
                }}
              />
            </label>
          </div>

          {/* Coins display + Generate button */}
          <div className="flex items-center justify-between mt-4 gap-3">
            <button
              onClick={() => setCoinsOpen(true)}
              className="flex items-center gap-2 bg-white/15 hover:bg-white/25 backdrop-blur-sm px-4 py-2 rounded-full transition-colors text-white"
            >
              <Coins className="w-4 h-4 text-amber-300" />
              <span className="text-sm font-semibold">Coins: {user?.coins ?? 0}</span>
              <span className="text-[10px] font-black bg-amber-400 text-amber-900 px-1.5 py-0.5 rounded-full">+ ADD</span>
            </button>

            <button
              onClick={handleGenerate}
              disabled={generating || !prompt.trim()}
              className="flex items-center gap-2 bg-white text-indigo-700 font-black px-6 sm:px-10 py-3 rounded-full text-sm sm:text-base hover:shadow-2xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {generating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
              {generating ? 'GENERATING…' : 'GENERATE ✨'}
            </button>
          </div>
        </div>

        {/* Your Design — history */}
        <div className="mt-8 bg-white rounded-2xl shadow-lg p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-5">
            <div
              className="px-4 py-1.5 rounded-full text-white font-bold text-sm"
              style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
            >
              Your Design
            </div>
          </div>

          {loadingHistory ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="aspect-video rounded-xl bg-gray-100 animate-pulse" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-indigo-50 flex items-center justify-center">
                <ImageIcon className="w-8 h-8 text-indigo-300" />
              </div>
              <p className="text-sm text-gray-500">
                You haven't created any designs yet. Generate your first thumbnail 🚀
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {history.map((item, idx) => (
                <button
                  key={item.id}
                  onClick={() => setPreviewIdx(idx)}
                  className="group relative aspect-video rounded-xl overflow-hidden border-2 border-gray-100 hover:border-indigo-300 transition-all bg-gray-50"
                >
                  <img src={item.src} alt="" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                    <span className="text-white text-xs font-bold bg-indigo-600 px-3 py-1.5 rounded-full">View</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="h-12" />
      </div>

      {/* Preview / Download modal */}
      <AnimatePresence>
        {previewIdx !== null && history[previewIdx] && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setPreviewIdx(null)}
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-hidden flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div
                className="flex items-center justify-between px-5 py-3 text-white"
                style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
              >
                <h3 className="font-bold">Generated Design</h3>
                <button
                  onClick={() => setPreviewIdx(null)}
                  className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-auto p-4 bg-gray-50 flex items-center justify-center">
                <img
                  src={history[previewIdx].src}
                  alt=""
                  className="max-w-full max-h-[60vh] object-contain rounded-lg"
                />
              </div>
              <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row gap-2">
                <a
                  href={history[previewIdx].src}
                  download={`thumbnailbaba-${Date.now()}.png`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full font-bold text-white"
                  style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
                >
                  <Download className="w-4 h-4" /> Download PNG
                </a>
                <a
                  href={(() => {
                    const item = history[previewIdx];
                    const modeInfo = MODES.find(m => m.id === item.mode);
                    const w = modeInfo?.w || 1280;
                    const h = modeInfo?.h || 720;
                    return `/editor?image=${encodeURIComponent(item.src)}&w=${w}&h=${h}`;
                  })()}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full font-bold border-2"
                  style={{ borderColor: indigo.base, color: indigo.base }}
                >
                  <ImageIcon className="w-4 h-4" /> Edit in Studio
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {coinsOpen && <AddCoinsModal onClose={() => setCoinsOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}

export default withAuth(AiThumbnailPage);