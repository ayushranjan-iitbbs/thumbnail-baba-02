'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { X, ChevronDown, Sparkles } from 'lucide-react';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

type Unit = 'px' | 'in' | 'cm' | 'mm';

interface Preset {
  id: string;
  label: string;
  width: number;
  height: number;
  aspect: string;
  gradient: string;
}

interface RatioPreset {
  id: string;
  ratio: string;            // "1:1", "16:9", etc.
  label: string;
  baseSize: number;         // px on the longer side
  width: number;
  height: number;
  description: string;      // where this ratio is typically used
}

const PRESETS: Preset[] = [
  { id: 'yt-thumb',     label: 'YouTube Thumbnail',    width: 1280, height: 720,  aspect: '16/9',    gradient: 'linear-gradient(135deg, #f97316, #ef4444)' },
  { id: 'ig-post',      label: 'Instagram Post',       width: 1080, height: 1080, aspect: '1/1',     gradient: 'linear-gradient(135deg, #ec4899, #8b5cf6)' },
  { id: 'ig-story',     label: 'Instagram Story',      width: 1080, height: 1920, aspect: '9/16',    gradient: 'linear-gradient(135deg, #8b5cf6, #4338ca)' },
  { id: 'yt-banner',    label: 'YouTube Channel Art',  width: 2560, height: 1440, aspect: '16/9',    gradient: 'linear-gradient(135deg, #06b6d4, #4338ca)' },
  { id: 'fb-post',      label: 'Facebook Post',        width: 1200, height: 630,  aspect: '40/21',   gradient: 'linear-gradient(135deg, #3b82f6, #1d4ed8)' },
  { id: 'twitter-post', label: 'X / Twitter Post',     width: 1600, height: 900,  aspect: '16/9',    gradient: 'linear-gradient(135deg, #0f172a, #475569)' },
  { id: 'a4',           label: 'A4 Print',             width: 2480, height: 3508, aspect: '210/297', gradient: 'linear-gradient(135deg, #fbbf24, #f59e0b)' },
  { id: 'square',       label: 'Square Poster',        width: 2000, height: 2000, aspect: '1/1',     gradient: 'linear-gradient(135deg, #10b981, #059669)' },
];

/* Common aspect-ratio presets. Each computes width/height from the same base
   so the longer side is always the chosen base size. Lets the user think in
   ratios rather than pixels — "I want a 4:3 design" vs "I want 1280x960". */
const RATIO_PRESETS: RatioPreset[] = [
  { id: '1-1',    ratio: '1:1',    label: 'Square',       baseSize: 1080, width: 1080, height: 1080, description: 'IG posts, profile pictures' },
  { id: '4-5',    ratio: '4:5',    label: 'Portrait',     baseSize: 1080, width: 864,  height: 1080, description: 'IG portrait posts' },
  { id: '3-4',    ratio: '3:4',    label: 'Tall',         baseSize: 1080, width: 810,  height: 1080, description: 'Pinterest, vertical print' },
  { id: '9-16',   ratio: '9:16',   label: 'Story',        baseSize: 1920, width: 1080, height: 1920, description: 'Reels, stories, TikTok' },
  { id: '16-9',   ratio: '16:9',   label: 'Landscape',    baseSize: 1280, width: 1280, height: 720,  description: 'YouTube thumbnails' },
  { id: '4-3',    ratio: '4:3',    label: 'Classic',      baseSize: 1280, width: 1280, height: 960,  description: 'Classic photo print' },
  { id: '3-2',    ratio: '3:2',    label: 'Photo',        baseSize: 1500, width: 1500, height: 1000, description: 'DSLR / film photo' },
  { id: '21-9',   ratio: '21:9',   label: 'Ultra-wide',   baseSize: 1680, width: 1680, height: 720,  description: 'Cinematic banner' },
];

interface Props {
  onClose: () => void;
}

/* Convert a user value (in selected unit) to pixels at 96 DPI.
   - 1 inch = 96 px
   - 1 cm   = 37.795 px
   - 1 mm   = 3.7795 px */
function toPx(value: number, unit: Unit): number {
  switch (unit) {
    case 'in': return Math.round(value * 96);
    case 'cm': return Math.round(value * 37.795);
    case 'mm': return Math.round(value * 3.7795);
    default:   return Math.round(value);
  }
}

export default function CustomSizeModal({ onClose }: Props) {
  const router = useRouter();
  // Three modes: 'custom' (free w/h), 'ratio' (aspect-ratio picker), 'preset' (named common sizes)
  const [mode, setMode] = useState<'custom' | 'ratio' | 'preset'>('preset');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [unit, setUnit] = useState<Unit>('px');

  // Ratio mode state — pick a ratio and a base size, w/h are auto-derived
  const [selectedRatio, setSelectedRatio] = useState<RatioPreset>(RATIO_PRESETS[0]);
  const [ratioBaseSize, setRatioBaseSize] = useState<string>('1080');

  const canApplyCustom = width !== '' && height !== '' && +width > 0 && +height > 0;
  const canApplyRatio  = +ratioBaseSize > 0;

  const applyCustom = () => {
    if (!canApplyCustom) return;
    const w = toPx(+width, unit);
    const h = toPx(+height, unit);
    router.push(`/editor?w=${w}&h=${h}`);
    onClose();
  };

  /* Apply a ratio preset. Computes w/h from the ratio + base size:
     e.g., 16:9 ratio with base 1280 → 1280×720. The longer side always gets
     the base size, the shorter side is computed from the ratio. */
  const applyRatio = () => {
    if (!canApplyRatio) return;
    const [rW, rH] = selectedRatio.ratio.split(':').map(Number);
    const base = +ratioBaseSize;
    let w: number, h: number;
    if (rW >= rH) {
      // Landscape or square — longer side is width
      w = base;
      h = Math.round((base * rH) / rW);
    } else {
      // Portrait — longer side is height
      h = base;
      w = Math.round((base * rW) / rH);
    }
    router.push(`/editor?w=${w}&h=${h}`);
    onClose();
  };

  const applyPreset = (p: Preset) => {
    router.push(`/editor?w=${p.width}&h=${p.height}&preset=${p.id}`);
    onClose();
  };

  /* Visual aspect-ratio mini-rectangle for the ratio tile.
     Renders a small rectangle proportional to the ratio so the user can see
     at a glance what shape they're picking — much clearer than a generic icon. */
  const RatioShape = ({ ratio, active }: { ratio: string; active: boolean }) => {
    const [w, h] = ratio.split(':').map(Number);
    const maxSide = 22;
    const renderW = w >= h ? maxSide : (maxSide * w) / h;
    const renderH = h >= w ? maxSide : (maxSide * h) / w;
    return (
      <div className="flex items-center justify-center" style={{ width: maxSide, height: maxSide }}>
        <div
          className={`rounded-sm transition-colors ${active ? 'bg-indigo-500' : 'bg-gray-300'}`}
          style={{ width: renderW, height: renderH }}
        />
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.18 }}
        className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white shadow-md hover:bg-gray-100 flex items-center justify-center"
        >
          <X className="w-4 h-4 text-gray-600" />
        </button>

        <div className="overflow-y-auto px-6 sm:px-10 py-8 sm:py-10">
          <h2 className="text-center font-black text-2xl sm:text-3xl text-gray-900 mb-6">
            Choose your size
          </h2>

          {/* Mode switcher */}
          <div className="flex justify-center mb-8">
            <div className="inline-flex bg-gray-100 rounded-full p-1">
              {(['preset', 'ratio', 'custom'] as const).map(m => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`px-5 py-2 rounded-full text-sm font-semibold transition-all ${
                    mode === m
                      ? 'bg-white shadow text-gray-900'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {m === 'preset' ? 'Common sizes' : m === 'ratio' ? 'Aspect ratio' : 'Custom'}
                </button>
              ))}
            </div>
          </div>

          {/* ── ASPECT RATIO MODE ── */}
          {mode === 'ratio' && (
            <div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                {RATIO_PRESETS.map(r => {
                  const active = selectedRatio.id === r.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setSelectedRatio(r)}
                      className={`p-4 rounded-xl border-2 transition-all text-left ${
                        active
                          ? 'border-indigo-500 bg-indigo-50/40 shadow-md'
                          : 'border-gray-200 hover:border-indigo-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <RatioShape ratio={r.ratio} active={active} />
                        <span className={`text-xs font-bold ${active ? 'text-indigo-600' : 'text-gray-500'}`}>{r.ratio}</span>
                      </div>
                      <p className="font-semibold text-sm text-gray-900">{r.label}</p>
                      <p className="text-[11px] text-gray-500 leading-tight mt-0.5">{r.description}</p>
                    </button>
                  );
                })}
              </div>

              {/* Base size selector + computed output */}
              <div className="bg-gray-50 rounded-xl p-5 mb-5">
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">
                  Base size (longer side)
                </label>
                <div className="grid grid-cols-[1fr_120px] gap-3 mb-3">
                  <input
                    type="number"
                    min="100"
                    max="8000"
                    value={ratioBaseSize}
                    onChange={e => setRatioBaseSize(e.target.value)}
                    className="px-4 py-3 border border-gray-200 rounded-xl text-center font-semibold text-gray-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  />
                  <div className="px-4 py-3 border border-gray-200 rounded-xl bg-white text-center font-semibold text-gray-700">
                    {unit}
                  </div>
                </div>
                {canApplyRatio && (() => {
                  const [rW, rH] = selectedRatio.ratio.split(':').map(Number);
                  const base = +ratioBaseSize;
                  const w = rW >= rH ? base : Math.round((base * rW) / rH);
                  const h = rW >= rH ? Math.round((base * rH) / rW) : base;
                  return (
                    <p className="text-center text-sm text-gray-600">
                      Output: <span className="font-bold text-indigo-600">{w} × {h} px</span>
                      {selectedRatio.id !== '1-1' && (
                        <span className="text-gray-400"> ({selectedRatio.label})</span>
                      )}
                    </p>
                  );
                })()}
              </div>

              <button
                onClick={applyRatio}
                disabled={!canApplyRatio}
                className={`block mx-auto px-12 py-3 rounded-full font-bold text-base transition-all ${
                  canApplyRatio
                    ? 'text-white shadow-lg hover:shadow-xl'
                    : 'bg-gray-200 text-gray-500 cursor-not-allowed'
                }`}
                style={canApplyRatio ? { background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` } : undefined}
              >
                Create design
              </button>
            </div>
          )}

          {/* ── CUSTOM PIXEL/UNIT MODE ── */}
          {mode === 'custom' && (
            <div>
              <div className="grid grid-cols-[1fr_1fr_120px] gap-3 sm:gap-4 max-w-2xl mx-auto mb-5">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Width</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Width"
                    value={width}
                    onChange={e => setWidth(e.target.value)}
                    className="w-full px-4 py-3.5 border border-gray-200 rounded-xl text-center font-semibold text-gray-700 placeholder:text-gray-400 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Height</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Height"
                    value={height}
                    onChange={e => setHeight(e.target.value)}
                    className="w-full px-4 py-3.5 border border-gray-200 rounded-xl text-center font-semibold text-gray-700 placeholder:text-gray-400 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Unit</label>
                  <div className="relative">
                    <select
                      value={unit}
                      onChange={e => setUnit(e.target.value as Unit)}
                      className="w-full appearance-none px-4 py-3.5 pr-9 border border-gray-200 rounded-xl text-center font-semibold text-gray-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 bg-white cursor-pointer"
                    >
                      <option value="px">px</option>
                      <option value="in">inches</option>
                      <option value="cm">cm</option>
                      <option value="mm">mm</option>
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Live conversion preview */}
              {canApplyCustom && unit !== 'px' && (
                <p className="text-center text-xs text-gray-500 mb-5">
                  ≈ <span className="font-semibold text-indigo-600">{toPx(+width, unit)} × {toPx(+height, unit)} px</span> at 96 DPI
                </p>
              )}

              <button
                onClick={applyCustom}
                disabled={!canApplyCustom}
                className={`block mx-auto px-12 py-3 rounded-full font-bold text-base transition-all ${
                  canApplyCustom
                    ? 'text-white shadow-lg hover:shadow-xl'
                    : 'bg-gray-200 text-gray-500 cursor-not-allowed'
                }`}
                style={canApplyCustom ? { background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` } : undefined}
              >
                Apply now
              </button>
            </div>
          )}

          {/* ── COMMON SIZES MODE (the original 8 presets) ── */}
          {mode === 'preset' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5">
              {PRESETS.map(p => (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p)}
                  className="group flex flex-col items-center gap-2 hover:scale-105 transition-transform"
                >
                  <div
                    className="relative w-full rounded-xl shadow-md group-hover:shadow-xl overflow-hidden flex items-center justify-center"
                    style={{
                      aspectRatio: p.aspect,
                      background: p.gradient,
                      maxHeight: 130,
                    }}
                  >
                    <Sparkles className="absolute top-1.5 right-1.5 w-3.5 h-3.5 text-white/70" />
                    <div className="text-white text-center px-2">
                      <p className="font-black text-[10px] sm:text-xs opacity-90 leading-tight">
                        {p.width}<br />×<br />{p.height}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-gray-700 text-center leading-tight">
                    {p.label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}