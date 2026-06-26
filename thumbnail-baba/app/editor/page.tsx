'use client';

import { useState, useEffect, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import * as htmlToImage from 'html-to-image';
import {
  Image as ImageIcon, Upload, Sparkles, Shapes, Box, Type,
  Layers, Search, Plus, Undo2, Redo2, ChevronLeft, ChevronRight,
  Lock, Unlock, Copy, Trash2, Download, Save, FolderOpen, Cloud,
  Droplet, Palette, Sun, Moon, X, RotateCw,
  Loader2, CheckCircle2, Eye, EyeOff, Crop, ArrowUp, ArrowDown,
  Circle, Square, Minus, Triangle,
  Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, Scissors,
  MoreHorizontal, Strikethrough, Wand2, Aperture, Maximize2, Eraser, ChevronUp, ChevronDown,
  Share2, AlertCircle, Crown,
} from 'lucide-react';
import {
  collection, getDocs, query, orderBy, limit, doc, addDoc,
  updateDoc, getDoc, serverTimestamp, where,
} from 'firebase/firestore';
import { ref as storageRef, getDownloadURL, uploadString } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import { withAuth } from '@/components/providers/withAuth';
import { CATEGORIES } from '@/lib/constants';
import Navbar from '@/components/layout/Navbar';
import toast from 'react-hot-toast';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

/* Download economics:
   - Every download costs 5 credits (no exceptions for free users)
   - New user gets 20 credits → 4 downloads of any template or custom design
   - Pro/premium users get unlimited free downloads
   - Admins in admin mode get unlimited free downloads */
const DOWNLOAD_COST_CREDITS = 5;
/* Zoom limits. Manual zoom (buttons / Ctrl+wheel / pinch) goes well past 100%
   so designers can work on fine detail. Auto-fit stays capped so tiny canvases
   don't get blown up when you hit "Fit". Raise ZOOM_MAX if you ever want more. */
const ZOOM_MIN = 0.05;
const ZOOM_MAX = 8;       // 800% — effectively unlimited for design work
const ZOOM_FIT_MAX = 2;   // only used by auto-fit / the FIT button
const ZOOM_STEP = 1.25;   // geometric step per +/- click (smooth at any zoom)

type Tool = 'templates' | 'upload' | 'ai' | 'png' | 'elements' | '3dfonts' | 'text' | 'layers';
type Theme = 'light' | 'dark';
type ElementCategory = 'shapes' | 'icons' | 'images' | 'backgrounds';

const TOOLS: { id: Tool; label: string; icon: any }[] = [
  { id: 'templates', label: 'ALL Templates', icon: ImageIcon },
  { id: 'upload',    label: 'Upload',        icon: Upload },
  { id: 'ai',        label: 'AI',            icon: Sparkles },
  { id: 'png',       label: 'PNG Images',    icon: ImageIcon },
  { id: 'elements',  label: 'Elements',      icon: Shapes },
  { id: '3dfonts',   label: '3D Fonts',      icon: Box },
  { id: 'text',      label: 'Text',          icon: Type },
  { id: 'layers',    label: 'Layers',        icon: Layers },
];

const DEFAULT_FONTS = [
  { name: 'Impact',         family: 'Impact, "Arial Black", sans-serif', preview: 'CLASS-10 MATHS', weight: 900 },
  { name: 'Arial Black',    family: '"Arial Black", Impact, sans-serif', preview: 'TOP 100',        weight: 900 },
  { name: 'Bebas Neue',     family: '"Bebas Neue", Impact, sans-serif',  preview: 'BREAKING NEWS',  weight: 700 },
  { name: 'Anton',          family: 'Anton, Impact, sans-serif',         preview: 'JOB ALERT',      weight: 700 },
  { name: 'Oswald',         family: 'Oswald, sans-serif',                preview: 'TRENDING',       weight: 700 },
  { name: 'Montserrat',     family: 'Montserrat, sans-serif',            preview: 'Pro Tips',       weight: 800 },
  { name: 'Poppins',        family: 'Poppins, sans-serif',               preview: 'Quick Guide',    weight: 700 },
  { name: 'Plus Jakarta',   family: '"Plus Jakarta Sans", sans-serif',   preview: 'Stunning',       weight: 700 },
  { name: 'Playfair',       family: '"Playfair Display", Georgia, serif', preview: 'Elegant Style', weight: 700 },
  { name: 'Lobster',        family: 'Lobster, cursive',                  preview: 'Coming Soon',    weight: 400 },
  { name: 'Pacifico',       family: 'Pacifico, cursive',                 preview: 'Stay Tuned',     weight: 400, italic: true },
  { name: 'Caveat',         family: 'Caveat, cursive',                   preview: 'Wild Sale',      weight: 700 },
  { name: 'Permanent Marker',family: '"Permanent Marker", cursive',      preview: 'BIG DEAL',       weight: 400 },
  { name: 'Press Start 2P', family: '"Press Start 2P", monospace',       preview: 'LEVEL UP',       weight: 400 },
  { name: 'Bungee',         family: 'Bungee, sans-serif',                preview: 'DAZZLE',         weight: 400 },
  { name: 'Righteous',      family: 'Righteous, sans-serif',             preview: 'PARTY',          weight: 400 },
  { name: 'Black Ops One',  family: '"Black Ops One", sans-serif',       preview: 'ACTION',         weight: 400 },
  // Hindi / Devanagari script support
  { name: 'Mukta (Hindi)',          family: '"Mukta", "Noto Sans Devanagari", sans-serif',          preview: 'नमस्ते दोस्तों',  weight: 700 },
  { name: 'Hind (Hindi)',           family: '"Hind", "Noto Sans Devanagari", sans-serif',           preview: 'बड़ी खबर',         weight: 700 },
  { name: 'Anek Devanagari',        family: '"Anek Devanagari", "Noto Sans Devanagari", sans-serif',preview: 'आज की ख़बर',      weight: 800 },
  { name: 'Tiro Devanagari',        family: '"Tiro Devanagari Hindi", "Noto Sans Devanagari", serif',preview: 'शुभ दिन',         weight: 400 },
  { name: 'Noto Sans Devanagari',   family: '"Noto Sans Devanagari", sans-serif',                    preview: 'ट्रेंडिंग',        weight: 700 },
  { name: 'Georgia',        family: 'Georgia, serif',                    preview: 'Elegant',        weight: 700, italic: true },
  { name: 'Courier',        family: '"Courier New", monospace',          preview: 'TECH NEWS',      weight: 700 },
];

/* Text Style Presets — pre-styled editable text designs (Canva-style).
   Each preset is a single text element with pre-configured styling that creates
   a rich visual effect (gradient, shadow, outline, 3D, neon, etc.). Users tap
   to insert, then can edit the text content while keeping the style. */
type TextPreset = {
  id: string;
  preview: string;                      // text shown in the preset tile
  category: 'gradient' | 'shadow' | 'outline' | 'neon' | '3d' | 'classic';
  fontFamily: string;
  fontWeight: number;
  italic?: boolean;
  fontSize: number;
  color?: string;
  gradient?: string[];
  gradientAngle?: number;
  textShadow?: string;                  // CSS text-shadow value
  letterSpacing?: number;
  textTransform?: 'uppercase' | 'none';
  background?: string;                  // background fill for the text box
  padding?: number;
  borderRadius?: number;
};

const TEXT_PRESETS: TextPreset[] = [
  // ─── ENGLISH ─ Classic / Serif ───
  { id: 'coming-soon', preview: 'COMING SOON', category: 'classic',
    fontFamily: '"Playfair Display", Georgia, serif', fontWeight: 900, fontSize: 96, color: '#b91c1c',
    letterSpacing: -2, textTransform: 'uppercase' },
  { id: 'spirit-night', preview: 'SPIRIT NIGHT', category: 'classic',
    fontFamily: 'Bungee, sans-serif', fontWeight: 400, fontSize: 88, color: '#000000',
    letterSpacing: -2, textTransform: 'uppercase' },
  { id: 'seasonal', preview: 'Seasonal', category: 'classic',
    fontFamily: '"Playfair Display", Georgia, serif', fontWeight: 400, italic: true, fontSize: 84,
    color: '#5b8ec2' },
  { id: 'dazzle', preview: 'DAZZLE', category: 'classic',
    fontFamily: 'Bungee, sans-serif', fontWeight: 400, fontSize: 110, color: '#000000', letterSpacing: -3 },
  { id: 'certificate', preview: 'Certificate of\nCompletion', category: 'classic',
    fontFamily: 'Georgia, serif', fontWeight: 400, fontSize: 56, color: '#374151', letterSpacing: 1 },
  { id: 'savonne', preview: 'savonne', category: 'classic',
    fontFamily: '"Playfair Display", Georgia, serif', fontWeight: 400, italic: true, fontSize: 92,
    color: '#1f2937' },

  // ─── ENGLISH ─ Gradients ───
  { id: 'action', preview: 'ACTION', category: 'gradient',
    fontFamily: '"Black Ops One", Impact, sans-serif', fontWeight: 400, fontSize: 110,
    gradient: ['#fbbf24', '#f97316'], gradientAngle: 180, letterSpacing: -2, textTransform: 'uppercase' },
  { id: 'party', preview: 'PARTY', category: 'gradient',
    fontFamily: 'Righteous, sans-serif', fontWeight: 400, fontSize: 130,
    gradient: ['#22d3ee', '#06b6d4'], gradientAngle: 180, textTransform: 'uppercase' },
  { id: 'fire-grad', preview: 'HOT DEAL', category: 'gradient',
    fontFamily: '"Bebas Neue", Impact, sans-serif', fontWeight: 700, fontSize: 110,
    gradient: ['#fde047', '#ef4444'], gradientAngle: 180, letterSpacing: -1, textTransform: 'uppercase' },
  { id: 'ocean-grad', preview: 'BEYOND', category: 'gradient',
    fontFamily: 'Montserrat, sans-serif', fontWeight: 900, fontSize: 110,
    gradient: ['#06b6d4', '#1d4ed8'], gradientAngle: 135, letterSpacing: -3, textTransform: 'uppercase' },

  // ─── ENGLISH ─ Handwritten / Marker ───
  { id: 'wild-sale', preview: 'Wild SALE', category: 'classic',
    fontFamily: 'Caveat, cursive', fontWeight: 700, fontSize: 130, color: '#000000', letterSpacing: -3 },

  // ─── ENGLISH ─ Neon ───
  { id: 'neon-purple', preview: 'LEVEL UP', category: 'neon',
    fontFamily: '"Press Start 2P", monospace', fontWeight: 400, fontSize: 84,
    color: '#a78bfa',
    textShadow: '0 0 8px #a78bfa, 0 0 16px #7c3aed, 0 0 28px #5b21b6, 0 0 40px #5b21b6',
    letterSpacing: -2, textTransform: 'uppercase' },
  { id: 'neon-pink', preview: 'GLOW', category: 'neon',
    fontFamily: '"Bebas Neue", Impact, sans-serif', fontWeight: 700, fontSize: 120,
    color: '#fce7f3',
    textShadow: '0 0 6px #f472b6, 0 0 14px #ec4899, 0 0 26px #db2777, 0 0 40px #be185d',
    textTransform: 'uppercase' },
  { id: 'neon-cyan', preview: 'NEON CITY', category: 'neon',
    fontFamily: '"Black Ops One", sans-serif', fontWeight: 400, fontSize: 80,
    color: '#ecfeff',
    textShadow: '0 0 6px #67e8f9, 0 0 14px #06b6d4, 0 0 24px #0891b2, 0 0 40px #0e7490',
    textTransform: 'uppercase' },

  // ─── ENGLISH ─ Outline ───
  { id: 'hustle', preview: 'HUSTLE', category: 'outline',
    fontFamily: '"Press Start 2P", monospace', fontWeight: 400, fontSize: 86,
    color: 'transparent',
    textShadow: '-2px -2px 0 #84cc16, 2px -2px 0 #84cc16, -2px 2px 0 #84cc16, 2px 2px 0 #84cc16',
    letterSpacing: -2, textTransform: 'uppercase' },

  // ─── ENGLISH ─ TRUE 3D (multi-layered depth) ───
  // Real 3D effect uses 10+ stacked shadows in diagonal direction to simulate depth
  { id: '3d-gold', preview: 'EPIC', category: '3d',
    fontFamily: 'Impact, sans-serif', fontWeight: 900, fontSize: 140, color: '#fde047',
    textShadow:
      '1px 1px 0 #b45309, 2px 2px 0 #b45309, 3px 3px 0 #b45309, 4px 4px 0 #b45309, 5px 5px 0 #b45309, ' +
      '6px 6px 0 #92400e, 7px 7px 0 #92400e, 8px 8px 0 #92400e, 9px 9px 0 #78350f, 10px 10px 0 #78350f, ' +
      '11px 11px 4px rgba(0,0,0,0.4)',
    letterSpacing: -3, textTransform: 'uppercase' },
  { id: '3d-red', preview: 'POWER', category: '3d',
    fontFamily: '"Bebas Neue", Impact, sans-serif', fontWeight: 700, fontSize: 140, color: '#fee2e2',
    textShadow:
      '1px 1px 0 #991b1b, 2px 2px 0 #991b1b, 3px 3px 0 #991b1b, 4px 4px 0 #7f1d1d, 5px 5px 0 #7f1d1d, ' +
      '6px 6px 0 #7f1d1d, 7px 7px 0 #450a0a, 8px 8px 0 #450a0a, 9px 9px 6px rgba(0,0,0,0.5)',
    letterSpacing: -1, textTransform: 'uppercase' },
  { id: '3d-blue', preview: 'CRUSH IT', category: '3d',
    fontFamily: 'Impact, sans-serif', fontWeight: 900, fontSize: 110, color: '#dbeafe',
    textShadow:
      '1px 1px 0 #1e40af, 2px 2px 0 #1e40af, 3px 3px 0 #1e3a8a, 4px 4px 0 #1e3a8a, 5px 5px 0 #1e3a8a, ' +
      '6px 6px 0 #172554, 7px 7px 0 #172554, 8px 8px 8px rgba(0,0,0,0.45)',
    letterSpacing: -2, textTransform: 'uppercase' },
  { id: '3d-green', preview: 'SUCCESS', category: '3d',
    fontFamily: '"Black Ops One", sans-serif', fontWeight: 400, fontSize: 110, color: '#d1fae5',
    textShadow:
      '1px 1px 0 #065f46, 2px 2px 0 #065f46, 3px 3px 0 #064e3b, 4px 4px 0 #064e3b, 5px 5px 0 #022c22, ' +
      '6px 6px 0 #022c22, 7px 7px 6px rgba(0,0,0,0.4)',
    letterSpacing: -2, textTransform: 'uppercase' },

  // ─── ENGLISH ─ Shadow ───
  { id: 'bold-shadow', preview: 'BIG NEWS', category: 'shadow',
    fontFamily: '"Bebas Neue", Impact, sans-serif', fontWeight: 700, fontSize: 110,
    color: '#fbbf24',
    textShadow: '6px 6px 0 #b91c1c',
    letterSpacing: -1, textTransform: 'uppercase' },

  // ─── HINDI ─ Classic ───
  { id: 'hi-shubh', preview: 'शुभ दिन', category: 'classic',
    fontFamily: '"Tiro Devanagari Hindi", "Noto Sans Devanagari", serif', fontWeight: 400, fontSize: 120,
    color: '#b91c1c' },
  { id: 'hi-namaste', preview: 'नमस्ते', category: 'classic',
    fontFamily: '"Mukta", "Noto Sans Devanagari", sans-serif', fontWeight: 800, fontSize: 130,
    color: '#1f2937' },
  { id: 'hi-festival', preview: 'त्यौहार', category: 'classic',
    fontFamily: '"Hind", "Noto Sans Devanagari", sans-serif', fontWeight: 700, fontSize: 120,
    color: '#7c2d12' },

  // ─── HINDI ─ Gradient ───
  { id: 'hi-bharat', preview: 'भारत', category: 'gradient',
    fontFamily: '"Anek Devanagari", "Noto Sans Devanagari", sans-serif', fontWeight: 800, fontSize: 160,
    gradient: ['#f97316', '#ffffff', '#16a34a'], gradientAngle: 180,
    letterSpacing: -2 },
  { id: 'hi-sale', preview: 'सेल', category: 'gradient',
    fontFamily: '"Mukta", "Noto Sans Devanagari", sans-serif', fontWeight: 800, fontSize: 180,
    gradient: ['#fde047', '#ef4444'], gradientAngle: 180 },

  // ─── HINDI ─ TRUE 3D ───
  { id: 'hi-3d-news', preview: 'समाचार', category: '3d',
    fontFamily: '"Mukta", "Noto Sans Devanagari", sans-serif', fontWeight: 800, fontSize: 110,
    color: '#fde047',
    textShadow:
      '1px 1px 0 #b45309, 2px 2px 0 #b45309, 3px 3px 0 #b45309, 4px 4px 0 #92400e, 5px 5px 0 #92400e, ' +
      '6px 6px 0 #78350f, 7px 7px 0 #78350f, 8px 8px 8px rgba(0,0,0,0.5)' },
  { id: 'hi-3d-jeet', preview: 'जीत', category: '3d',
    fontFamily: '"Anek Devanagari", "Noto Sans Devanagari", sans-serif', fontWeight: 800, fontSize: 170,
    color: '#dbeafe',
    textShadow:
      '2px 2px 0 #1e40af, 4px 4px 0 #1e3a8a, 6px 6px 0 #1e3a8a, 8px 8px 0 #172554, 10px 10px 0 #172554, ' +
      '12px 12px 10px rgba(0,0,0,0.5)' },

  // ─── HINDI ─ Neon ───
  { id: 'hi-neon-pyaar', preview: 'प्यार', category: 'neon',
    fontFamily: '"Mukta", "Noto Sans Devanagari", sans-serif', fontWeight: 800, fontSize: 150,
    color: '#fce7f3',
    textShadow: '0 0 6px #f472b6, 0 0 14px #ec4899, 0 0 26px #db2777, 0 0 40px #be185d' },

  // ─── HINDI ─ Bold shadow ───
  { id: 'hi-bold-shadow', preview: 'बड़ी खबर', category: 'shadow',
    fontFamily: '"Mukta", "Noto Sans Devanagari", sans-serif', fontWeight: 800, fontSize: 100,
    color: '#fbbf24',
    textShadow: '6px 6px 0 #b91c1c' },

  // ─── BILINGUAL ───
  { id: 'bilingual-sale', preview: 'SALE / सेल', category: 'gradient',
    fontFamily: '"Mukta", "Noto Sans Devanagari", sans-serif', fontWeight: 800, fontSize: 90,
    gradient: ['#f97316', '#ef4444'], gradientAngle: 180,
    letterSpacing: -1 },
];

const TEXT_GRADIENTS = [
  { name: 'Fire',     colors: ['#fbbf24', '#ef4444'] },
  { name: 'Sunset',   colors: ['#f97316', '#ec4899'] },
  { name: 'Ocean',    colors: ['#06b6d4', '#3b82f6'] },
  { name: 'Mint',     colors: ['#10b981', '#06b6d4'] },
  { name: 'Royal',    colors: ['#6366f1', '#a855f7'] },
  { name: 'Pink',     colors: ['#ec4899', '#f43f5e'] },
  { name: 'Gold',     colors: ['#fde68a', '#f59e0b'] },
  { name: 'Neon',     colors: ['#a3e635', '#06b6d4'] },
  { name: 'Berry',    colors: ['#a855f7', '#ec4899'] },
];

const BUILTIN_SHAPES = [
  { id: 'rect',         label: 'Rectangle',  type: 'rect',     icon: Square },
  { id: 'rect-rounded', label: 'Rounded',    type: 'rect-r',   icon: Square },
  { id: 'circle',       label: 'Circle',     type: 'circle',   icon: Circle },
  { id: 'triangle',     label: 'Triangle',   type: 'triangle', icon: Triangle },
  { id: 'line-h',       label: 'Line',       type: 'line-h',   icon: Minus },
  { id: 'arrow-r',      label: 'Arrow',      type: 'arrow-r',  icon: ChevronRight },
  { id: 'star',         label: 'Star',       type: 'star',     icon: Sparkles },
  { id: 'badge',        label: 'Badge',      type: 'badge',    icon: CheckCircle2 },
];

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
const BUILTIN_STICKERS = [
  { id: 'yt', label: 'YouTube', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="5" y="22" width="90" height="56" rx="14" fill="#ff0000"/><polygon points="42,38 42,62 64,50" fill="#fff"/></svg>') },
  { id: 'ig', label: 'Instagram', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="ig" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#f09433"/><stop offset="50%" stop-color="#e6683c"/><stop offset="100%" stop-color="#bc1888"/></linearGradient></defs><rect width="100" height="100" rx="24" fill="url(#ig)"/><rect x="22" y="22" width="56" height="56" rx="16" fill="none" stroke="#fff" stroke-width="6"/><circle cx="50" cy="50" r="14" fill="none" stroke="#fff" stroke-width="6"/><circle cx="72" cy="28" r="4" fill="#fff"/></svg>') },
  { id: 'fb', label: 'Facebook', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#1877f2"/><path d="M55 95V55h13l2-15H55v-9c0-5 1-8 7-8h7V9c-2-1-7-1-13-1-13 0-22 8-22 22v10H22v15h12v40z" fill="#fff"/></svg>') },
  { id: 'tw', label: 'X / Twitter', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="14" fill="#000"/><path d="M20 18l22 30L18 80h6l21-26 19 26h16L55 48 78 18h-6L52 41 36 18z" fill="#fff"/></svg>') },
  { id: 'wa', label: 'WhatsApp', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#25d366"/><path d="M70 55c-1-1-6-3-7-3s-2 0-2 1l-3 4c-1 1-2 1-3 0-4-2-7-5-9-9-1-1 0-2 1-3l2-3c0-1 0-2-1-3l-3-7c-1-1-2-1-3-1h-2c-2 0-4 2-4 4 0 7 5 13 11 19 4 4 10 7 16 7 3 0 5-2 5-3v-3z" fill="#fff"/></svg>') },
  { id: 'tg', label: 'Telegram', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#0088cc"/><path d="M22 48l50-19c2-1 4 1 3 3l-9 41c0 2-2 3-4 2L48 64l-6 12c0 1-2 1-2 0V64L70 38 40 60 24 53c-3-1-3-4-2-5z" fill="#fff"/></svg>') },
  { id: 'fire', label: 'Fire', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 5C40 25 25 35 25 55c0 16 11 30 25 30s25-14 25-30c0-12-6-22-12-22 2 8-3 14-8 14C45 47 60 25 50 5z" fill="#ff6b35"/><path d="M50 35c-5 10-15 18-15 32 0 10 6 18 15 18s15-8 15-18c0-7-3-12-7-12 1 5-2 9-5 9-5 0 4-15-3-29z" fill="#ffd60a"/></svg>') },
  { id: 'rocket', label: 'Rocket', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 5L65 30v40l-15 15-15-15V30z" fill="#e63946"/><circle cx="50" cy="40" r="8" fill="#1d3557"/><path d="M35 60l-10 20 25-10 25 10-10-20z" fill="#f1faee"/><path d="M50 85l-5 12 5-3 5 3z" fill="#ffd60a"/></svg>') },
  { id: 'check', label: 'Check', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#10b981"/><path d="M28 50l16 16 28-30" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>') },
  { id: 'crown', label: 'Crown', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 70l10-40 15 25 15-35 15 35 15-25 10 40z" fill="#fbbf24" stroke="#92400e" stroke-width="2"/><rect x="10" y="70" width="80" height="15" fill="#f59e0b" stroke="#92400e" stroke-width="2"/><circle cx="20" cy="30" r="4" fill="#ef4444"/><circle cx="50" cy="20" r="4" fill="#ef4444"/><circle cx="80" cy="30" r="4" fill="#ef4444"/></svg>') },
  { id: 'star', label: 'Star', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><polygon points="50,5 61,35 95,35 68,55 78,90 50,70 22,90 32,55 5,35 39,35" fill="#fbbf24" stroke="#f59e0b" stroke-width="2"/></svg>') },
  { id: 'heart', label: 'Heart', src: svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 90 L15 50 C5 35 15 15 35 20 L50 35 L65 20 C85 15 95 35 85 50 Z" fill="#ef4444"/></svg>') },
];

const BUILTIN_BACKGROUNDS = [
  { id: 'bg-dark',    label: 'Midnight',    color: '#0f172a' },
  { id: 'bg-blue',    label: 'Royal Blue',  color: '#1e3a8a' },
  { id: 'bg-purple',  label: 'Deep Purple', color: '#581c87' },
  { id: 'bg-red',     label: 'Crimson',     color: '#991b1b' },
  { id: 'bg-green',   label: 'Forest',      color: '#14532d' },
  { id: 'bg-orange',  label: 'Sunset',      color: '#9a3412' },
  { id: 'bg-pink',    label: 'Rose',        color: '#9f1239' },
  { id: 'bg-teal',    label: 'Teal',        color: '#134e4a' },
  { id: 'bg-grad-1',  label: 'Aurora',      gradient: ['#0f172a', '#581c87', '#1e3a8a'] },
  { id: 'bg-grad-2',  label: 'Fire',        gradient: ['#7f1d1d', '#9a3412', '#fbbf24'] },
  { id: 'bg-grad-3',  label: 'Ocean',       gradient: ['#0c4a6e', '#0891b2', '#06b6d4'] },
  { id: 'bg-grad-4',  label: 'Forest Mist', gradient: ['#064e3b', '#065f46', '#10b981'] },
];

/* Mask shapes — each value is an SVG <path> "d" attribute on a 100×100 viewBox.
   Applied to images via CSS clip-path so the image is cut to the shape outline. */
const BUILTIN_MASKS: { id: string; label: string; path: string }[] = [
  { id: 'square',    label: 'Square',    path: 'M0,0 L100,0 L100,100 L0,100 Z' },
  { id: 'circle',    label: 'Circle',    path: 'M50,0 A50,50 0 1,1 50,100 A50,50 0 1,1 50,0 Z' },
  { id: 'star',      label: 'Star',      path: 'M50,5 L61,38 L95,38 L67,58 L78,92 L50,72 L22,92 L33,58 L5,38 L39,38 Z' },
  { id: 'triangle',  label: 'Triangle',  path: 'M50,5 L95,90 L5,90 Z' },
  { id: 'r-triangle',label: 'R-Triangle',path: 'M5,5 L95,5 L5,95 Z' },
  { id: 'diamond',   label: 'Diamond',   path: 'M50,5 L95,50 L50,95 L5,50 Z' },
  { id: 'pentagon',  label: 'Pentagon',  path: 'M50,5 L95,38 L78,92 L22,92 L5,38 Z' },
  { id: 'hexagon',   label: 'Hexagon',   path: 'M25,8 L75,8 L97,50 L75,92 L25,92 L3,50 Z' },
  { id: 'speech',    label: 'Speech',    path: 'M5,10 H95 V70 H45 L30,95 L30,70 H5 Z' },
  { id: 'plus',      label: 'Plus',      path: 'M35,5 H65 V35 H95 V65 H65 V95 H35 V65 H5 V35 H35 Z' },
  { id: 'arch',      label: 'Arch',      path: 'M10,95 V40 A40,40 0 0,1 90,40 V95 Z' },
  { id: 'cloud',     label: 'Cloud',     path: 'M25,70 A20,20 0 0,1 30,30 A20,20 0 0,1 60,25 A22,22 0 0,1 90,55 A18,18 0 0,1 75,85 H30 A15,15 0 0,1 25,70 Z' },
  { id: 'arrow-r',   label: 'Arrow R',   path: 'M5,35 H60 V15 L95,50 L60,85 V65 H5 Z' },
  { id: 'arrow-l',   label: 'Arrow L',   path: 'M95,35 H40 V15 L5,50 L40,85 V65 H95 Z' },
  { id: 'arrow-d',   label: 'Arrow D',   path: 'M35,5 H65 V60 H85 L50,95 L15,60 H35 Z' },
  { id: 'arrow-u',   label: 'Arrow U',   path: 'M35,95 H65 V40 H85 L50,5 L15,40 H35 Z' },
  { id: 'flower',    label: 'Flower',    path: 'M50,5 L60,30 L88,18 L72,42 L95,58 L68,62 L75,90 L50,75 L25,90 L32,62 L5,58 L28,42 L12,18 L40,30 Z' },
  { id: 'burst',     label: 'Burst',     path: 'M50,5 L58,22 L77,15 L72,33 L92,32 L80,48 L95,58 L77,65 L83,83 L65,78 L60,95 L50,82 L40,95 L35,78 L17,83 L23,65 L5,58 L20,48 L8,32 L28,33 L23,15 L42,22 Z' },
  { id: 'shield',    label: 'Shield',    path: 'M50,5 L90,15 L85,55 Q75,85 50,95 Q25,85 15,55 L10,15 Z' },
  { id: 'half-d',    label: 'Half Disc', path: 'M50,5 A45,45 0 0,1 50,95 L50,5 Z' },
];

interface CanvasElement {
  id: string;
  type: 'text' | 'image' | 'shape';
  x: number; y: number; width: number; height: number;
  rotation?: number;
  opacity?: number;
  locked?: boolean;
  visible?: boolean;
  zIndex?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  gradient?: string[];
  gradientAngle?: number;
  fontWeight?: number;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  lineHeight?: number;
  textAlign?: 'left' | 'center' | 'right';
  letterSpacing?: number;
  textTransform?: 'uppercase' | 'lowercase' | 'capitalize' | 'none';
  textShadow?: string;
  fill?: string;
  shape?: string;
  src?: string;
  cropX?: number; cropY?: number; cropW?: number; cropH?: number;

  // Image effects
  effect?: 'none' | 'grayscale' | 'sepia' | 'cold' | 'natural' | 'warm';
  blur?: number;          // 0-20
  brightness?: number;    // -100..100
  temperature?: number;   // -100..100 (cool to warm)
  contrast?: number;      // -100..100
  shadows?: number;       // -100..100
  whitePoint?: number;    // -100..100
  blackPoint?: number;    // -100..100
  vibrance?: number;      // -100..100
  saturation?: number;    // -100..100
  smoothness?: number;    // 0..100 — face/skin softening via subtle blur
  sharpness?: number;     // -50..50 — micro-contrast boost (sharper details)
  skinTone?: number;      // -50..50 — warm/cool shift for skin areas
  borderWidth?: number;   // px
  borderColor?: string;
  cornerRadius?: number;  // 0..100 (% of min dim)
  dropShadow?: boolean;
  mask?: string;          // mask shape id from BUILTIN_MASKS
}

interface Template {
  id: string; title: string;
  thumbnail?: string; url?: string; category?: string;
  isPro?: boolean; published?: boolean;
  elements?: CanvasElement[]; width?: number; height?: number; bgColor?: string;
}

/* Strip undefined recursively — Firestore rejects undefined */
function cleanForFirestore(obj: any): any {
  if (Array.isArray(obj)) return obj.map(cleanForFirestore);
  if (obj !== null && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj).filter(([, v]) => v !== undefined).map(([k, v]) => [k, cleanForFirestore(v)])
    );
  }
  return obj;
}

/* Detect if a source is an SVG (raw data URL or .svg URL).
   SVGs have no fixed pixel size — to keep them sharp at high resolutions, we
   need to rasterize them at target output dimensions, not their viewBox size. */
function isSvgSource(src: string): boolean {
  if (!src) return false;
  if (src.startsWith('data:image/svg')) return true;
  if (src.toLowerCase().endsWith('.svg')) return true;
  return false;
}

/* Rasterize an SVG to a high-resolution offscreen canvas. Returns a canvas
   that can be drawn into the main canvas at the target pixel size with no
   blurring, since the SVG was already rendered at exactly that resolution. */
async function rasterizeSvg(src: string, targetW: number, targetH: number): Promise<HTMLCanvasElement> {
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('SVG load failed'));
    i.src = src;
  });
  // Render at 2x target size for retina sharpness, then it'll be drawn at 1x in the main canvas
  const SVG_SCALE = 2;
  const c = document.createElement('canvas');
  c.width  = Math.max(64, Math.round(targetW * SVG_SCALE));
  c.height = Math.max(64, Math.round(targetH * SVG_SCALE));
  const cctx = c.getContext('2d');
  if (!cctx) throw new Error('No SVG canvas context');
  cctx.imageSmoothingEnabled = true;
  (cctx as any).imageSmoothingQuality = 'high';
  cctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise(async (resolve, reject) => {
    if (!src) return reject(new Error('No src'));
    if (src.startsWith('data:')) {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Data URL load failed'));
      img.src = src;
      return;
    }
    const isCross = src.startsWith('http://') || src.startsWith('https://');
    const tryUrls = isCross ? [`/api/proxy-image?url=${encodeURIComponent(src)}`, src] : [src];
    for (const url of tryUrls) {
      try {
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const i = new Image();
          if (url === src) i.crossOrigin = 'anonymous';
          i.onload = () => res(i);
          i.onerror = () => rej(new Error('load failed'));
          i.src = url;
        });
        return resolve(img);
      } catch {}
    }
    reject(new Error('All image load strategies failed'));
  });
}

function drawShape(ctx: CanvasRenderingContext2D, shape: string, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  switch (shape) {
    case 'rect': ctx.fillRect(x, y, w, h); break;
    case 'rect-r': {
      ctx.beginPath();
      const r = Math.min(w, h) * 0.15;
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'circle':
      ctx.beginPath(); ctx.ellipse(x + w/2, y + h/2, w/2, h/2, 0, 0, Math.PI * 2); ctx.fill(); break;
    case 'triangle':
      ctx.beginPath(); ctx.moveTo(x + w/2, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill(); break;
    case 'line-h':
      ctx.fillRect(x, y + h/2 - h*0.1, w, h*0.2); break;
    case 'arrow-r':
      ctx.beginPath();
      ctx.moveTo(x, y + h*0.3); ctx.lineTo(x + w*0.65, y + h*0.3); ctx.lineTo(x + w*0.65, y);
      ctx.lineTo(x + w, y + h/2); ctx.lineTo(x + w*0.65, y + h); ctx.lineTo(x + w*0.65, y + h*0.7); ctx.lineTo(x, y + h*0.7);
      ctx.closePath(); ctx.fill(); break;
    case 'star': {
      ctx.beginPath();
      const cx = x + w/2, cy = y + h/2;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.5;
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 5) * i - Math.PI/2;
        const radius = i % 2 === 0 ? outerR : innerR;
        const px = cx + Math.cos(angle) * radius, py = cy + Math.sin(angle) * radius;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); break;
    }
    case 'badge':
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - w*0.1, y + h/2);
      ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x + w*0.1, y + h/2);
      ctx.closePath(); ctx.fill(); break;
    default: ctx.fillRect(x, y, w, h);
  }
}

/* Wrap text within maxWidth, returns array of lines */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const rawLine of text.split('\n')) {
    const words = rawLine.split(' ');
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line); line = w;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

/* The CSS line-height used in the editor display layer */
const TEXT_LINE_HEIGHT = 1.1;

/* Apply CSS-equivalent filter to an HTMLImageElement using an offscreen canvas
   so the final exported PNG reflects effects (grayscale/sepia/blur/etc). */
function applyImageFilter(img: HTMLImageElement, el: CanvasElement): HTMLCanvasElement | HTMLImageElement {
  const filterParts: string[] = [];
  if (el.effect === 'grayscale') filterParts.push('grayscale(100%)');
  else if (el.effect === 'sepia') filterParts.push('sepia(80%)');
  else if (el.effect === 'cold')  filterParts.push('hue-rotate(180deg) saturate(110%)');
  else if (el.effect === 'natural') filterParts.push('contrast(105%) saturate(105%)');
  else if (el.effect === 'warm')  filterParts.push('sepia(30%) saturate(140%)');
  if (el.blur)        filterParts.push(`blur(${el.blur}px)`);
  if (el.brightness)  filterParts.push(`brightness(${100 + el.brightness}%)`);
  if (el.contrast)    filterParts.push(`contrast(${100 + el.contrast}%)`);
  if (el.saturation)  filterParts.push(`saturate(${100 + el.saturation}%)`);
  if (el.temperature) filterParts.push(`hue-rotate(${el.temperature * 0.3}deg) sepia(${Math.max(0, el.temperature) * 0.3}%)`);
  // Face/skin editing
  if (el.smoothness)  filterParts.push(`blur(${el.smoothness * 0.04}px) brightness(${100 + el.smoothness * 0.15}%)`);
  if (el.sharpness && el.sharpness > 0)  filterParts.push(`contrast(${100 + el.sharpness * 1.2}%) saturate(${100 + el.sharpness * 0.3}%)`);
  if (el.sharpness && el.sharpness < 0)  filterParts.push(`blur(${Math.abs(el.sharpness) * 0.03}px)`);
  if (el.skinTone)    filterParts.push(`sepia(${Math.max(0, el.skinTone) * 0.5}%) hue-rotate(${el.skinTone * 0.2}deg)`);

  if (filterParts.length === 0) return img;

  // Render the image to an offscreen canvas with ctx.filter applied
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cctx = c.getContext('2d');
  if (!cctx) return img;
  cctx.filter = filterParts.join(' ');
  cctx.drawImage(img, 0, 0);
  return c;
}

/* Render to canvas matching the DOM editor output exactly. */
async function renderCanvasToDataUrl(
  elements: CanvasElement[],
  bgColor: string,
  designW: number = 1280,
  designH: number = 720,
  format: 'png' | 'jpeg' = 'png',
  pixelRatio: number = 1,
): Promise<string> {
  // Load every web font used by the text before drawing, or canvas falls back to
  // a system font with different metrics and the text re-wraps / shifts.
  await ensureFontsLoaded(elements);

  /* HIGH-QUALITY RENDERING STRATEGY:
     We render at the EXACT output dimensions (1:1, no supersampling). Modern
     canvas with imageSmoothingQuality='high' produces sharper results when the
     internal resolution matches the export size — over-supersampling actually
     softens text and shapes due to the downsample step at export.
     For exceptionally large outputs (e.g. user-requested >4000px), the canvas
     dimensions themselves provide the high resolution. */
  const canvas = document.createElement('canvas');
  // Render at design size × pixelRatio so high-quality (2x/3x) exports are sharp
  // AND every element (which lives in design-space coords) lands correctly. We
  // draw in design space and let ctx.scale() upscale.
  canvas.width  = Math.round(designW * pixelRatio);
  canvas.height = Math.round(designH * pixelRatio);
  const ctx = canvas.getContext('2d', { alpha: format === 'png' });
  if (!ctx) throw new Error('No 2D context');
  ctx.scale(pixelRatio, pixelRatio);

  // Best-quality settings
  (ctx as any).imageSmoothingEnabled = true;
  (ctx as any).imageSmoothingQuality = 'high';
  (ctx as any).textRendering = 'optimizeLegibility';

  // Background (solid or linear-gradient)
  if (bgColor.startsWith('linear-gradient')) {
    const grad = ctx.createLinearGradient(0, 0, designW, designH);
    const stops = bgColor.match(/#[0-9a-f]{3,8}/gi) || ['#0f172a'];
    stops.forEach((c, i) => grad.addColorStop(i / Math.max(1, stops.length - 1), c));
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = bgColor;
  }
  ctx.fillRect(0, 0, designW, designH);


  // Render in array order — last in array = on top (matches React DOM stacking)
  for (const el of elements) {
    if (el.visible === false) continue;
    ctx.save();
    ctx.globalAlpha = el.opacity ?? 1;
    if (el.rotation) {
      const cx = el.x + el.width / 2, cy = el.y + el.height / 2;
      ctx.translate(cx, cy);
      ctx.rotate((el.rotation * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }

    try {
      if (el.type === 'image' && el.src) {
        try {
          // SVG icons: rasterize at target display size for crisp output
          // (otherwise the SVG's 100x100 viewBox would upscale and blur)
          let img: HTMLImageElement | HTMLCanvasElement;
          if (isSvgSource(el.src)) {
            img = await rasterizeSvg(el.src, el.width, el.height);
          } else {
            img = await loadImage(el.src);
          }
          // Apply mask via clip()
          const maskApplied = el.mask ? applyMaskClip(ctx, el) : false;

          // Apply CSS filters to a pre-filtered offscreen canvas (only for raster images)
          const source = img instanceof HTMLImageElement ? applyImageFilter(img, el) : img;
          const srcW = (source as any).naturalWidth ?? (source as any).width;
          const srcH = (source as any).naturalHeight ?? (source as any).height;

          // Drop shadow
          if (el.dropShadow) {
            ctx.shadowColor = 'rgba(0,0,0,0.3)';
            ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
          }

          // Corner-radius via rounded rect clip (only when no mask)
          if (!el.mask && el.cornerRadius) {
            const rPct = Math.min(100, Math.max(0, el.cornerRadius)) / 100;
            const r = Math.min(el.width, el.height) * 0.5 * rPct;
            ctx.beginPath();
            roundedRectPath(ctx, el.x, el.y, el.width, el.height, r);
            ctx.clip();
          }

          // Crop — only applies to raster images, not SVGs (icons don't crop)
          if (img instanceof HTMLImageElement) {
            const cx = (el.cropX ?? 0) * srcW;
            const cy = (el.cropY ?? 0) * srcH;
            const cw = (el.cropW ?? 1) * srcW;
            const ch = (el.cropH ?? 1) * srcH;
            ctx.drawImage(source as any, cx, cy, cw, ch, el.x, el.y, el.width, el.height);
          } else {
            // SVG canvas: draw full source canvas to destination box
            ctx.drawImage(source as any, 0, 0, srcW, srcH, el.x, el.y, el.width, el.height);
          }

          // Reset shadow before drawing border so border is sharp
          ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

          // Border (drawn ON TOP of the image, inside the clipped region)
          if (el.borderWidth) {
            ctx.strokeStyle = el.borderColor || '#ffffff';
            ctx.lineWidth = el.borderWidth;
            if (!el.mask && el.cornerRadius) {
              const rPct = Math.min(100, Math.max(0, el.cornerRadius)) / 100;
              const r = Math.min(el.width, el.height) * 0.5 * rPct;
              ctx.beginPath();
              roundedRectPath(ctx, el.x, el.y, el.width, el.height, r);
              ctx.stroke();
            } else {
              ctx.strokeRect(el.x, el.y, el.width, el.height);
            }
          }
        } catch (err) {
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(el.x, el.y, el.width, el.height);
        }
      } else if (el.type === 'shape') {
        drawShape(ctx, el.shape || 'rect', el.x, el.y, el.width, el.height, el.fill || '#ffffff');
      } else if (el.type === 'text' && el.text) {
        renderText(ctx, el);
      }
    } catch (e) { console.warn('[render]', e); }
    ctx.restore();
  }

  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  // PNG ignores the quality arg; JPEG uses a high fixed quality for crisp output.
  return canvas.toDataURL(mime, format === 'jpeg' ? 0.95 : undefined);
}
/* Module-level cache of the inlined @font-face CSS. Fonts don't change during a
   session, so we compute the embed CSS once (it fetches + base64-encodes every
   web font in use) and reuse it for every later export. */
let cachedFontEmbedCSS: string | null = null;
async function getFontEmbedCSSCached(node: HTMLElement): Promise<string> {
  if (cachedFontEmbedCSS !== null) return cachedFontEmbedCSS;
  try {
    cachedFontEmbedCSS = await (htmlToImage as any).getFontEmbedCSS(node);
  } catch (e) {
    console.warn('[export] getFontEmbedCSS failed; letting html-to-image embed', e);
    cachedFontEmbedCSS = '';
  }
  return cachedFontEmbedCSS ?? '';
}

/* Explicitly load every font (family + weight + style + the exact glyphs, which
   matters for Devanagari) used by the text elements. document.fonts.load only
   resolves once the font can actually paint — guaranteeing the snapshot uses the
   real font, not a system fallback. */
async function ensureFontsLoaded(elements: CanvasElement[]): Promise<void> {
  if (typeof document === 'undefined' || !(document as any).fonts) return;
  try {
    const jobs: Promise<any>[] = [];
    for (const el of elements) {
      if (el.type !== 'text' || !el.text) continue;
      const size = el.fontSize || 48;
      const weight = el.fontWeight ?? 700;
      const family = el.fontFamily || 'sans-serif';
      const style = el.italic ? 'italic ' : '';
      const spec = `${style}${weight} ${size}px ${family}`;
      try { jobs.push((document as any).fonts.load(spec, el.text).catch(() => {})); } catch {}
    }
    await Promise.all(jobs);
    await (document as any).fonts.ready;
  } catch {}
}

/* ─── renderDomToImage — pixel-perfect export via html-to-image ───
   Strategy:
   1. Mount a hidden offscreen clone of the canvas DOM at zoom=1 (true pixel size).
      This is the SAME React component tree the user sees in the editor, so all
      effects (CSS gradients, filters, masks, fonts, transforms) render identically.
   2. Wait for fonts and images to finish loading.
   3. Snapshot with html-to-image, multiplied by `pixelRatio` for sharpness.
   4. Unmount and cleanup.
   The result is a 1:1 visual match between what the user sees and what they download. */
async function renderDomToImage(
  elements: CanvasElement[],
  bgColor: string,
  width: number,
  height: number,
  format: 'png' | 'jpeg' = 'png',
  pixelRatio: number = 1,
  opts: { fastFonts?: boolean } = {},
): Promise<string> {
  // 0. Pre-convert all image sources to data URLs (via proxy if needed) so
  //    html-to-image doesn't have to fetch them — sidesteps all CORS issues.
  //    If proxy fails too, replace with a transparent 1x1 pixel so the renderer
  //    doesn't crash on a tainted cross-origin image.
  const TRANSPARENT_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const preElements = await Promise.all(elements.map(async (el) => {
    if (el.type !== 'image' || !el.src) return el;
    if (el.src.startsWith('data:')) return el;
    try {
      const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(el.src)}`;
      const res = await fetch(proxyUrl);
      if (!res.ok) throw new Error(`Proxy fetch failed: ${res.status}`);
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.onerror = () => reject(new Error('FileReader failed'));
        r.readAsDataURL(blob);
      });
      return { ...el, src: dataUrl };
    } catch (e) {
      console.warn(`[renderDomToImage] Could not inline image ${el.src} — using placeholder`, e);
      // Critical: don't leave the original URL — it will taint the canvas
      // and break BOTH renderers. Use a transparent pixel so the element
      // still occupies its space but can't break the snapshot.
      return { ...el, src: TRANSPARENT_PIXEL };
    }
  }));

  // 1. Make a hidden mount node sized to the true canvas dimensions
  const host = document.createElement('div');
  host.style.cssText = `
    position: fixed;
    top: -99999px;
    left: -99999px;
    width: ${width}px;
    height: ${height}px;
    pointer-events: none;
    z-index: -1;
  `;
  document.body.appendChild(host);

  let root: Root | null = null;
  try {
    // 2. Render the canvas tree into it at zoom=1
    root = createRoot(host);
    await new Promise<void>((resolve) => {
      root!.render(
        <div style={{
          width: `${width}px`,
          height: `${height}px`,
          position: 'relative',
          background: bgColor,
          overflow: 'hidden',
        }}>
          {preElements.map(el => (
            <CanvasElementView
              key={el.id}
              el={el}
              zoom={1}
              canvasW={width}
              canvasH={height}
              selected={false}
              cropMode={false}
              onSelect={() => {}}
              onChange={() => {}}
              onChangeCommit={() => {}}
            />
          ))}
        </div>,
      );
      // Wait for React commit + browser paint
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

   // 3. Explicitly load every font used by the text BEFORE snapshotting.
    //    Relying on document.fonts.ready alone sometimes captured before a font
    //    swapped in, so downloaded text fell back to a wider system font and
    //    re-wrapped onto an extra line.
    await ensureFontsLoaded(elements);
    // Wait for any <img> inside the host to actually load
    const imgs = Array.from(host.querySelectorAll('img'));
    await Promise.all(imgs.map(img =>
      img.complete ? Promise.resolve() : new Promise<void>((res) => {
        img.onload = () => res();
        img.onerror = () => res(); // continue even if one image fails
      }),
    ));
    // Extra paint cycle to be safe
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    // 4. Snapshot via html-to-image — pixelRatio multiplies output resolution
    // for retina/4K-quality exports without changing the layout.
    const captureNode = host.firstElementChild as HTMLElement;

    /* FONT EMBEDDING — the key to pixel-perfect text.
       html-to-image rasterizes via an <svg><foreignObject> that has NO access to
       the page's loaded web fonts, so unless the @font-face rules + font bytes
       are inlined, every custom font (Bebas Neue, Anton, Mukta…) falls back to a
       wider system font — which re-wraps one-line headlines onto two lines and
       shifts everything. Fixing the embed fixes the whole "download ≠ preview"
       bug. We compute the embed CSS once and cache it; tiny autosave thumbnails
       pass fastFonts:true to skip it for speed. */
    let fontEmbedCSS: string | undefined;
    if (!opts.fastFonts) {
      fontEmbedCSS = await getFontEmbedCSSCached(captureNode);
    }

    const options: any = {
      pixelRatio,
      width,
      height,
      backgroundColor: format === 'jpeg' ? '#ffffff' : undefined,
      cacheBust: false,            // images are already data URLs
      filter: (_node: HTMLElement) => true,
    };
    if (opts.fastFonts) {
      options.skipFonts = true;            // thumbnails: fast, accuracy not critical
    } else if (fontEmbedCSS) {
      options.fontEmbedCSS = fontEmbedCSS; // reuse cached embed — fast + accurate
    }
    // else: let html-to-image embed fonts itself (slower, but accurate)

    const dataUrl = format === 'jpeg'
      ? await htmlToImage.toJpeg(captureNode, { ...options, quality: 0.95 })
      : await htmlToImage.toPng(captureNode, options);
    if (!dataUrl || dataUrl === 'data:,') {
      throw new Error('html-to-image returned empty data URL');
    }
    return dataUrl;
  } finally {
    // 5. Cleanup
    try { root?.unmount(); } catch {}
    try { document.body.removeChild(host); } catch {}
  }
}

/* Build a rounded-rect Path2D on the current context. */
function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/* Clip the canvas to the mask shape so drawImage stays inside. Returns true if applied. */
function applyMaskClip(ctx: CanvasRenderingContext2D, el: CanvasElement): boolean {
  if (!el.mask) return false;
  const m = BUILTIN_MASKS.find(x => x.id === el.mask);
  if (!m) return false;
  // Scale the path from 100×100 viewBox to element pixel space, then offset by el.x/el.y
  const scaledD = pathScaledToBox(m.path, el.width, el.height);
  try {
    const path = new Path2D(scaledD);
    ctx.save();
    ctx.translate(el.x, el.y);
    ctx.clip(path);
    ctx.translate(-el.x, -el.y);
    return true;
  } catch {
    return false;
  }
}

/* Apply CSS text-transform to a string before measuring/drawing — an uppercased
   headline is wider, so skipping this would wrap differently than the DOM. */
function applyTextTransform(text: string, transform?: string): string {
  switch (transform) {
    case 'uppercase':  return text.toUpperCase();
    case 'lowercase':  return text.toLowerCase();
    case 'capitalize': return text.replace(/\b\w/g, c => c.toUpperCase());
    default:           return text;
  }
}

type ShadowLayer = { ox: number; oy: number; blur: number; color: string };
/* Parse a CSS text-shadow string into layers (handles commas inside rgb()/rgba()). */
function parseTextShadow(s?: string): ShadowLayer[] {
  if (!s) return [];
  const parts: string[] = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; }
    else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  const layers: ShadowLayer[] = [];
  for (const raw of parts) {
    const str = raw.trim();
    if (!str) continue;
    const nums = (str.match(/-?\d*\.?\d+px/g) || []).map(n => parseFloat(n));
    if (nums.length < 2) continue;
    const cm = str.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)/);
    layers.push({ ox: nums[0], oy: nums[1], blur: nums[2] ?? 0, color: cm ? cm[0] : '#000000' });
  }
  return layers;
}

/* Text rendering — gradient/solid fill, underline, strikethrough, letter
   spacing, text-transform, multi-layer text-shadow (3D/neon), multi-line wrap.
   Mirrors the DOM <p> rendering. */
function renderText(ctx: CanvasRenderingContext2D, el: CanvasElement) {
  if (!el.text) return;
  const size = el.fontSize || 48;
  const family = el.fontFamily || 'Plus Jakarta Sans, sans-serif';
  const weight = el.fontWeight ?? 700;
  const italic = el.italic ? 'italic ' : '';
  const align = el.textAlign || 'left';
  ctx.font = `${italic}${weight} ${size}px ${family}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = align as CanvasTextAlign;
  // Match DOM letter-spacing so wrapping + width agree (modern Chromium/Safari).
  try { (ctx as any).letterSpacing = el.letterSpacing != null ? `${el.letterSpacing}px` : '0px'; } catch {}

  const text = applyTextTransform(el.text, el.textTransform);

  let fill: string | CanvasGradient;
  if (el.gradient && el.gradient.length >= 2) {
    const angle = ((el.gradientAngle ?? 135) - 90) * Math.PI / 180;
    const cx = el.x + el.width / 2, cy = el.y + el.height / 2;
    const diag = Math.sqrt(el.width * el.width + el.height * el.height) / 2;
    const x1 = cx - Math.cos(angle) * diag, y1 = cy - Math.sin(angle) * diag;
    const x2 = cx + Math.cos(angle) * diag, y2 = cy + Math.sin(angle) * diag;
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    el.gradient.forEach((c, i) => grad.addColorStop(i / (el.gradient!.length - 1), c));
    fill = grad;
  } else {
    fill = el.color || '#ffffff';
  }

  const lineHeightFactor = el.lineHeight ?? TEXT_LINE_HEIGHT;
  const lh = size * lineHeightFactor;
  const lines = wrapText(ctx, text, el.width);

  const metrics = ctx.measureText('M');
  const ascent = (metrics as any).fontBoundingBoxAscent || (metrics as any).actualBoundingBoxAscent || size * 0.82;
  const halfLeading = ((lineHeightFactor - 1) * size) / 2;
  const firstBaseline = el.y + halfLeading + ascent;

  let curX = el.x;
  if (align === 'center') curX = el.x + el.width / 2;
  if (align === 'right')  curX = el.x + el.width;

  const shadows = parseTextShadow(el.textShadow);
  let curY = firstBaseline;
  for (const line of lines) {
    // Shadow layers (CSS paints them behind, last-listed lowest → draw reversed).
    for (let i = shadows.length - 1; i >= 0; i--) {
      const sh = shadows[i];
      ctx.save();
      ctx.fillStyle = sh.color;
      if (sh.blur > 0) {
        // Blurred glow (neon): draw glyph far offscreen, let its shadow land on-canvas.
        ctx.shadowColor = sh.color;
        ctx.shadowBlur = sh.blur;
        ctx.shadowOffsetX = sh.ox + 100000;
        ctx.shadowOffsetY = sh.oy;
        ctx.fillText(line, curX - 100000, curY);
      } else {
        // Solid offset (3D depth).
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
        ctx.fillText(line, curX + sh.ox, curY + sh.oy);
      }
      ctx.restore();
    }

    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = fill;
    ctx.fillText(line, curX, curY);

    const m = ctx.measureText(line);
    let lineX = curX;
    if (align === 'center') lineX = curX - m.width / 2;
    if (align === 'right')  lineX = curX - m.width;
    if (el.underline)     ctx.fillRect(lineX, curY + size * 0.08, m.width, Math.max(2, size * 0.05));
    if (el.strikethrough) ctx.fillRect(lineX, curY - size * 0.3, m.width, Math.max(2, size * 0.05));
    curY += lh;
  }
}

function EditorPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, updateCoins } = useAuthStore();

  const isAdminMode = searchParams.get('admin') === 'true';
  const templateId = searchParams.get('template');
  const designId = searchParams.get('design');
  const isAdmin = user?.role === 'admin';

  /* Custom canvas dimensions from "Create design" → CustomSizeModal.
     The URL looks like /editor?w=1080&h=1080 (px). When present, the canvas
     uses these dimensions and starts with a white background instead of the
     default dark indigo. */
  const wParam = searchParams.get('w');
  const hParam = searchParams.get('h');
  const hasCustomSize = !!(wParam && hParam);
  const CANVAS_W = wParam ? Math.max(64, Math.min(8000, +wParam)) : 1280;
  const CANVAS_H = hParam ? Math.max(64, Math.min(8000, +hParam)) : 720;

  const [theme, setTheme] = useState<Theme>('light');
  const [activeTool, setActiveTool] = useState<Tool>('templates');
  const [middlePanelOpen, setMiddlePanelOpen] = useState(true);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [elements, setElements] = useState<CanvasElement[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.45);
  const [history, setHistory] = useState<CanvasElement[][]>([[]]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [docTitle, setDocTitle] = useState('Untitled Design');
  const [docCategory, setDocCategory] = useState('');
  const [docIsPro, setDocIsPro] = useState(false);
  const [bgColor, setBgColor] = useState(hasCustomSize ? '#ffffff' : '#0f172a');
  const [showPublish, setShowPublish] = useState(false);
  const [showDownload, setShowDownload] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activePopup, setActivePopup] = useState<'color' | 'opacity' | 'layers' | 'fontsize' | 'rotation' | 'fontstyle' | 'effects' | 'imagemore' | 'textmore' | 'masks' | null>(null);
  const [cropMode, setCropMode] = useState(false);
  const [elementCategory, setElementCategory] = useState<ElementCategory>('shapes');
  const [assets, setAssets] = useState<Record<string, any[]>>({
    elements: [], backgrounds: [], icons: [], shapes: [], fonts3d: [], textstyles: [],
  });
  const [loadingAssets, setLoadingAssets] = useState<Record<string, boolean>>({});

 const canvasRef = useRef<HTMLDivElement>(null);
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const canvasScrollRef = useRef<HTMLDivElement>(null);

  /* Auto-fit zoom: compute the zoom that makes the canvas fit comfortably in
     the available area. Recomputes ONLY on first mount and container resize.
     Critical: we don't auto-fit after the user has manually zoomed via the
     toolbar buttons, scroll wheel, or pinch — that would override their choice
     and create a janky resize loop where each zoom change triggers a
     ResizeObserver callback which then forces a different zoom. */
  const [hasUserZoomed, setHasUserZoomed] = useState(false);
  const lastContainerSize = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const recompute = () => {
      // Skip auto-fit if the user has explicitly chosen a zoom level
      if (hasUserZoomed) return;
      const area = canvasAreaRef.current; if (!area) return;
      const PAD_X = 96;
      const PAD_Y = 136;
      const availW = area.clientWidth  - PAD_X;
      const availH = area.clientHeight - PAD_Y;
      if (availW <= 0 || availH <= 0) return;
      const fit = Math.min(availW / CANVAS_W, availH / CANVAS_H);
      setZoom(Math.max(0.05, Math.min(2, fit)));
    };

    recompute();
    requestAnimationFrame(() => requestAnimationFrame(recompute));

    // ResizeObserver: only fires when the CONTAINER actually changes size
    // (window resize, panel toggle), not when the canvas wrapper inside it
    // changes due to a zoom change. This breaks the previous infinite loop:
    //   zoom change → canvas grows → ResizeObserver → recompute → new zoom...
    let frame: number | null = null;
    const ro = new ResizeObserver((entries) => {
      // Skip if no actual container-size change (filters out wrapper-size events)
      const e = entries[0]; if (!e) return;
      const w = e.contentRect.width, h = e.contentRect.height;
      const last = lastContainerSize.current;
      if (Math.abs(w - last.w) < 2 && Math.abs(h - last.h) < 2) return;
      lastContainerSize.current = { w, h };
      // Debounce: cancel any pending recompute and schedule a new one
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { frame = null; recompute(); });
    });
    if (canvasAreaRef.current) ro.observe(canvasAreaRef.current);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      ro.disconnect();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [middlePanelOpen, CANVAS_W, CANVAS_H]);

  const TOOL_TO_COLLECTION: Record<string, string> = {
    elements: 'pngElements',    // sidebar "elements" → admin's PNG Elements
    backgrounds: 'backgrounds',
    icons: 'icons',
    shapes: 'shapes',
    fonts3d: 'fonts',
    textstyles: 'textStyles',
  };

  const loadAssets = async (tool: string) => {
    const coll = TOOL_TO_COLLECTION[tool];
    if (!coll || assets[tool]?.length > 0) return;
    setLoadingAssets(prev => ({ ...prev, [tool]: true }));
    try {
      const snap = await getDocs(query(collection(db, coll), orderBy('createdAt', 'desc'), limit(60)));
      setAssets(prev => ({ ...prev, [tool]: snap.docs.map(d => ({ id: d.id, ...d.data() })) }));
    } catch (e) {
      setAssets(prev => ({ ...prev, [tool]: [] }));
    } finally {
      setLoadingAssets(prev => ({ ...prev, [tool]: false }));
    }
  };

  useEffect(() => { if (TOOL_TO_COLLECTION[activeTool]) loadAssets(activeTool); }, [activeTool]);

  /* Elements tab is now a single unified scroll with both backgrounds AND
     custom images visible at the same time, so load both as soon as the tab
     opens (rather than gating on the old subtab `elementCategory`). */
  useEffect(() => {
    if (activeTool === 'elements') {
      loadAssets('backgrounds');
      loadAssets('elements');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool]);

  useEffect(() => {
    if (!activePopup) return;
    const h = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-popup]') || target.closest('[data-popup-trigger]')) return;
      setActivePopup(null);
    };
    const id = setTimeout(() => document.addEventListener('mousedown', h), 0);
    return () => { clearTimeout(id); document.removeEventListener('mousedown', h); };
  }, [activePopup]);

/* Ctrl/Cmd + wheel — and trackpad pinch, which the browser delivers as a
     ctrlKey wheel — zooms toward the cursor so you can dive into a specific
     spot. Plain scroll still pans the canvas normally. */
  useEffect(() => {
    const scroller = canvasScrollRef.current;
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setHasUserZoomed(true);
      const rect = canvasRef.current?.getBoundingClientRect();
      const offsetX = rect ? e.clientX - rect.left : 0;
      const offsetY = rect ? e.clientY - rect.top  : 0;
      setZoom(prev => {
        const factor = Math.exp(-e.deltaY * 0.0015);
        const next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, prev * factor));
        if (next !== prev && rect) {
          const ratio = next / prev;
          // Keep the point under the cursor stationary after the scale change.
          requestAnimationFrame(() => {
            scroller.scrollLeft += offsetX * (ratio - 1);
            scroller.scrollTop  += offsetY * (ratio - 1);
          });
        }
        return next;
      });
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.matches('input, textarea, [contenteditable="true"]')) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) { e.preventDefault(); deleteElement(selectedId); }
      else if (e.key === 'Escape') { setSelectedId(null); setCropMode(false); }
      else if (ctrl && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (ctrl && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      else if (ctrl && e.key === 'd' && selectedId) { e.preventDefault(); duplicateElement(selectedId); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [selectedId, historyIdx, history]);

  useEffect(() => {
    (async () => {
      setLoadingTemplates(true);
      try {
        const q = isAdmin
          ? query(collection(db, 'templates'), orderBy('createdAt', 'desc'), limit(50))
          : query(collection(db, 'templates'), where('published', '==', true), orderBy('createdAt', 'desc'), limit(50));
        const snap = await getDocs(q);
        setTemplates(snap.docs.map(d => ({ id: d.id, ...d.data() } as Template)));
      } catch { setTemplates([]); }
      finally { setLoadingTemplates(false); }
    })();
  }, [isAdmin]);

  useEffect(() => {
    if (!templateId) return;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'templates', templateId));
        if (snap.exists()) {
          const data = snap.data() as Template;
          setDocTitle(data.title || 'Untitled');
          setDocCategory(data.category || '');
          setDocIsPro(data.isPro || false);
          if (data.bgColor) setBgColor(data.bgColor);
          if (data.elements) { setElements(data.elements); setHistory([data.elements]); setHistoryIdx(0); }
        }
      } catch { toast.error('Could not load template'); }
    })();
  }, [templateId]);

  /* Load an existing user design when ?design=<id> is in the URL.
     This is the entry point from /dashboard/projects when a user reopens a
     previously-saved project. Loads elements, bgColor, title, and dimensions. */
  const [currentDesignId, setCurrentDesignId] = useState<string | null>(designId);
  useEffect(() => {
    if (!designId || !user?.uid) return;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'designs', designId));
        if (!snap.exists()) { toast.error('Project not found'); return; }
        const data = snap.data() as any;
        // Security check: only the owner can load their own designs
        if (data.userId !== user.uid) { toast.error('You don\'t have access to this project'); return; }
        setDocTitle(data.title || 'Untitled Design');
        if (data.bgColor) setBgColor(data.bgColor);
        if (data.elements) { setElements(data.elements); setHistory([data.elements]); setHistoryIdx(0); }
        setCurrentDesignId(designId);
        // Hide the toast — load is silent so users don't get a banner every reopen
      } catch (e: any) {
        console.error('[designs] load failed:', e);
        toast.error('Could not load project');
      }
    })();
  }, [designId, user?.uid]);

  /* AUTOSAVE — writes the current state to Firestore 3s after the last change.
     - Only runs for signed-in users
     - Skips empty designs (avoid creating junk docs)
     - Skips template-edit mode (admin publish flow uses the existing handlePublish)
     - First save creates a new doc and updates URL with ?design=<id>
     - Subsequent saves update the same doc
     - Generates a thumbnail data URL of the current canvas every save
     - Shows a small "Saving..." / "Saved" indicator in the navbar */
  const [autosaveState, setAutosaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedRef = useRef<string>('');

  useEffect(() => {
    // Conditions that skip autosave
    if (!user?.uid) return;
    // Skip ONLY when an admin is in template-editing mode (?admin=true or ?template=X)
    // — those flows use the existing Publish button. Regular admins creating their
    // own designs still get autosave.
    if (isAdminMode) return;
    if (templateId) return;
    if (elements.length === 0 && bgColor === (hasCustomSize ? '#ffffff' : '#0f172a')) return; // nothing to save

    // Skip if state hasn't actually changed (e.g., zoom changes shouldn't trigger save)
    const stateSignature = JSON.stringify({ elements, bgColor, docTitle, w: CANVAS_W, h: CANVAS_H });
    if (stateSignature === lastSavedRef.current) return;

    // Immediately set badge to 'saving' so the user sees feedback on the very
    // first keystroke / change, not after the 3-second debounce window. This
    // accurately reflects "you have unsaved work that will save shortly".
    setAutosaveState('saving');

    // Debounce: cancel any pending save, schedule the actual Firestore write in 3s
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(async () => {
      try {

        // Build a tiny preview thumbnail of the current canvas for the project card
        let thumbnailDataUrl = '';
        try {
          thumbnailDataUrl = await renderDomToImage(elements, bgColor, CANVAS_W, CANVAS_H, 'jpeg', 0.6);
        } catch (e) {
          console.warn('[autosave] thumbnail render failed, saving without preview', e);
        }

        const payload: any = {
          userId: user.uid,
          title: docTitle || 'Untitled Design',
          elements,
          bgColor,
          width: CANVAS_W,
          height: CANVAS_H,
          updatedAt: serverTimestamp(),
        };
        if (thumbnailDataUrl) payload.thumbnail = thumbnailDataUrl;

        if (currentDesignId) {
          // Update existing
          await updateDoc(doc(db, 'designs', currentDesignId), payload);
        } else {
          // First save — create new and put ID in URL so refresh keeps editing the same doc
          payload.createdAt = serverTimestamp();
          const docRef = await addDoc(collection(db, 'designs'), payload);
          setCurrentDesignId(docRef.id);
          // Update URL in place — replaceState avoids a navigation
          const url = new URL(window.location.href);
          url.searchParams.set('design', docRef.id);
          window.history.replaceState(null, '', url.toString());
        }

        lastSavedRef.current = stateSignature;
        setAutosaveState('saved');
        // Reset to idle after a moment so the indicator fades
        setTimeout(() => setAutosaveState('idle'), 1800);
      } catch (e: any) {
        console.error('[autosave] failed:', e);
        setAutosaveState('error');
        // Show a non-blocking toast only on first error per session
        if (autosaveState !== 'error') {
          toast.error('Could not autosave (will retry)', { id: 'autosave-error', duration: 3000 });
        }
      }
    }, 3000);

    return () => { if (autosaveTimer.current) clearTimeout(autosaveTimer.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements, bgColor, docTitle, CANVAS_W, CANVAS_H, user?.uid]);

  /* Flush pending save on tab close / hide. If the autosave timer hasn't fired
     yet when the user navigates away, we force the save synchronously using
     navigator.sendBeacon-style logic — actually we just trigger the same write
     immediately so changes aren't lost. Critical for Canva-like UX where
     "everything is auto-saved" is the user's assumption. */
  useEffect(() => {
    const flushNow = () => {
      // If there's a pending timer, force it to fire immediately
      if (autosaveTimer.current) {
        clearTimeout(autosaveTimer.current);
        autosaveTimer.current = null;
        // Best-effort: write immediately. We can't await this on unload,
        // but Firestore SDK uses persistence so the write is queued.
        if (user?.uid && !isAdminMode && !templateId && elements.length > 0) {
          const payload: any = {
            userId: user.uid,
            title: docTitle || 'Untitled Design',
            elements,
            bgColor,
            width: CANVAS_W,
            height: CANVAS_H,
            updatedAt: serverTimestamp(),
          };
          if (currentDesignId) {
            updateDoc(doc(db, 'designs', currentDesignId), payload).catch(() => {});
          } else {
            payload.createdAt = serverTimestamp();
            addDoc(collection(db, 'designs'), payload).catch(() => {});
          }
        }
      }
    };
    // beforeunload — fires on tab close / page navigate away
    const onBeforeUnload = () => flushNow();
    // visibilitychange — fires on tab switch / mobile background
    const onVisibility = () => { if (document.visibilityState === 'hidden') flushNow(); };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements, bgColor, docTitle, CANVAS_W, CANVAS_H, user?.uid, currentDesignId]);

  /* Image URL param — fired by "Edit in Studio" from AI Thumbnail page.
     Loads the image, fits it to the canvas, and adds it as the only element. */
  useEffect(() => {
    const imageUrl = searchParams.get('image');
    if (!imageUrl) return;
    (async () => {
      try {
        // Try to determine natural dimensions so we can fit it cleanly
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const i = new Image();
          i.crossOrigin = 'anonymous';
          i.onload = () => resolve(i);
          i.onerror = () => reject(new Error('Image load failed'));
          // Route through proxy to avoid CORS issues with Firebase Storage
          i.src = imageUrl.startsWith('data:') ? imageUrl : `/api/proxy-image?url=${encodeURIComponent(imageUrl)}`;
        });

        // Scale to fit inside canvas while keeping aspect ratio
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const canvasAspect = CANVAS_W / CANVAS_H;
        let elW: number, elH: number;
        if (imgAspect > canvasAspect) {
          // Image is wider than canvas → fit to width
          elW = CANVAS_W;
          elH = CANVAS_W / imgAspect;
        } else {
          // Image is taller than canvas → fit to height
          elH = CANVAS_H;
          elW = CANVAS_H * imgAspect;
        }

        const newEl: CanvasElement = {
          id: `el-${Date.now()}`,
          type: 'image',
          x: (CANVAS_W - elW) / 2,
          y: (CANVAS_H - elH) / 2,
          width: elW,
          height: elH,
          src: imageUrl,
        };
        setElements([newEl]);
        setHistory([[newEl]]);
        setHistoryIdx(0);
        setSelectedId(newEl.id);
        setDocTitle('AI Generated Design');
        toast.success('AI image loaded — start editing!');
      } catch (e) {
        console.warn('Failed to load image from URL param', e);
        toast.error('Could not load the image — try again or download manually');
      }
    })();
    // Only run once on mount; ignore later changes to searchParams
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushHistory = (next: CanvasElement[]) => {
    setHistory(prev => {
      const trimmed = [...prev.slice(0, historyIdx + 1), next].slice(-50);
      setHistoryIdx(trimmed.length - 1);
      return trimmed;
    });
  };
  const undo = () => { if (historyIdx > 0) { setHistoryIdx(i => i - 1); setElements(history[historyIdx - 1]); } };
  const redo = () => { if (historyIdx < history.length - 1) { setHistoryIdx(i => i + 1); setElements(history[historyIdx + 1]); } };

  const updateElement = (id: string, patch: Partial<CanvasElement>) =>
    setElements(prev => prev.map(el => el.id === id ? { ...el, ...patch } : el));
  const commitElement = (id: string, patch: Partial<CanvasElement>) =>
    setElements(prev => {
      const updated = prev.map(el => el.id === id ? { ...el, ...patch } : el);
      pushHistory(updated); return updated;
    });
  const deleteElement = (id: string) => {
    const updated = elements.filter(el => el.id !== id);
    setElements(updated); pushHistory(updated); setSelectedId(null); toast.success('Deleted');
  };
  const duplicateElement = (id: string) => {
    const el = elements.find(e => e.id === id); if (!el) return;
    const copy = { ...el, id: `el-${Date.now()}`, x: el.x + 20, y: el.y + 20 };
    const updated = [...elements, copy];
    setElements(updated); pushHistory(updated); setSelectedId(copy.id);
  };
  const toggleLock = (id: string) => {
    const el = elements.find(e => e.id === id); if (!el) return;
    commitElement(id, { locked: !el.locked });
    toast.success(el.locked ? 'Unlocked' : 'Locked');
  };

  const moveLayerUp = (id: string) => {
    const i = elements.findIndex(e => e.id === id);
    if (i < 0 || i === elements.length - 1) return;
    const reorder = [...elements];
    [reorder[i], reorder[i + 1]] = [reorder[i + 1], reorder[i]];
    setElements(reorder); pushHistory(reorder);
  };
  const moveLayerDown = (id: string) => {
    const i = elements.findIndex(e => e.id === id);
    if (i <= 0) return;
    const reorder = [...elements];
    [reorder[i], reorder[i - 1]] = [reorder[i - 1], reorder[i]];
    setElements(reorder); pushHistory(reorder);
  };
  const bringToFront = (id: string) => {
    const el = elements.find(e => e.id === id); if (!el) return;
    const others = elements.filter(e => e.id !== id);
    const reorder = [...others, el];
    setElements(reorder); pushHistory(reorder);
  };
  const sendToBack = (id: string) => {
    const el = elements.find(e => e.id === id); if (!el) return;
    const others = elements.filter(e => e.id !== id);
    const reorder = [el, ...others];
    setElements(reorder); pushHistory(reorder);
  };

  const addText = (font?: typeof DEFAULT_FONTS[number]) => {
    const f = font || DEFAULT_FONTS[0];
    const newEl: CanvasElement = {
      id: `el-${Date.now()}`, type: 'text',
      x: 320, y: 280, width: 640, height: 120,
      text: f.preview, fontSize: 96,
      fontFamily: f.family, color: '#ffffff',
      fontWeight: f.weight || 700, italic: f.italic || false,
      textAlign: 'left',
    };
    const updated = [...elements, newEl];
    setElements(updated); pushHistory(updated); setSelectedId(newEl.id);
  };

  /* Adds a pre-styled text element from a TEXT_PRESET. Picks reasonable
     default size for the canvas so the preset is visible without being huge. */
  const addTextPreset = (p: TextPreset) => {
    // Compute width based on character count and font size
    const charWidth = p.fontSize * 0.55;
    const lines = (p.preview || '').split('\n');
    const longestLine = Math.max(...lines.map(l => l.length));
    const estimatedWidth = Math.min(CANVAS_W * 0.7, longestLine * charWidth + 40);
    const estimatedHeight = lines.length * p.fontSize * 1.2 + 20;
    const newEl: CanvasElement = {
      id: `el-${Date.now()}`, type: 'text',
      x: Math.max(40, (CANVAS_W - estimatedWidth) / 2),
      y: Math.max(40, (CANVAS_H - estimatedHeight) / 2),
      width: estimatedWidth, height: estimatedHeight,
      text: p.preview,
      fontFamily: p.fontFamily,
      fontWeight: p.fontWeight,
      italic: p.italic || false,
      fontSize: p.fontSize,
      color: p.color,
      gradient: p.gradient,
      gradientAngle: p.gradientAngle,
      textShadow: p.textShadow,
      letterSpacing: p.letterSpacing,
      textTransform: p.textTransform,
      textAlign: 'center',
      lineHeight: 1.15,
    };
    const updated = [...elements, newEl];
    setElements(updated); pushHistory(updated); setSelectedId(newEl.id);
  };

  const addShape = (shape: string) => {
    const newEl: CanvasElement = {
      id: `el-${Date.now()}`, type: 'shape', shape,
      x: 440, y: 240, width: 400, height: 240, fill: '#6366f1',
    };
    const updated = [...elements, newEl];
    setElements(updated); pushHistory(updated); setSelectedId(newEl.id);
  };

  const addImageElement = (src: string) => {
    const newEl: CanvasElement = {
      id: `el-${Date.now()}`, type: 'image',
      x: 440, y: 240, width: 400, height: 240, src,
    };
    const updated = [...elements, newEl];
    setElements(updated); pushHistory(updated); setSelectedId(newEl.id);
    toast.success('Added to canvas');
  };

  const setBackground = (bg: typeof BUILTIN_BACKGROUNDS[number]) => {
    if (bg.gradient) setBgColor(`linear-gradient(135deg, ${bg.gradient.join(', ')})`);
    else if (bg.color) setBgColor(bg.color);
    // Also remove any existing canvas-fill image background so the new color/
    // gradient is actually visible (not hidden behind a stale full-canvas image).
    const withoutOldBg = elements.filter((el: CanvasElement) => {
      if (el.type !== 'image') return true;
      const coverageX = el.width  / CANVAS_W;
      const coverageY = el.height / CANVAS_H;
      const nearOrigin = Math.abs(el.x) < CANVAS_W * 0.05 && Math.abs(el.y) < CANVAS_H * 0.05;
      return !(nearOrigin && coverageX >= 0.95 && coverageY >= 0.95);
    });
    if (withoutOldBg.length !== elements.length) {
      setElements(withoutOldBg); pushHistory(withoutOldBg);
    }
    toast.success('Background applied');
  };

  const loadTemplate = (tmpl: Template) => {
    if (tmpl.elements) { setElements(tmpl.elements); pushHistory(tmpl.elements); }
    if (tmpl.bgColor) setBgColor(tmpl.bgColor);
    setDocTitle(tmpl.title || 'Untitled');
    setDocCategory(tmpl.category || '');
    setDocIsPro(tmpl.isPro || false);
    toast.success('Template loaded');
  };

  const uploadThumbnail = async (dataUrl: string, docId: string) => {
    try {
      const path = `template-thumbnails/${docId}-${Date.now()}.png`;
      const ref = storageRef(storage, path);
      await uploadString(ref, dataUrl, 'data_url');
      const url = await getDownloadURL(ref);
      return { url, path };
    } catch { return null; }
  };

  const handleSave = async (publish: boolean = false) => {
    if (!user) return toast.error('Login required');
    if (publish && (!isAdmin || !isAdminMode)) return toast.error('Only admins can publish');
    setSaving(true);
    try {
      toast.loading('Generating preview…', { id: 'save' });
      const dataUrl = await renderDomToImage(elements, bgColor, CANVAS_W, CANVAS_H, 'png', 1);
      const target = isAdmin && isAdminMode ? 'templates' : 'designs';

      const payload: Record<string, any> = {
        title: docTitle || 'Untitled',
        elements: cleanForFirestore(elements),
        width: CANVAS_W, height: CANVAS_H, bgColor,
        published: publish, isPro: docIsPro,
        updatedAt: serverTimestamp(),
      };
      if (docCategory && docCategory.trim() !== '') payload.category = docCategory.trim();

      let docId: string;
      if (templateId) {
        docId = templateId;
        await updateDoc(doc(db, 'templates', templateId), payload);
      } else {
        const docRef = await addDoc(collection(db, target), {
          ...payload, createdAt: serverTimestamp(), createdBy: user.uid,
        });
        docId = docRef.id;
      }

      toast.loading('Uploading preview…', { id: 'save' });
      const ur = await uploadThumbnail(dataUrl, docId);
      if (ur) {
        const updateTarget = templateId ? 'templates' : target;
        await updateDoc(doc(db, updateTarget, docId), { thumbnail: ur.url, thumbnailPath: ur.path });
        setTemplates(prev => prev.map(t => t.id === docId ? { ...t, thumbnail: ur.url } : t));
      }
      toast.dismiss('save');
      toast.success(publish ? 'Published! 🎉' : 'Saved ✓');
      setShowPublish(false);
    } catch (e: any) {
      toast.dismiss('save');
      toast.error(e.message || 'Save failed');
    } finally { setSaving(false); }
  };

  /* Perform the actual download — renders at requested quality, deducts credits
     if needed, logs the download to Firestore, and triggers browser download.
     - format: 'png' or 'jpg'
     - quality: scale multiplier (1x, 2x, 3x); 2x doubles output resolution
     - fileName: user-customizable name (without extension)
     - deductCredits: whether to charge the user (false for admins, true for users on first download per template) */
  const performDownload = async (
    format: 'png' | 'jpg',
    quality: 1 | 2 | 3,
    fileName: string,
    deductCredits: boolean,
  ) => {
    toast.loading('Preparing download…', { id: 'dl' });
    const outW = CANVAS_W * quality;
    const outH = CANVAS_H * quality;
    let dataUrl = '';

    // STRATEGY 1: html-to-image (pixel-perfect DOM capture). Best quality but
    // can fail on CORS, expired Firebase URLs, fonts not loaded, etc.
    try {
      dataUrl = await renderDomToImage(
        elements,
        format === 'jpg' ? '#ffffff' : bgColor,
        CANVAS_W, CANVAS_H,
        format === 'jpg' ? 'jpeg' : 'png',
        quality,
      );
    } catch (e1: any) {
      console.warn('[Download] html-to-image failed, falling back to canvas renderer:', e1);

      // STRATEGY 2: Fall back to our canvas renderer (uses proxy-image, more reliable)
      try {
       dataUrl = await renderCanvasToDataUrl(
          elements,
          format === 'jpg' ? '#ffffff' : bgColor,
          CANVAS_W, CANVAS_H,
          format === 'jpg' ? 'jpeg' : 'png',
          quality,
        );
      } catch (e2: any) {
        console.error('[Download] Both renderers failed:', { e1, e2 });
        toast.error(`Download failed: ${e2?.message || e1?.message || 'Unknown error'}`, { id: 'dl' });
        return;
      }
    }

    if (!dataUrl) {
      toast.error('Download failed: no image data produced', { id: 'dl' });
      return;
    }

    // Trigger browser download
    try {
      const safeName = (fileName || 'thumbnail').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '');
      const link = document.createElement('a');
      link.download = `${safeName || 'thumbnail'}.${format}`;
      link.href = dataUrl;
      link.click();
    } catch (e: any) {
      console.error('[Download] file download trigger failed:', e);
      toast.error('Download failed: browser blocked the file save', { id: 'dl' });
      return;
    }

    // No credit deduction — downloads are subscription-based now. The gate is
    // handled upstream by canDownload check. AI coins are reserved for AI gen.

    // Save BOTH the project AND a download record so they show in My Projects + Downloads.
    if (user) {
      // (a) Ensure a designs doc exists. If autosave hasn't fired yet (user
      //     went straight from a fresh editor to download), create one now
      //     using the just-rendered image as the thumbnail. If a designs doc
      //     already exists for this session, refresh its thumbnail with the
      //     latest render so My Projects always shows the most recent state.
      try {
        if (!currentDesignId) {
          const payload: any = {
            userId: user.uid,
            title: docTitle || 'Untitled Design',
            elements,
            bgColor,
            width: CANVAS_W,
            height: CANVAS_H,
            thumbnail: dataUrl,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          const docRef = await addDoc(collection(db, 'designs'), payload);
          setCurrentDesignId(docRef.id);
          const url = new URL(window.location.href);
          url.searchParams.set('design', docRef.id);
          window.history.replaceState(null, '', url.toString());
          console.log('[Download] Created design doc:', docRef.id);
        } else {
          await updateDoc(doc(db, 'designs', currentDesignId), {
            thumbnail: dataUrl,
            updatedAt: serverTimestamp(),
          });
          console.log('[Download] Updated design doc thumbnail:', currentDesignId);
        }
      } catch (e: any) {
        console.error('[Download] Failed to save project:', e);
        if (e?.code === 'permission-denied') {
          toast.error('Download saved but project not — check Firestore "designs" rules', { duration: 5000 });
        }
      }

      // (b) Log the download record for /dashboard/downloads
      try {
        const downloadDoc = await addDoc(collection(db, 'downloads'), {
          userId: user.uid,
          templateId: templateId || null,
          designId: currentDesignId || null,
          format,
          quality,
          fileName: fileName.trim(),
          thumbnail: dataUrl,
          creditsDeducted: deductCredits ? DOWNLOAD_COST_CREDITS : 0,
          createdAt: serverTimestamp(),
        });
        console.log('[Download] Created download record:', downloadDoc.id);
      } catch (e: any) {
        console.error('[Download] Failed to log download to history:', e);
        if (e?.code === 'permission-denied') {
          toast.error('Download history won\'t update — check Firestore "downloads" rules', { duration: 5000 });
        }
      }
    }

    toast.success(`Downloaded as ${format.toUpperCase()} (${outW}×${outH})`, { id: 'dl' });
  };

  // Backward-compat alias kept in case other code paths still call it (none should)
  const handleDownload = async (format: 'png' | 'jpg') => {
    setShowDownload(false);
    await performDownload(format, 1, docTitle, false);
  };

  const selectedEl = elements.find(e => e.id === selectedId);
  const canCrop = selectedEl?.type === 'image';

  const t = theme === 'dark' ? {
    appBg: 'bg-[#0f172a]', panel: 'bg-[#1e293b]', panelBorder: 'border-[#334155]',
    text: 'text-gray-100', textMuted: 'text-gray-400',
    sidebarBg: 'bg-[#1e293b]', sidebarBorder: 'border-[#334155]',
    hover: 'hover:bg-[#334155]', activeBg: 'bg-indigo-500/20', activeText: 'text-indigo-300',
    canvasBg: 'bg-[#020617]', btn: 'bg-[#334155] hover:bg-[#475569] text-gray-200',
    btnIcon: 'text-gray-400 hover:text-gray-200 hover:bg-[#334155]',
    input: 'bg-[#334155] text-gray-100 border-[#475569] placeholder-gray-500',
  } : {
    appBg: 'bg-gray-50', panel: 'bg-white', panelBorder: 'border-gray-200',
    text: 'text-gray-900', textMuted: 'text-gray-500',
    sidebarBg: 'bg-white', sidebarBorder: 'border-gray-200',
    hover: 'hover:bg-gray-100', activeBg: 'bg-indigo-50', activeText: 'text-indigo-700',
    canvasBg: 'bg-gray-100', btn: 'bg-gray-100 hover:bg-gray-200 text-gray-700',
    btnIcon: 'text-gray-500 hover:text-gray-900 hover:bg-gray-100',
    input: 'bg-gray-50 text-gray-900 border-gray-200 placeholder-gray-400',
  };

  return (
    <div className={`h-screen ${t.appBg} flex flex-col overflow-hidden`} style={{ height: '100dvh' }}>
      <Navbar />

      {/* TOP TOOLBAR — wraps on desktop (so popups extend below freely),
         scrolls horizontally on mobile (so all tools stay reachable).
         CRITICAL: overflow-x-auto creates a clipping context that hides
         absolute-positioned popups. We MUST limit it to mobile only —
         on desktop the toolbar uses flex-wrap with NO overflow clipping
         so popups can render below the toolbar without getting cut off. */}
      <div className={`${t.panel} border-b ${t.panelBorder} px-2 sm:px-3 py-2 flex items-center gap-1 z-30 flex-shrink-0 max-sm:overflow-x-auto sm:flex-wrap scrollbar-hide`}>
        <button onClick={undo} disabled={historyIdx === 0} className={`p-2 rounded-lg ${t.btnIcon} disabled:opacity-30`} title="Undo (Ctrl+Z)"><Undo2 className="w-4 h-4" /></button>
        <button onClick={redo} disabled={historyIdx === history.length - 1} className={`p-2 rounded-lg ${t.btnIcon} disabled:opacity-30`} title="Redo (Ctrl+Y)"><Redo2 className="w-4 h-4" /></button>

        <input type="color" value={bgColor.startsWith('#') ? bgColor : '#0f172a'} onChange={e => setBgColor(e.target.value)}
          className="w-8 h-8 rounded-lg cursor-pointer border-2 border-transparent hover:border-indigo-300 p-0"
          style={{ background: bgColor }} title="Background color" />

        <div className={`w-px h-6 mx-1 ${theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-200'}`} />

        {selectedEl && (selectedEl.type === 'text' || selectedEl.type === 'shape') && (
          <div className="relative" data-popup-trigger>
            <button onClick={() => setActivePopup(p => p === 'color' ? null : 'color')}
              className={`p-2 rounded-lg ${activePopup === 'color' ? `${t.activeBg} ${t.activeText}` : t.btnIcon}`} title="Color">
              <Palette className="w-4 h-4" />
            </button>
            {activePopup === 'color' && (
              <div data-popup>
                <ColorPicker el={selectedEl} t={t} theme={theme}
                  onClose={() => setActivePopup(null)}
                  onColor={(c: string) => commitElement(selectedEl.id, { color: c, fill: c, gradient: undefined })}
                  onGradient={(g: string[]) => commitElement(selectedEl.id, { gradient: g })}
                  onGradientAngle={(a: number) => commitElement(selectedEl.id, { gradientAngle: a })} />
              </div>
            )}
          </div>
        )}

        {selectedEl?.type === 'text' && (
          <div className="relative" data-popup-trigger>
            <button onClick={() => setActivePopup(p => p === 'fontsize' ? null : 'fontsize')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold ${activePopup === 'fontsize' ? `${t.activeBg} ${t.activeText}` : t.btn}`}
              title="Font size">
              <Type className="w-3.5 h-3.5" />
              {selectedEl.fontSize || 48}
            </button>
            {activePopup === 'fontsize' && (
              <div data-popup className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-lg shadow-xl p-3 w-52 z-50`}>
                <div className="flex items-center gap-2 mb-2">
                  <button onClick={() => commitElement(selectedEl.id, { fontSize: Math.max(8, (selectedEl.fontSize || 48) - 4) })}
                    className={`w-7 h-7 rounded ${t.btn} flex items-center justify-center font-bold`}>−</button>
                  <input type="number" min="8" max="400" value={selectedEl.fontSize || 48}
                    onChange={e => updateElement(selectedEl.id, { fontSize: Math.max(8, Math.min(400, +e.target.value || 48)) })}
                    onBlur={() => commitElement(selectedEl.id, {})}
                    className={`flex-1 px-2 py-1 border rounded text-sm text-center outline-none ${t.input} focus:border-indigo-400`} />
                  <button onClick={() => commitElement(selectedEl.id, { fontSize: Math.min(400, (selectedEl.fontSize || 48) + 4) })}
                    className={`w-7 h-7 rounded ${t.btn} flex items-center justify-center font-bold`}>+</button>
                </div>
                <input type="range" min="8" max="300" value={selectedEl.fontSize || 48}
                  onChange={e => updateElement(selectedEl.id, { fontSize: +e.target.value })}
                  onMouseUp={() => commitElement(selectedEl.id, {})}
                  className="w-full accent-indigo-500" />
                <div className="flex flex-wrap gap-1 mt-2">
                  {[24, 36, 48, 72, 96, 128, 180, 240].map(s => (
                    <button key={s} onClick={() => commitElement(selectedEl.id, { fontSize: s })}
                      className={`px-2 py-1 rounded text-[11px] font-medium ${selectedEl.fontSize === s ? 'bg-indigo-500 text-white' : t.btn}`}>{s}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TEXT — "3 dots" overflow popup with B/I/U/S + Effects + AI write */}
        {selectedEl?.type === 'text' && (
          <div className="relative" data-popup-trigger>
            <button onClick={() => setActivePopup(p => p === 'textmore' ? null : 'textmore')}
              className={`p-2 rounded-lg ${activePopup === 'textmore' ? `${t.activeBg} ${t.activeText}` : t.btnIcon}`}
              title="More text options">
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {activePopup === 'textmore' && (
              <div data-popup
                className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-xl shadow-2xl p-2 z-50 flex items-center gap-1`}>
                {/* Font size with up/down */}
                <div className={`flex items-center border ${t.panelBorder} rounded`}>
                  <input type="number" value={selectedEl.fontSize || 48} min="8" max="400"
                    onChange={e => updateElement(selectedEl.id, { fontSize: Math.max(8, Math.min(400, +e.target.value || 48)) })}
                    onBlur={() => commitElement(selectedEl.id, {})}
                    className={`w-12 px-1 py-1 text-xs text-center outline-none bg-transparent ${t.text}`} />
                  <div className="flex flex-col border-l border-gray-200">
                    <button onClick={() => commitElement(selectedEl.id, { fontSize: Math.min(400, (selectedEl.fontSize || 48) + 2) })}
                      className={`px-1 ${t.btnIcon}`}><ChevronUp className="w-3 h-3" /></button>
                    <button onClick={() => commitElement(selectedEl.id, { fontSize: Math.max(8, (selectedEl.fontSize || 48) - 2) })}
                      className={`px-1 ${t.btnIcon}`}><ChevronDown className="w-3 h-3" /></button>
                  </div>
                </div>

                <div className={`w-px h-6 ${theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-200'}`} />

                {/* Align (cycles left → center → right) */}
                {(() => {
                  const align = selectedEl.textAlign || 'left';
                  const Icon = align === 'center' ? AlignCenter : align === 'right' ? AlignRight : AlignLeft;
                  const next: any = { left: 'center', center: 'right', right: 'left' }[align];
                  return (
                    <button onClick={() => commitElement(selectedEl.id, { textAlign: next })}
                      className={`p-1.5 rounded ${t.btnIcon}`} title={`Align: ${align}`}>
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })()}

                {/* B / I / U / S */}
                <button onClick={() => commitElement(selectedEl.id, { fontWeight: (selectedEl.fontWeight ?? 700) >= 700 ? 400 : 900 })}
                  className={`p-1.5 rounded ${(selectedEl.fontWeight ?? 700) >= 700 ? `${t.activeBg} ${t.activeText}` : t.btnIcon}`} title="Bold">
                  <Bold className="w-4 h-4" />
                </button>
                <button onClick={() => commitElement(selectedEl.id, { italic: !selectedEl.italic })}
                  className={`p-1.5 rounded ${selectedEl.italic ? `${t.activeBg} ${t.activeText}` : t.btnIcon}`} title="Italic">
                  <Italic className="w-4 h-4" />
                </button>
                <button onClick={() => commitElement(selectedEl.id, { underline: !selectedEl.underline })}
                  className={`p-1.5 rounded ${selectedEl.underline ? `${t.activeBg} ${t.activeText}` : t.btnIcon}`} title="Underline">
                  <Underline className="w-4 h-4" />
                </button>
                <button onClick={() => commitElement(selectedEl.id, { strikethrough: !selectedEl.strikethrough })}
                  className={`p-1.5 rounded ${selectedEl.strikethrough ? `${t.activeBg} ${t.activeText}` : t.btnIcon}`} title="Strikethrough">
                  <Strikethrough className="w-4 h-4" />
                </button>

                {/* Line height — inline range */}
                <div className="flex items-center gap-1.5 px-1.5">
                  <svg className={`w-3.5 h-3.5 ${t.textMuted}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <line x1="3" y1="18" x2="21" y2="18" />
                  </svg>
                  <input type="range" min="0.8" max="2.5" step="0.05" value={selectedEl.lineHeight ?? 1.1}
                    onChange={e => updateElement(selectedEl.id, { lineHeight: +e.target.value })}
                    onMouseUp={() => commitElement(selectedEl.id, {})}
                    className="w-16 accent-indigo-500" />
                </div>

                <div className={`w-px h-6 ${theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-200'}`} />

                {/* AI write — generates suggested headline text via API */}
                <button onClick={async () => {
                    const current = selectedEl.text || '';
                    toast.loading('AI is writing…', { id: 'aiwrite' });
                    try {
                      const res = await fetch('/api/ai-text', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ prompt: current || 'Catchy YouTube thumbnail title', mode: 'rewrite' }),
                      });
                      const json = await res.json();
                      if (!res.ok) throw new Error(json.error || 'AI write failed');
                      commitElement(selectedEl.id, { text: json.text });
                      toast.success('Rewritten ✨', { id: 'aiwrite' });
                    } catch (e: any) {
                      toast.error(e.message || 'AI write failed', { id: 'aiwrite' });
                    }
                  }}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded ${t.btnIcon} text-xs`} title="AI write">
                  <Wand2 className="w-4 h-4" /> AI write
                </button>
              </div>
            )}
          </div>
        )}

        {/* IMAGE ACTION BAR — Effects / Fit / Mask / Crop / Remove BG */}
        {selectedEl?.type === 'image' && (
          <div className="relative" data-popup-trigger>
            <button onClick={() => setActivePopup(p => p === 'imagemore' ? null : 'imagemore')}
              className={`p-2 rounded-lg ${activePopup === 'imagemore' ? `${t.activeBg} ${t.activeText}` : t.btnIcon}`}
              title="Image options">
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {activePopup === 'imagemore' && (
              <div data-popup
                className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-xl shadow-2xl p-2 z-50 flex items-center gap-3`}>
                <button onClick={() => { setActivePopup('effects'); }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded ${t.btnIcon} text-sm`} title="Effects">
                  <Aperture className="w-4 h-4" /> Effects
                </button>
                <button onClick={() => { commitElement(selectedEl.id, { width: CANVAS_W, height: CANVAS_H, x: 0, y: 0 }); toast.success('Fit to page'); }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded ${t.btnIcon} text-sm`} title="Fit to page">
                  <Maximize2 className="w-4 h-4" /> Fit to page
                </button>
                <button onClick={() => setActivePopup('masks')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded ${t.btnIcon} text-sm`} title="Apply mask">
                  <Scissors className="w-4 h-4 rotate-90" /> Apply mask
                </button>
                <button onClick={() => { setCropMode(true); setActivePopup(null); }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded ${t.btnIcon} text-sm`} title="Crop">
                  <Crop className="w-4 h-4" /> Crop
                </button>
                <button onClick={async () => {
                    if (!selectedEl.src) return;
                    setActivePopup(null);
                    toast.loading('Removing background…', { id: 'rmbg' });
                    try {
                      // remove.bg accepts URLs or base64; safest path is to ensure
                      // we send a data URL so http/https sources also work.
                      let dataUrl = selectedEl.src;
                      if (!dataUrl.startsWith('data:')) {
                        // Fetch the image through the existing proxy to dodge CORS,
                        // then convert blob → data URL before sending to remove-bg.
                        const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(dataUrl)}`;
                        const blob = await (await fetch(proxyUrl)).blob();
                        dataUrl = await new Promise<string>((res, rej) => {
                          const r = new FileReader();
                          r.onload = () => res(r.result as string);
                          r.onerror = () => rej(new Error('Could not read source image'));
                          r.readAsDataURL(blob);
                        });
                      }

                      const apiRes = await fetch('/api/remove-bg', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ imageDataUrl: dataUrl }),
                      });
                      const json = await apiRes.json();
                      if (!apiRes.ok) throw new Error(json.error || 'Background removal failed');

                      commitElement(selectedEl.id, { src: json.dataUrl });
                      toast.success('Background removed ✨', { id: 'rmbg' });
                    } catch (e: any) {
                      toast.error(e.message || 'Background removal failed', { id: 'rmbg' });
                    }
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded ${t.btnIcon} text-sm`} title="Remove background">
                  <Eraser className="w-4 h-4" /> Remove background
                </button>
              </div>
            )}

            {/* EFFECTS PANEL (filters + sliders) */}
            {activePopup === 'effects' && (
              <ImageEffectsPanel
                el={selectedEl} t={t} theme={theme}
                onClose={() => setActivePopup(null)}
                onChange={(p: Partial<CanvasElement>) => updateElement(selectedEl.id, p)}
                onCommit={(p: Partial<CanvasElement>) => commitElement(selectedEl.id, p)} />
            )}

            {activePopup === 'masks' && (
              <ImageMasksPanel
                el={selectedEl} t={t} theme={theme}
                onClose={() => setActivePopup(null)}
                onPick={(maskId: string) => commitElement(selectedEl.id, { mask: maskId === selectedEl.mask ? undefined : maskId || undefined })} />
            )}
          </div>
        )}

        {/* ROTATION control */}
        {selectedEl && (
          <div className="relative" data-popup-trigger>
            <button onClick={() => setActivePopup(p => p === 'rotation' ? null : 'rotation')}
              className={`p-2 rounded-lg ${activePopup === 'rotation' ? `${t.activeBg} ${t.activeText}` : t.btnIcon}`} title="Rotate">
              <RotateCw className="w-4 h-4" />
            </button>
            {activePopup === 'rotation' && (
              <div data-popup className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-lg shadow-xl p-3 w-56 z-50`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-xs font-semibold ${t.text}`}>Rotation</span>
                  <input type="number" value={Math.round(selectedEl.rotation || 0)} min="-360" max="360"
                    onChange={e => updateElement(selectedEl.id, { rotation: +e.target.value })}
                    onBlur={() => commitElement(selectedEl.id, {})}
                    className={`w-16 px-2 py-1 border rounded text-xs text-right outline-none ${t.input} focus:border-indigo-400`} />
                </div>
                <input type="range" min="-180" max="180" value={selectedEl.rotation || 0}
                  onChange={e => updateElement(selectedEl.id, { rotation: +e.target.value })}
                  onMouseUp={() => commitElement(selectedEl.id, {})}
                  className="w-full accent-indigo-500" />
                <div className="flex gap-1 mt-2">
                  {[-90, -45, 0, 45, 90].map(deg => (
                    <button key={deg} onClick={() => commitElement(selectedEl.id, { rotation: deg })}
                      className={`flex-1 py-1 rounded text-[11px] font-medium ${(selectedEl.rotation || 0) === deg ? 'bg-indigo-500 text-white' : t.btn}`}>
                      {deg}°
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="relative" data-popup-trigger>
          <button onClick={() => { if (selectedEl) setActivePopup(p => p === 'opacity' ? null : 'opacity'); }}
            disabled={!selectedEl} className={`p-2 rounded-lg ${activePopup === 'opacity' ? `${t.activeBg} ${t.activeText}` : t.btnIcon} disabled:opacity-30`} title="Opacity">
            <Droplet className="w-4 h-4" />
          </button>
          {activePopup === 'opacity' && selectedEl && (
            <div data-popup className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-lg shadow-xl p-3 w-48 z-50`}>
              <p className={`text-xs font-semibold mb-2 ${t.text}`}>Opacity: {Math.round((selectedEl.opacity ?? 1) * 100)}%</p>
              <input type="range" min="0" max="100" value={(selectedEl.opacity ?? 1) * 100}
                onChange={e => updateElement(selectedEl.id, { opacity: +e.target.value / 100 })}
                onMouseUp={() => commitElement(selectedEl.id, {})}
                className="w-full accent-indigo-500" />
            </div>
          )}
        </div>

        <button onClick={() => selectedId && toggleLock(selectedId)} disabled={!selectedId} className={`p-2 rounded-lg ${t.btnIcon} disabled:opacity-30`} title="Lock / Unlock">
          {selectedEl?.locked ? <Lock className="w-4 h-4 text-amber-500" /> : <Unlock className="w-4 h-4" />}
        </button>

        <button onClick={() => selectedId && duplicateElement(selectedId)} disabled={!selectedId} className={`p-2 rounded-lg ${t.btnIcon} disabled:opacity-30`} title="Duplicate (Ctrl+D)"><Copy className="w-4 h-4" /></button>

        {canCrop && (
          <button onClick={() => setCropMode(v => !v)}
            className={`p-2 rounded-lg ${cropMode ? 'bg-indigo-500 text-white' : t.btnIcon}`} title="Crop">
            <Crop className="w-4 h-4" />
          </button>
        )}

        <button onClick={() => selectedId && deleteElement(selectedId)} disabled={!selectedId} className={`p-2 rounded-lg hover:bg-red-50 hover:text-red-500 ${t.btnIcon} disabled:opacity-30`} title="Delete (Del)"><Trash2 className="w-4 h-4" /></button>

        <div className="relative" data-popup-trigger>
          <button onClick={() => { if (selectedEl) setActivePopup(p => p === 'layers' ? null : 'layers'); }}
            disabled={!selectedEl} className={`p-2 rounded-lg ${activePopup === 'layers' ? `${t.activeBg} ${t.activeText}` : t.btnIcon} disabled:opacity-30`} title="Position">
            <Layers className="w-4 h-4" />
          </button>
          {activePopup === 'layers' && selectedEl && (
            <div data-popup className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-lg shadow-xl p-2 w-64 z-50 space-y-1`}>
              <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted} px-1`}>Layering</p>
              <div className="grid grid-cols-2 gap-1">
                <button onClick={() => { moveLayerUp(selectedEl.id); }}     className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><ArrowUp className="w-3.5 h-3.5 opacity-70" />Up</button>
                <button onClick={() => { moveLayerDown(selectedEl.id); }}   className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><ArrowDown className="w-3.5 h-3.5 opacity-70" />Down</button>
                <button onClick={() => { bringToFront(selectedEl.id); }}    className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><ArrowUp className="w-3.5 h-3.5 opacity-70" />To forward</button>
                <button onClick={() => { sendToBack(selectedEl.id); }}      className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><ArrowDown className="w-3.5 h-3.5 opacity-70" />To bottom</button>
              </div>
              <div className={`h-px ${theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-200'} my-1`} />
              <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted} px-1`}>Position</p>
              <div className="grid grid-cols-2 gap-1">
                <button onClick={() => commitElement(selectedEl.id, { x: 0 })}                                 className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><AlignLeft   className="w-3.5 h-3.5 opacity-70" />Align left</button>
                <button onClick={() => commitElement(selectedEl.id, { y: 0 })}                                 className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><AlignLeft   className="w-3.5 h-3.5 opacity-70 rotate-90" />Align top</button>
                <button onClick={() => commitElement(selectedEl.id, { x: Math.round((CANVAS_W - selectedEl.width) / 2) })}  className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><AlignCenter className="w-3.5 h-3.5 opacity-70" />Align center</button>
                <button onClick={() => commitElement(selectedEl.id, { y: Math.round((CANVAS_H - selectedEl.height) / 2) })} className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><AlignCenter className="w-3.5 h-3.5 opacity-70 rotate-90" />Align middle</button>
                <button onClick={() => commitElement(selectedEl.id, { x: CANVAS_W - selectedEl.width })}            className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><AlignRight  className="w-3.5 h-3.5 opacity-70" />Align right</button>
                <button onClick={() => commitElement(selectedEl.id, { y: CANVAS_H - selectedEl.height })}            className={`flex items-center gap-2 px-2 py-1.5 text-xs rounded ${t.text} ${t.hover}`}><AlignRight  className="w-3.5 h-3.5 opacity-70 rotate-90" />Align bottom</button>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 flex items-center gap-2 px-2 min-w-0">
          {/* Document title — editable inline. Changes trigger autosave debounce. */}
          <input
            type="text"
            value={docTitle}
            onChange={e => setDocTitle(e.target.value)}
            placeholder="Untitled Design"
            className={`flex-1 min-w-0 max-w-[280px] px-2.5 py-1 text-sm font-medium rounded ${t.text} bg-transparent border border-transparent hover:border-gray-300 focus:border-indigo-400 focus:bg-white/5 outline-none transition-colors`}
            style={{ direction: 'ltr' }}
            title="Document title"
          />
          {/* Autosave status — prominent colored pill badge */}
          {user && !isAdminMode && !templateId && (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-full border ${
              autosaveState === 'saving' ? 'bg-amber-50 text-amber-700 border-amber-200' :
              autosaveState === 'saved'  ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
              autosaveState === 'error'  ? 'bg-red-50 text-red-700 border-red-200' :
              currentDesignId            ? 'bg-gray-50 text-gray-500 border-gray-200' :
                                           'bg-gray-50 text-gray-400 border-gray-200'
            }`}>
              {autosaveState === 'saving' && (<><Cloud className="w-3.5 h-3.5 animate-pulse" /> Saving…</>)}
              {autosaveState === 'saved'  && (<><CheckCircle2 className="w-3.5 h-3.5" /> Saved</>)}
              {autosaveState === 'error'  && (<><AlertCircle className="w-3.5 h-3.5" /> Save failed</>)}
              {autosaveState === 'idle'   && (
                currentDesignId
                  ? (<><CheckCircle2 className="w-3.5 h-3.5" /> All changes saved</>)
                  : (<><Cloud className="w-3.5 h-3.5" /> Auto-save ready</>)
              )}
            </span>
          )}
        </div>

        <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className={`p-2 rounded-lg ${t.btnIcon}`} title="Toggle theme">
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {isAdmin && isAdminMode && (
          <button onClick={() => setShowPublish(true)}
            className="flex items-center gap-1.5 text-white font-semibold px-4 py-1.5 rounded-lg text-xs shadow-sm"
            style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}>
            <CheckCircle2 className="w-3.5 h-3.5" /> Publish
          </button>
        )}
        <button onClick={() => setShowDownload(true)}
          className="flex items-center gap-1.5 text-white font-semibold px-4 py-1.5 rounded-lg text-xs shadow-sm"
          style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
          title="Download">
          <Download className="w-3.5 h-3.5" /> Download
        </button>
      </div>

      {/* MAIN AREA */}
      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* DESKTOP LEFT SIDEBAR — hidden on mobile */}
        <aside className={`hidden lg:flex w-20 ${t.sidebarBg} border-r ${t.sidebarBorder} flex-col flex-shrink-0 overflow-y-auto`}>
          {TOOLS.map(tool => {
            const active = activeTool === tool.id;
            return (
              <button key={tool.id}
                onClick={() => { if (active) setMiddlePanelOpen(!middlePanelOpen); else { setActiveTool(tool.id); setMiddlePanelOpen(true); } }}
                className={`flex flex-col items-center justify-center gap-1 py-4 border-l-2 transition-colors flex-shrink-0 ${active ? `${t.activeBg} ${t.activeText} border-indigo-500` : `${t.textMuted} ${t.hover} border-transparent`}`}>
                <tool.icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold leading-tight text-center px-1">{tool.label}</span>
              </button>
            );
          })}
        </aside>

        {/* DESKTOP MIDDLE PANEL — hidden on mobile (mobile uses bottom sheet instead) */}
        <AnimatePresence>
          {middlePanelOpen && (
            <motion.aside initial={{ width: 0, opacity: 0 }} animate={{ width: 280, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ duration: 0.2 }}
              className={`hidden lg:block ${t.panel} border-r ${t.panelBorder} overflow-hidden flex-shrink-0 relative h-full`}>
              <div className="w-[280px] h-full overflow-y-auto p-3">
                {renderToolPanel({
                  activeTool, theme, t, templates, loadingTemplates, loadTemplate,
                  addText, addTextPreset, addShape, addImageElement, setBackground, assets, loadingAssets,
                  elementCategory, setElementCategory, BUILTIN_STICKERS, BUILTIN_SHAPES,
                  BUILTIN_BACKGROUNDS, TEXT_GRADIENTS, DEFAULT_FONTS, TEXT_PRESETS, elements, selectedEl,
                  selectedId, setSelectedId, commitElement, deleteElement, pushHistory, setElements, user,
                  CANVAS_W, CANVAS_H,
                })}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Desktop collapse button */}
        <button onClick={() => setMiddlePanelOpen(!middlePanelOpen)}
          className={`hidden lg:flex absolute left-20 top-1/2 -translate-y-1/2 z-20 w-6 h-12 rounded-r-lg ${t.panel} border ${t.panelBorder} border-l-0 items-center justify-center ${t.btnIcon} shadow-md`}
          style={{ marginLeft: middlePanelOpen ? '280px' : '0' }}>
          {middlePanelOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {/* CANVAS — flex-1 fills remaining space on both desktop and mobile */}
        <div ref={canvasAreaRef} className={`flex-1 ${t.canvasBg} relative flex flex-col min-h-0`}>
          {/* Dedicated scroll area: the canvas (which can now be huge at high
             zoom) scrolls here while the zoom toolbar below stays pinned.
             min-w-full + w-max centers the canvas when it's small and lets you
             reach every corner once it overflows. */}
          <div ref={canvasScrollRef} className="flex-1 min-h-0 overflow-auto">
            <div className="min-w-full min-h-full w-max h-max flex items-center justify-center p-3 lg:p-6">
           <div ref={canvasRef} className="relative shadow-2xl select-none overflow-hidden"
              style={{
                width: `${CANVAS_W * zoom}px`, height: `${CANVAS_H * zoom}px`,
                background: bgColor.startsWith('linear-gradient') ? bgColor : bgColor,
              }}
              onClick={() => { setSelectedId(null); setCropMode(false); }}>
              {elements.map(el => (
                <CanvasElementView key={el.id} el={el} zoom={zoom} selected={selectedId === el.id}
                  canvasW={CANVAS_W} canvasH={CANVAS_H}
                  cropMode={cropMode && selectedId === el.id && el.type === 'image'}
                  onSelect={() => setSelectedId(el.id)}
                  onChange={(patch: Partial<CanvasElement>) => updateElement(el.id, patch)}
                  onChangeCommit={(patch: Partial<CanvasElement>) => commitElement(el.id, patch)} />
              ))}
           </div>
            </div>
          </div>

          <div className={`px-3 lg:px-4 py-2 ${t.panel} border-t ${t.panelBorder} flex items-center justify-between flex-shrink-0`}>  <button className={`text-xs font-medium ${t.textMuted} ${t.hover} px-2 py-1 rounded`}>Pages</button>
            <div className="flex items-center gap-1">
             <button
                onClick={() => { setHasUserZoomed(true); setZoom(z => Math.max(ZOOM_MIN, z / ZOOM_STEP)); }}
                className={`p-1 rounded ${t.btnIcon}`} title="Zoom out">
                <span className="text-lg leading-none">−</span>
              </button>
            <span className={`text-xs font-semibold w-14 text-center ${t.text}`}>{Math.round(zoom * 100)}%</span>
             <button
                onClick={() => { setHasUserZoomed(true); setZoom(z => Math.min(ZOOM_MAX, z * ZOOM_STEP)); }}
                className={`p-1 rounded ${t.btnIcon}`} title="Zoom in">
                <span className="text-lg leading-none">+</span>
              </button>
              <button
                onClick={() => {
                  // Re-enable auto-fit and recompute now
                  setHasUserZoomed(false);
                  const area = canvasAreaRef.current; if (!area) return;
                  const availW = area.clientWidth - 96;
                  const availH = area.clientHeight - 136;
                  if (availW > 0 && availH > 0) {
                    const fit = Math.min(availW / CANVAS_W, availH / CANVAS_H);
                   setZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_FIT_MAX, fit)));
                  }
                }}
                className={`ml-1 px-2 py-1 rounded text-[10px] font-bold ${t.btn}`}
                title="Fit to screen"
              >FIT</button>
            </div>
            <div className="flex items-center gap-2">
              {isAdmin && isAdminMode ? (
                <span className="flex items-center gap-1 text-[10px] font-bold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full">
                  <Sparkles className="w-2.5 h-2.5" /> ADMIN MODE
                </span>
              ) : (
                <span className={`text-[10px] font-semibold ${t.textMuted}`}>{(user?.plan || 'free').toUpperCase()} Plan</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── MOBILE BOTTOM SHEET (visible only on <sm screens) ── */}
      <AnimatePresence>
        {middlePanelOpen && (
          <motion.div
            key="mobile-sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className={`lg:hidden fixed bottom-16 inset-x-0 ${t.panel} border-t ${t.panelBorder} rounded-t-2xl shadow-2xl z-40 max-h-[60vh] flex flex-col`}>
            {/* Drag handle */}
            <div className="flex items-center justify-center pt-2 pb-1 flex-shrink-0">
              <div className="w-12 h-1.5 rounded-full bg-gray-300 dark:bg-gray-600" />
            </div>
            {/* Header w/ close */}
            <div className={`flex items-center justify-between px-4 py-2 border-b ${t.panelBorder} flex-shrink-0`}>
              <h3 className={`text-sm font-bold ${t.text} capitalize`}>
                {TOOLS.find(tl => tl.id === activeTool)?.label || activeTool}
              </h3>
              <button onClick={() => setMiddlePanelOpen(false)} className={`p-1.5 rounded-lg ${t.btnIcon}`}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto p-3">
              {renderToolPanel({
                activeTool, theme, t, templates, loadingTemplates, loadTemplate,
                addText, addTextPreset, addShape, addImageElement, setBackground, assets, loadingAssets,
                elementCategory, setElementCategory, BUILTIN_STICKERS, BUILTIN_SHAPES,
                BUILTIN_BACKGROUNDS, TEXT_GRADIENTS, DEFAULT_FONTS, TEXT_PRESETS, elements, selectedEl,
                selectedId, setSelectedId, commitElement, deleteElement, pushHistory, setElements, user,
                CANVAS_W, CANVAS_H,
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    {/* ── MOBILE BOTTOM TAB BAR — PixelLab-style: bigger icons, fixed-width
         items, smooth horizontal scroll (no flex-1 so they overflow instead of
         squishing), and safe-area padding so it clears the iOS home indicator. ── */}
      <div
        className={`lg:hidden flex-shrink-0 ${t.sidebarBg} border-t ${t.sidebarBorder} flex overflow-x-auto scrollbar-hide z-30`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {TOOLS.map(tool => {
          const active = activeTool === tool.id && middlePanelOpen;
          return (
            <button key={tool.id}
              onClick={() => {
                if (activeTool === tool.id) setMiddlePanelOpen(v => !v);
                else { setActiveTool(tool.id); setMiddlePanelOpen(true); }
              }}
              className={`flex-shrink-0 w-[78px] flex flex-col items-center justify-center gap-1 py-3 transition-colors border-t-2 ${active ? `${t.activeBg} ${t.activeText} border-indigo-500` : `${t.textMuted} border-transparent`}`}>
              <tool.icon className="w-6 h-6" />
              <span className="text-[10px] font-semibold leading-tight whitespace-nowrap">{tool.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence>
        {showPublish && (
          <Modal onClose={() => setShowPublish(false)} title="Publish template" theme={theme}>
            <div className="p-5 space-y-4">
              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${t.text}`}>Template title</label>
                <input type="text" value={docTitle} onChange={e => setDocTitle(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm outline-none ${t.input} focus:border-indigo-400`} />
              </div>
              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${t.text}`}>Category</label>
                <select value={docCategory} onChange={e => setDocCategory(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm outline-none ${t.input} focus:border-indigo-400`}>
                  <option value="">Select a category</option>
                  {CATEGORIES.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.label}</option>
                  ))}
                </select>
              </div>
              <label className={`flex items-center justify-between p-3 rounded-lg border ${t.panelBorder} cursor-pointer ${t.hover}`}>
                <div><p className={`text-sm font-semibold ${t.text}`}>Premium template</p>
                  <p className={`text-xs ${t.textMuted} mt-0.5`}>Only PRO users</p></div>
                <input type="checkbox" checked={docIsPro} onChange={e => setDocIsPro(e.target.checked)} className="w-4 h-4 accent-indigo-500" />
              </label>
            </div>
            <div className={`px-5 py-4 border-t ${t.panelBorder} flex justify-end gap-2`}>
              <button onClick={() => handleSave(false)} disabled={saving} className={`px-4 py-2 text-sm font-medium rounded-lg ${t.btn} disabled:opacity-50`}>Save draft</button>
              <button onClick={() => handleSave(true)} disabled={saving}
                className="flex items-center gap-1.5 text-white font-semibold px-5 py-2 rounded-lg text-sm disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}>
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                {saving ? 'Publishing…' : 'Publish to public'}
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDownload && (
          <ExportModal
            theme={theme}
            t={t}
            user={user}
            templateId={templateId}
            defaultName={docTitle}
            canvasW={CANVAS_W}
            canvasH={CANVAS_H}
            isAdmin={isAdmin && isAdminMode}
            onClose={() => setShowDownload(false)}
            onConfirm={async (opts) => {
              setShowDownload(false);
              await performDownload(opts.format, opts.quality, opts.fileName, opts.deductCredits);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── Shared tool-panel content (used by both desktop sidebar + mobile bottom sheet) ─── */
function renderToolPanel(p: any) {
  const { activeTool, theme, t, templates, loadingTemplates, loadTemplate,
    addText, addTextPreset, addShape, addImageElement, setBackground, assets, loadingAssets,
    elementCategory, setElementCategory, BUILTIN_STICKERS, BUILTIN_SHAPES,
    BUILTIN_BACKGROUNDS, TEXT_GRADIENTS, DEFAULT_FONTS, TEXT_PRESETS, elements, selectedEl,
    selectedId, setSelectedId, commitElement, deleteElement, pushHistory, setElements, user,
    CANVAS_W = 1280, CANVAS_H = 720,
  } = p;

  return (
    <>
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input type="text" placeholder="Search…"
          className={`w-full pl-9 pr-3 py-2 border rounded-lg text-xs outline-none ${t.input} focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100`} />
      </div>

      {activeTool === 'templates' && (
        loadingTemplates ? (
          <div className="space-y-2">{Array.from({ length: 4 }).map((_: any, i: number) => (
            <div key={i} className={`aspect-video rounded-lg ${theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-100'} animate-pulse`} />
          ))}</div>
        ) : templates.length === 0 ? (
          <div className={`text-center py-12 ${t.textMuted}`}>
            <ImageIcon className="w-8 h-8 mx-auto mb-2 opacity-40" /><p className="text-xs">No templates yet</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
            {templates.map((tmpl: Template) => (
              <button key={tmpl.id} onClick={() => loadTemplate(tmpl)}
                className={`block w-full text-left rounded-lg overflow-hidden border ${t.panelBorder} hover:border-indigo-400 transition-all`}>
                <div className={`aspect-video relative ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-gray-100'}`}>
                  {tmpl.thumbnail ? <img src={tmpl.thumbnail} className="w-full h-full object-cover" alt="" />
                    : <div className="w-full h-full flex items-center justify-center text-gray-400"><ImageIcon className="w-6 h-6" /></div>}
                  {tmpl.isPro && <span className="absolute top-1.5 right-1.5 bg-amber-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">PRO</span>}
                  {tmpl.published === false && <span className="absolute top-1.5 left-1.5 bg-gray-800/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">DRAFT</span>}
                </div>
                <div className={`px-2 py-1.5 ${theme === 'dark' ? 'bg-[#1e293b]' : 'bg-white'}`}>
                  <p className={`text-xs font-semibold truncate ${t.text}`}>{tmpl.title}</p>
                </div>
              </button>
            ))}
          </div>
        )
      )}

      {activeTool === 'text' && <TextTab t={t} theme={theme}
        addText={p.addText} addTextPreset={p.addTextPreset}
        selectedEl={p.selectedEl} commitElement={p.commitElement}
        TEXT_PRESETS={p.TEXT_PRESETS} DEFAULT_FONTS={p.DEFAULT_FONTS} />}

      {activeTool === 'upload' && <UploadTab t={t} theme={theme} user={p.user} addImageElement={addImageElement} />}

      {activeTool === 'ai' && <AITab t={t} theme={theme} user={p.user} addImageElement={addImageElement} />}

      {activeTool === 'png' && (
        <div className="space-y-3">
          <div>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted} mb-2`}>Popular Stickers</p>
            <div className="grid grid-cols-4 lg:grid-cols-3 gap-2">
              {BUILTIN_STICKERS.map((s: any) => (
                <button key={s.id} onClick={() => addImageElement(s.src)} title={s.label}
                  className={`aspect-square p-2 rounded-lg border ${t.panelBorder} hover:border-indigo-400 hover:shadow ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'}`}>
                  <img src={s.src} alt={s.label} className="w-full h-full object-contain" />
                </button>
              ))}
            </div>
          </div>
          {(assets.png || []).length > 0 && (
            <div>
              <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted} mb-2 mt-4`}>More Icons</p>
              <AssetGrid items={assets.png} loading={loadingAssets.png} onClick={addImageElement}
                emptyIcon={ImageIcon} emptyText="" theme={theme} t={t} />
            </div>
          )}
        </div>
      )}

      {activeTool === 'elements' && (
        <ElementsTab
          t={t} theme={theme}
          BUILTIN_SHAPES={BUILTIN_SHAPES}
          BUILTIN_BACKGROUNDS={BUILTIN_BACKGROUNDS}
          assets={assets}
          addShape={addShape}
          addImageElement={addImageElement}
          setBackground={setBackground}
          elements={elements}
          setElements={setElements}
          pushHistory={pushHistory}
          setSelectedId={setSelectedId}
          CANVAS_W={CANVAS_W}
          CANVAS_H={CANVAS_H}
        />
      )}

      {activeTool === '3dfonts' && (
        <div className="space-y-3">
          <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted}`}>Gradient Fonts</p>
          <p className={`text-[10px] ${t.textMuted}`}>Add text, then click a gradient to apply</p>
          <div className="grid grid-cols-3 lg:grid-cols-2 gap-2">
            {TEXT_GRADIENTS.map((g: any) => (
              <button key={g.name}
                onClick={() => {
                  if (selectedEl?.type === 'text') {
                    commitElement(selectedEl.id, { gradient: g.colors });
                    toast.success(`Applied ${g.name}`);
                  } else {
                    const newEl: CanvasElement = {
                      id: `el-${Date.now()}`, type: 'text',
                      x: 320, y: 280, width: 640, height: 120,
                      text: g.name.toUpperCase(), fontSize: 120,
                      fontFamily: 'Impact, "Arial Black", sans-serif',
                      fontWeight: 900, gradient: g.colors,
                    };
                    const updated = [...elements, newEl];
                    setElements(updated); pushHistory(updated); setSelectedId(newEl.id);
                  }
                }}
                className={`rounded-lg border ${t.panelBorder} hover:border-indigo-400 p-3 ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'}`}>
                <p className="text-xl font-black"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${g.colors.join(', ')})`,
                    WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text', color: 'transparent',
                  }}>Aa</p>
                <p className={`text-[9px] mt-1 ${t.textMuted}`}>{g.name}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTool === 'layers' && (
        <div className="space-y-1">
          {elements.length === 0 ? (
            <div className={`text-center py-12 ${t.textMuted}`}><Layers className="w-8 h-8 mx-auto mb-2 opacity-40" /><p className="text-xs">No layers yet</p></div>
          ) : elements.slice().reverse().map((el: CanvasElement) => {
            const IconC = el.type === 'text' ? Type : el.type === 'image' ? ImageIcon : Shapes;
            const isVis = el.visible !== false;
            return (
              <div key={el.id} className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs ${selectedId === el.id ? `${t.activeBg} ${t.activeText}` : `${t.text} ${t.hover}`}`}>
                <button onClick={() => setSelectedId(el.id)} className="flex items-center gap-2 flex-1 min-w-0 text-left">
                  <IconC className="w-3.5 h-3.5 opacity-60 flex-shrink-0" />
                  <span className="flex-1 truncate">{el.text || el.shape || `${el.type} ${el.id.slice(-4)}`}</span>
                </button>
                {el.locked && <Lock className="w-3 h-3 text-amber-500" />}
                <button onClick={e => { e.stopPropagation(); commitElement(el.id, { visible: !isVis }); }} className="p-0.5 opacity-60 hover:opacity-100">
                  {isVis ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button onClick={e => { e.stopPropagation(); deleteElement(el.id); }} className="p-0.5 opacity-60 hover:opacity-100 hover:text-red-500">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ─── ColorPicker (Solid + Linear tabs) ─── */
function ColorPicker({ el, t, theme, onClose, onColor, onGradient, onGradientAngle }: any) {
  const PALETTE = [
    '#fef08a', '#86efac', '#fde047', '#14532d', '#92400e', '#84cc16', '#365314', '#a855f7',
    '#a855f7', '#3b82f6', '#5eead4', '#bef264', '#000000', '#1f2937', '#9ca3af', '#ffffff',
  ];
  const initialMode: 'solid' | 'linear' = el.type === 'text' && el.gradient && el.gradient.length >= 2 ? 'linear' : 'solid';
  const [mode, setMode] = useState<'solid' | 'linear'>(initialMode);
  const [gradColors, setGradColors] = useState<string[]>(el.gradient && el.gradient.length >= 2 ? el.gradient : ['#34d399', '#facc15']);
  const [gradAngle, setGradAngle] = useState<number>(el.gradientAngle ?? 90);
  const [activeStop, setActiveStop] = useState<0 | 1>(0);
  const isText = el.type === 'text';
  const currentSolid = el.color || el.fill || '#10b981';

  const applyGradient = (cols: string[], angle: number) => {
    onGradient(cols); onGradientAngle?.(angle);
  };
  const setStop = (i: 0 | 1, c: string) => {
    const next: string[] = [...gradColors]; next[i] = c;
    setGradColors(next); applyGradient(next, gradAngle);
  };

  return (
    <div className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-2xl shadow-2xl w-72 z-50 overflow-hidden`}>
      <div className="flex border-b border-gray-200 dark:border-[#334155]">
        <button onClick={() => setMode('solid')}
          className={`flex-1 py-3 text-sm font-medium relative ${mode === 'solid' ? `${t.text}` : t.textMuted}`}>
          Solid {mode === 'solid' && <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-indigo-500" />}
        </button>
        {isText && (
          <button onClick={() => { setMode('linear'); if (!el.gradient) applyGradient(gradColors, gradAngle); }}
            className={`flex-1 py-3 text-sm font-medium relative ${mode === 'linear' ? `${t.text}` : t.textMuted}`}>
            Linear {mode === 'linear' && <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 bg-indigo-500" />}
          </button>
        )}
      </div>

      <div className="p-4 space-y-3">
        {mode === 'linear' && isText && (
          <>
            <div className="flex items-center gap-3">
              <button onClick={() => setActiveStop(0)}
                className={`w-14 h-14 rounded-lg border-4 ${activeStop === 0 ? 'border-indigo-500' : 'border-gray-200'}`}
                style={{ background: gradColors[0] }} />
              <button onClick={() => setActiveStop(1)}
                className={`w-14 h-14 rounded-lg border-4 ${activeStop === 1 ? 'border-indigo-500' : 'border-gray-200'}`}
                style={{ background: gradColors[1] }} />
            </div>
            <div className="h-3 rounded-full" style={{ background: `linear-gradient(${gradAngle}deg, ${gradColors[0]}, ${gradColors[1]})` }} />
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className={`text-xs font-medium ${t.text}`}>Angle</span>
                <input type="number" value={gradAngle} min="0" max="360"
                  onChange={e => { const a = Math.max(0, Math.min(360, +e.target.value || 0)); setGradAngle(a); applyGradient(gradColors, a); }}
                  className={`w-16 px-2 py-1 border rounded text-xs text-right outline-none ${t.input} focus:border-indigo-400`} />
              </div>
              <input type="range" min="0" max="360" value={gradAngle}
                onChange={e => { const a = +e.target.value; setGradAngle(a); applyGradient(gradColors, a); }}
                className="w-full accent-indigo-500" />
            </div>
            <ColorSpectrum value={gradColors[activeStop]} onChange={(c: string) => setStop(activeStop, c)} theme={theme} t={t} />
            <PalettePicker palette={PALETTE} onPick={(c: string) => setStop(activeStop, c)} />
          </>
        )}

        {mode === 'solid' && (
          <>
            <ColorSpectrum value={currentSolid} onChange={(c: string) => onColor(c)} theme={theme} t={t} />
            <PalettePicker palette={PALETTE} onPick={(c: string) => onColor(c)} />
          </>
        )}
      </div>
    </div>
  );
}

function ColorSpectrum({ value, onChange, theme, t }: any) {
  const inpCls = `w-full px-2 py-1 border rounded text-xs text-center outline-none ${t.input} focus:border-indigo-400`;
  const hexToRgb = (h: string) => {
    const m = h.replace('#', '').match(/.{2}/g);
    if (!m) return { r: 0, g: 0, b: 0 };
    return { r: parseInt(m[0], 16), g: parseInt(m[1], 16), b: parseInt(m[2], 16) };
  };
  const rgb = hexToRgb(value);
  return (
    <div className="space-y-2">
      <div className="relative h-32 rounded overflow-hidden border border-gray-200"
        style={{
          backgroundImage: `linear-gradient(to top, #000, transparent),linear-gradient(to right, #fff, transparent),linear-gradient(to right, ${value})`,
          backgroundColor: value,
        }} />
      <div className="flex items-center gap-2">
        <div className="flex-1 h-4 rounded-full relative" style={{ background: 'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)' }}>
          <input type="color" value={value} onChange={e => onChange(e.target.value)} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
        </div>
        <div className="w-8 h-8 rounded border-2 border-gray-200" style={{ background: value }} />
      </div>
      <div className="grid grid-cols-4 gap-2">
        <div>
          <input type="text" value={value.replace('#', '').toUpperCase()}
            onChange={e => { const v = '#' + e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6); if (v.length === 7) onChange(v); }}
            className={inpCls} />
          <p className={`text-[10px] text-center mt-0.5 ${t.textMuted}`}>Hex</p>
        </div>
        {(['r', 'g', 'b'] as const).map(c => (
          <div key={c}>
            <input type="number" value={rgb[c]} min="0" max="255"
              onChange={e => {
                const v = Math.max(0, Math.min(255, +e.target.value || 0));
                const nr = { ...rgb, [c]: v };
                const hex = '#' + ['r', 'g', 'b'].map(k => nr[k as 'r'].toString(16).padStart(2, '0')).join('');
                onChange(hex);
              }}
              className={inpCls} />
            <p className={`text-[10px] text-center mt-0.5 ${t.textMuted}`}>{c.toUpperCase()}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function PalettePicker({ palette, onPick }: any) {
  return (
    <div className="grid grid-cols-8 gap-1.5">
      {palette.map((c: string, i: number) => (
        <button key={`${c}-${i}`} onClick={() => onPick(c)}
          className="w-full aspect-square rounded border border-gray-200 hover:scale-110 transition-transform"
          style={{ background: c }} title={c} />
      ))}
    </div>
  );
}

/* ─── CanvasElementView with drag/resize/rotate/crop ─── */
function CanvasElementView({ el, zoom, selected, cropMode, onSelect, onChange, onChangeCommit, canvasW, canvasH }: any) {
  const [editingText, setEditingText] = useState(false);
  const elRef = useRef(el);
  const zoomRef = useRef(zoom);
  const onChangeRef = useRef(onChange);
  const onChangeCommitRef = useRef(onChangeCommit);
  const canvasWRef = useRef(canvasW);
  const canvasHRef = useRef(canvasH);
  const elDomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    elRef.current = el; zoomRef.current = zoom;
    onChangeRef.current = onChange; onChangeCommitRef.current = onChangeCommit;
    canvasWRef.current = canvasW; canvasHRef.current = canvasH;
  }, [el, zoom, onChange, onChangeCommit, canvasW, canvasH]);

  const interactionRef = useRef<any>(null);

  const beginDrag = (e: React.MouseEvent | React.TouchEvent) => {
    if (el.locked || cropMode || editingText) return;
    e.stopPropagation();
    onSelect();
    const point: any = 'touches' in e ? (e as any).touches[0] : e;
    interactionRef.current = {
      mode: 'drag', startX: point.clientX, startY: point.clientY, origX: el.x, origY: el.y,
    };
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerEnd);
    window.addEventListener('touchmove', onPointerMove, { passive: false });
    window.addEventListener('touchend', onPointerEnd);
  };

  /* Get clientX/Y from either a mouse or touch event */
  const getPoint = (e: any): { clientX: number; clientY: number } => {
    if (e.touches && e.touches[0]) return { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY };
    if (e.changedTouches && e.changedTouches[0]) return { clientX: e.changedTouches[0].clientX, clientY: e.changedTouches[0].clientY };
    return { clientX: e.clientX, clientY: e.clientY };
  };

  const attachMoveEnd = () => {
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerEnd);
    window.addEventListener('touchmove', onPointerMove, { passive: false });
    window.addEventListener('touchend', onPointerEnd);
    window.addEventListener('touchcancel', onPointerEnd);
  };

  const beginResize = (e: React.MouseEvent | React.TouchEvent, handle: string) => {
    if (el.locked || cropMode) return;
    e.stopPropagation(); e.preventDefault();
    const cur = elRef.current;
    const pt = getPoint(e.nativeEvent);
    interactionRef.current = {
      mode: 'resize', handle,
      startX: pt.clientX, startY: pt.clientY,
      origX: cur.x, origY: cur.y, origW: cur.width, origH: cur.height,
      origFontSize: cur.fontSize || 48,
    };
    attachMoveEnd();
  };

  /* Rotation handle drag — uses element's screen center as pivot */
  const beginRotate = (e: React.MouseEvent | React.TouchEvent) => {
    if (el.locked || cropMode) return;
    e.stopPropagation(); e.preventDefault();
    const node = elDomRef.current; if (!node) return;
    const r = node.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const cur = elRef.current;
    const pt = getPoint(e.nativeEvent);
    const mouseAngle = Math.atan2(pt.clientY - cy, pt.clientX - cx) * 180 / Math.PI;
    interactionRef.current = {
      mode: 'rotate', cx, cy,
      startMouseAngle: mouseAngle,
      origRotation: cur.rotation || 0,
    };
    attachMoveEnd();
  };

  const beginCrop = (e: React.MouseEvent | React.TouchEvent, handle: string) => {
    e.stopPropagation(); e.preventDefault();
    const cur = elRef.current;
    const pt = getPoint(e.nativeEvent);
    interactionRef.current = {
      mode: 'crop', handle, startX: pt.clientX, startY: pt.clientY,
      cropX: cur.cropX ?? 0, cropY: cur.cropY ?? 0,
      cropW: cur.cropW ?? 1, cropH: cur.cropH ?? 1,
      boxW: cur.width, boxH: cur.height,
    };
    attachMoveEnd();
  };

  const onPointerMove = (e: any) => {
    const ix = interactionRef.current;
    if (!ix) return;
    e.preventDefault?.();
    const p = e.touches ? e.touches[0] : e;
    const z = zoomRef.current;

    if (ix.mode === 'drag') {
      const dx = (p.clientX - ix.startX) / z;
      const dy = (p.clientY - ix.startY) / z;
      let nx = ix.origX + dx;
      let ny = ix.origY + dy;
      // Allow intentional bleed past the frame (the canvas now clips it exactly
      // like the export), but never let the element get dragged fully out —
      // always keep a visible sliver on-canvas so it can't get lost.
      const cw = canvasWRef.current, ch = canvasHRef.current;
      if (cw && ch) {
        const cur = elRef.current;
        const keepX = Math.min(cur.width, Math.max(40, cur.width * 0.15));
        const keepY = Math.min(cur.height, Math.max(40, cur.height * 0.15));
        nx = Math.min(cw - keepX, Math.max(-(cur.width - keepX), nx));
        ny = Math.min(ch - keepY, Math.max(-(cur.height - keepY), ny));
      }
      onChangeRef.current({ x: Math.round(nx), y: Math.round(ny) });
      return;
    }

    if (ix.mode === 'resize') {
      const dx = (p.clientX - ix.startX) / z;
      const dy = (p.clientY - ix.startY) / z;
      let x = ix.origX, y = ix.origY, w = ix.origW, h = ix.origH;
      const H = ix.handle;
      if (H.includes('e')) w = Math.max(20, ix.origW + dx);
      if (H.includes('w')) { const nw = Math.max(20, ix.origW - dx); x = ix.origX + (ix.origW - nw); w = nw; }
      if (H.includes('s')) h = Math.max(20, ix.origH + dy);
      if (H.includes('n')) { const nh = Math.max(20, ix.origH - dy); y = ix.origY + (ix.origH - nh); h = nh; }
      const patch: any = { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) };
      const cur = elRef.current;
      if (cur.type === 'text' && H.length === 2) {
        const scale = Math.min(w / ix.origW, h / ix.origH);
        patch.fontSize = Math.max(8, Math.round(ix.origFontSize * scale));
      }
      onChangeRef.current(patch);
      return;
    }

    if (ix.mode === 'rotate') {
      const angle = Math.atan2(p.clientY - ix.cy, p.clientX - ix.cx) * 180 / Math.PI;
      const delta = angle - ix.startMouseAngle;
      let next = ix.origRotation + delta;
      // Snap to 15° increments when shift held — simple cleanup
      if (e.shiftKey) next = Math.round(next / 15) * 15;
      onChangeRef.current({ rotation: Math.round(next) });
      return;
    }

    if (ix.mode === 'crop') {
      const z2 = zoomRef.current;
      const dx = (p.clientX - ix.startX) / (ix.boxW * z2);
      const dy = (p.clientY - ix.startY) / (ix.boxH * z2);
      let cx = ix.cropX, cy = ix.cropY, cw = ix.cropW, ch = ix.cropH;
      const H = ix.handle;
      if (H.includes('e')) cw = Math.max(0.05, Math.min(1 - cx, ix.cropW + dx));
      if (H.includes('w')) { const nw = Math.max(0.05, Math.min(ix.cropX + ix.cropW, ix.cropW - dx)); cx = ix.cropX + ix.cropW - nw; cw = nw; }
      if (H.includes('s')) ch = Math.max(0.05, Math.min(1 - cy, ix.cropH + dy));
      if (H.includes('n')) { const nh = Math.max(0.05, Math.min(ix.cropY + ix.cropH, ix.cropH - dy)); cy = ix.cropY + ix.cropH - nh; ch = nh; }
      onChangeRef.current({ cropX: cx, cropY: cy, cropW: cw, cropH: ch });
    }
  };

  const onPointerEnd = () => {
    if (!interactionRef.current) return;
    interactionRef.current = null;
    onChangeCommitRef.current({});
    window.removeEventListener('mousemove', onPointerMove);
    window.removeEventListener('mouseup', onPointerEnd);
    window.removeEventListener('touchmove', onPointerMove);
    window.removeEventListener('touchend', onPointerEnd);
  };

  useEffect(() => () => {
    window.removeEventListener('mousemove', onPointerMove);
    window.removeEventListener('mouseup', onPointerEnd);
    window.removeEventListener('touchmove', onPointerMove);
    window.removeEventListener('touchend', onPointerEnd);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (el.visible === false) return null;

  const handles = ['nw','n','ne','e','se','s','sw','w'];
  const handleCursors: Record<string,string> = { nw:'nwse-resize', n:'ns-resize', ne:'nesw-resize', e:'ew-resize', se:'nwse-resize', s:'ns-resize', sw:'nesw-resize', w:'ew-resize' };
  const handlePos: Record<string, React.CSSProperties> = {
    nw:{top:-6,left:-6}, n:{top:-6,left:'50%',transform:'translateX(-50%)'}, ne:{top:-6,right:-6},
    e:{top:'50%',right:-6,transform:'translateY(-50%)'}, se:{bottom:-6,right:-6},
    s:{bottom:-6,left:'50%',transform:'translateX(-50%)'}, sw:{bottom:-6,left:-6},
    w:{top:'50%',left:-6,transform:'translateY(-50%)'},
  };

  /* CRITICAL: this text style must match renderCanvasToDataUrl exactly.
     - Same line-height (1.1)
     - Use display:block + padding:0 + margin:0 so first line top aligns with box top.
     - The on-screen <p> uses padding:0, the canvas renderer offsets by 0.82*size from box top.
       Both produce baseline at y ≈ box_top + size * (line-height + ascent_factor)/scale */
  const textStyle: React.CSSProperties = {
    fontSize: `${(el.fontSize || 48) * zoom}px`,
    fontFamily: el.fontFamily || 'Plus Jakarta Sans',
    fontWeight: el.fontWeight ?? 700,
    fontStyle: el.italic ? 'italic' : 'normal',
    textDecoration: [el.underline ? 'underline' : '', el.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ') || 'none',
    lineHeight: el.lineHeight ?? TEXT_LINE_HEIGHT,
    textAlign: el.textAlign || 'left',
    letterSpacing: el.letterSpacing != null ? `${el.letterSpacing * zoom}px` : undefined,
    textTransform: el.textTransform,
    textShadow: el.textShadow,
    whiteSpace: 'pre-wrap', wordBreak: 'break-word',
    padding: 0, margin: 0,
  };
  if (el.gradient && el.gradient.length >= 2 && el.type === 'text') {
    const angle = el.gradientAngle ?? 135;
    textStyle.backgroundImage = `linear-gradient(${angle}deg, ${el.gradient.join(', ')})`;
    textStyle.backgroundColor = 'transparent';
    textStyle.WebkitBackgroundClip = 'text';
    (textStyle as any).backgroundClip = 'text';
    textStyle.WebkitTextFillColor = 'transparent';
    textStyle.color = 'transparent';
  } else {
    textStyle.color = el.color || '#ffffff';
  }

  const renderImage = () => {
    if (!el.src) return null;

    // Build CSS filter string from effect preset + per-knob adjustments
    const filterParts: string[] = [];
    if (el.effect === 'grayscale') filterParts.push('grayscale(100%)');
    else if (el.effect === 'sepia') filterParts.push('sepia(80%)');
    else if (el.effect === 'cold')  filterParts.push('hue-rotate(180deg) saturate(110%)');
    else if (el.effect === 'natural') filterParts.push('contrast(105%) saturate(105%)');
    else if (el.effect === 'warm')  filterParts.push('sepia(30%) saturate(140%)');
    if (el.blur)        filterParts.push(`blur(${el.blur}px)`);
    if (el.brightness)  filterParts.push(`brightness(${100 + el.brightness}%)`);
    if (el.contrast)    filterParts.push(`contrast(${100 + el.contrast}%)`);
    if (el.saturation)  filterParts.push(`saturate(${100 + el.saturation}%)`);
    if (el.temperature) filterParts.push(`hue-rotate(${el.temperature * 0.3}deg) sepia(${Math.max(0, el.temperature) * 0.3}%)`);
    // Face/skin editing
    if (el.smoothness)  filterParts.push(`blur(${el.smoothness * 0.04}px) brightness(${100 + el.smoothness * 0.15}%)`);
    if (el.sharpness && el.sharpness > 0)  filterParts.push(`contrast(${100 + el.sharpness * 1.2}%) saturate(${100 + el.sharpness * 0.3}%)`);
    if (el.sharpness && el.sharpness < 0)  filterParts.push(`blur(${Math.abs(el.sharpness) * 0.03}px)`);
    if (el.skinTone)    filterParts.push(`sepia(${Math.max(0, el.skinTone) * 0.5}%) hue-rotate(${el.skinTone * 0.2}deg)`);
    const cssFilter = filterParts.join(' ') || undefined;

    /* Mask rendering uses an SVG <clipPath> with objectBoundingBox units (0..1).
       Each shape path in BUILTIN_MASKS is in a 100x100 viewBox, so we divide
       all coords by 100 when emitting them into the clipPath. This:
       - Works for curved shapes (circles, arches, cloud) — regex-based path
         scaling broke for arc commands that have non-coordinate parameters.
       - Scales perfectly with the image at any size, including downloads. */
    const maskId = el.mask ? `mask-${el.id}` : '';
    const maskShape = el.mask ? BUILTIN_MASKS.find(x => x.id === el.mask) : null;
    const normalizedMaskPath = maskShape
      ? maskShape.path.replace(/-?\d*\.?\d+/g, (() => {
          // Convert "50" → "0.5" etc — same alternation rule as before but
          // safer because objectBoundingBox doesn't care about command params:
          // only coordinate-pair numbers need to be in 0..1 range.
          return (n: string) => (parseFloat(n) / 100).toFixed(4);
        })())
      : '';

    const wrapperStyle: React.CSSProperties = {
      borderRadius: el.cornerRadius && !el.mask ? `${el.cornerRadius}%` : undefined,
      overflow: 'hidden',
      border: el.borderWidth && !el.mask ? `${el.borderWidth}px solid ${el.borderColor || '#ffffff'}` : undefined,
      filter: el.dropShadow ? 'drop-shadow(0 4px 12px rgba(0,0,0,0.3))' : undefined,
      clipPath: el.mask ? `url(#${maskId})` : undefined,
    };

    if (cropMode) {
      const cropPct = `${(el.cropY ?? 0) * 100}% ${(1 - (el.cropX ?? 0) - (el.cropW ?? 1)) * 100}% ${(1 - (el.cropY ?? 0) - (el.cropH ?? 1)) * 100}% ${(el.cropX ?? 0) * 100}%`;
      const cropLeft   = (el.cropX ?? 0) * 100;
      const cropTop    = (el.cropY ?? 0) * 100;
      const cropRight  = cropLeft + ((el.cropW ?? 1) * 100);
      const cropBottom = cropTop  + ((el.cropH ?? 1) * 100);
      return (
        <div className="w-full h-full relative overflow-hidden" style={{ pointerEvents: 'none' }}>
          {/* Darkened/dimmed full image — shows what gets cropped out */}
          <img src={el.src} alt="" draggable={false}
            className="absolute inset-0 w-full h-full"
            style={{ objectFit: 'fill', opacity: 0.32, filter: 'brightness(0.6)' }} />
          {/* Bright clipped image — shows the kept portion */}
          <img src={el.src} alt="" draggable={false}
            className="absolute inset-0 w-full h-full"
            style={{ objectFit: 'fill', clipPath: `inset(${cropPct})` }} />
          {/* Rule-of-thirds grid lines inside the crop area for composition help */}
          <div className="absolute pointer-events-none"
            style={{
              left:  `${cropLeft}%`, top: `${cropTop}%`,
              width: `${(el.cropW ?? 1) * 100}%`, height: `${(el.cropH ?? 1) * 100}%`,
              border: '2px solid #f59e0b',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.4) inset',
            }}>
            {/* Vertical thirds */}
            <div className="absolute top-0 bottom-0" style={{ left: '33.333%', width: 1, background: 'rgba(255,255,255,0.4)' }} />
            <div className="absolute top-0 bottom-0" style={{ left: '66.666%', width: 1, background: 'rgba(255,255,255,0.4)' }} />
            {/* Horizontal thirds */}
            <div className="absolute left-0 right-0" style={{ top: '33.333%', height: 1, background: 'rgba(255,255,255,0.4)' }} />
            <div className="absolute left-0 right-0" style={{ top: '66.666%', height: 1, background: 'rgba(255,255,255,0.4)' }} />
          </div>
          {/* Dimension label */}
          <div className="absolute bg-black/70 text-white text-[10px] font-bold px-2 py-0.5 rounded pointer-events-none"
            style={{ left: `${cropLeft}%`, top: `calc(${cropBottom}% + 6px)` }}>
            {Math.round((el.cropW ?? 1) * el.width)} × {Math.round((el.cropH ?? 1) * el.height)} px
          </div>
        </div>
      );
    }
    const cropX = (el.cropX ?? 0) * 100, cropY = (el.cropY ?? 0) * 100;
    const cropW = (el.cropW ?? 1) * 100, cropH = (el.cropH ?? 1) * 100;
    const scaleX = 100 / cropW, scaleY = 100 / cropH;
    return (
      <div className="w-full h-full overflow-hidden" style={wrapperStyle}>
        {/* Inline SVG defs for mask shape — uses objectBoundingBox so the path
           coordinates (now normalized 0..1) scale perfectly to any element size. */}
        {el.mask && normalizedMaskPath && (
          <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }}>
            <defs>
              <clipPath id={maskId} clipPathUnits="objectBoundingBox">
                <path d={normalizedMaskPath} />
              </clipPath>
            </defs>
          </svg>
        )}
        <img src={el.src} alt="" draggable={false}
          style={{
            display: 'block', width: `${scaleX * 100}%`, height: `${scaleY * 100}%`,
            objectFit: 'fill', marginLeft: `-${cropX * scaleX}%`, marginTop: `-${cropY * scaleY}%`,
            pointerEvents: 'none',
            filter: cssFilter,
          }} />
      </div>
    );
  };

  return (
    <div ref={elDomRef}
      onMouseDown={beginDrag} onTouchStart={beginDrag}
      onClick={e => { e.stopPropagation(); onSelect(); }}
      onDoubleClick={e => { if (el.type !== 'text' || el.locked) return; e.stopPropagation(); setEditingText(true); }}
      className="absolute touch-none"
      style={{
        left: `${el.x * zoom}px`, top: `${el.y * zoom}px`,
        width: `${el.width * zoom}px`, height: `${el.height * zoom}px`,
        opacity: el.opacity ?? 1, transform: `rotate(${el.rotation || 0}deg)`,
        cursor: el.locked ? 'not-allowed' : (cropMode ? 'default' : (editingText ? 'text' : 'move')),
        outline: selected ? (cropMode ? '2px dashed #f59e0b' : '2px solid #6366f1') : 'none',
        outlineOffset: 0,
      }}>

      {el.type === 'text' && (editingText ? (
        <textarea autoFocus value={el.text || ''} onChange={e => onChange({ text: e.target.value })}
          onBlur={() => { setEditingText(false); onChangeCommit({}); }}
          onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}
          className="w-full h-full bg-transparent border-0 outline-none resize-none"
          style={{ ...textStyle, caretColor: el.color || '#6366f1' }} />
      ) : (
        <p className="w-full h-full pointer-events-none" style={textStyle}>{el.text}</p>
      ))}

      {el.type === 'image' && renderImage()}

      {el.type === 'shape' && (
        <ShapeRender shape={el.shape || 'rect'} fill={el.fill || '#ffffff'} />
      )}

      {el.locked && (
        <div className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-amber-500 flex items-center justify-center shadow-md pointer-events-none">
          <Lock className="w-3 h-3 text-white" />
        </div>
      )}

      {selected && !el.locked && !editingText && !cropMode && (
        <>
          {/* 8 resize handles — larger touch target on mobile (20px) shrinks to 12px on desktop */}
          {handles.map(h => (
            <div key={h}
              onMouseDown={e => beginResize(e, h)}
              onTouchStart={e => beginResize(e, h)}
              className="absolute bg-white border-2 border-indigo-500 rounded-sm shadow-md hover:scale-125 transition-transform touch-none"
              style={{ ...handlePos[h], width: 'clamp(12px, 4vw, 18px)', height: 'clamp(12px, 4vw, 18px)', cursor: handleCursors[h], zIndex: 10 }} />
          ))}
          {/* Rotation handle — circle above the top center */}
          <div
            onMouseDown={beginRotate}
            onTouchStart={beginRotate}
            className="absolute bg-white border-2 border-indigo-500 rounded-full shadow-md flex items-center justify-center hover:scale-125 transition-transform touch-none"
            style={{
              top: -36, left: '50%', transform: 'translateX(-50%)',
              width: 'clamp(22px, 5vw, 26px)', height: 'clamp(22px, 5vw, 26px)', cursor: 'grab', zIndex: 11,
            }}
            title="Drag to rotate · hold Shift for 15° snap">
            <RotateCw className="w-3 h-3 text-indigo-500" />
          </div>
          {/* Connector line between top handle and rotation handle */}
          <div className="absolute pointer-events-none"
            style={{ top: -22, left: '50%', width: 2, height: 16, transform: 'translateX(-50%)', background: '#6366f1' }} />
        </>
      )}

      {cropMode && selected && handles.map(h => {
        const cropX = (el.cropX ?? 0) * 100;
        const cropY = (el.cropY ?? 0) * 100;
        const cropW = (el.cropW ?? 1) * 100;
        const cropH = (el.cropH ?? 1) * 100;
        const cropPos: React.CSSProperties = {};
        if (h.includes('w')) cropPos.left = `calc(${cropX}% - 6px)`;
        if (h.includes('e')) cropPos.left = `calc(${cropX + cropW}% - 6px)`;
        if (h.includes('n')) cropPos.top = `calc(${cropY}% - 6px)`;
        if (h.includes('s')) cropPos.top = `calc(${cropY + cropH}% - 6px)`;
        if (h === 'n' || h === 's') cropPos.left = `calc(${cropX + cropW / 2}% - 6px)`;
        if (h === 'e' || h === 'w') cropPos.top = `calc(${cropY + cropH / 2}% - 6px)`;
        return (
          <div key={`crop-${h}`}
            onMouseDown={e => beginCrop(e, h)}
            onTouchStart={e => beginCrop(e, h)}
            className="absolute bg-amber-400 border-2 border-white rounded-sm shadow touch-none"
            style={{ ...cropPos, width: 'clamp(14px, 4vw, 18px)', height: 'clamp(14px, 4vw, 18px)', cursor: handleCursors[h], zIndex: 11 }} />
        );
      })}

      {cropMode && selected && (
        <div className="absolute border-2 border-amber-400 pointer-events-none"
          style={{
            left: `${(el.cropX ?? 0) * 100}%`, top: `${(el.cropY ?? 0) * 100}%`,
            width: `${(el.cropW ?? 1) * 100}%`, height: `${(el.cropH ?? 1) * 100}%`, zIndex: 10,
          }} />
      )}
    </div>
  );
}

function ShapeRender({ shape, fill }: { shape: string; fill: string }) {
  const common = { width: '100%', height: '100%', preserveAspectRatio: 'none' as any };
  switch (shape) {
    case 'rect':      return <svg viewBox="0 0 100 100" {...common}><rect width="100" height="100" fill={fill} /></svg>;
    case 'rect-r':    return <svg viewBox="0 0 100 100" {...common}><rect width="100" height="100" rx="12" ry="12" fill={fill} /></svg>;
    case 'circle':    return <svg viewBox="0 0 100 100" {...common}><ellipse cx="50" cy="50" rx="50" ry="50" fill={fill} /></svg>;
    case 'triangle':  return <svg viewBox="0 0 100 100" {...common}><polygon points="50,0 100,100 0,100" fill={fill} /></svg>;
    case 'line-h':    return <svg viewBox="0 0 100 20" {...common}><rect y="6" width="100" height="8" fill={fill} /></svg>;
    case 'arrow-r':   return <svg viewBox="0 0 100 100" {...common}><polygon points="0,30 65,30 65,0 100,50 65,100 65,70 0,70" fill={fill} /></svg>;
    case 'star':      return <svg viewBox="0 0 100 100" {...common}><polygon points="50,5 61,38 95,38 67,58 78,92 50,72 22,92 33,58 5,38 39,38" fill={fill} /></svg>;
    case 'badge':     return <svg viewBox="0 0 100 100" {...common}><polygon points="0,0 100,0 90,50 100,100 0,100 10,50" fill={fill} /></svg>;
    default:          return <div className="w-full h-full" style={{ background: fill }} />;
  }
}

function AssetGrid({ items, loading, onClick, emptyIcon: EI, emptyText, emptyHint, theme, t }: any) {
  if (loading) return <div className="grid grid-cols-2 gap-2">{Array.from({length:6}).map((_,i)=><div key={i} className={`aspect-square rounded-lg ${theme==='dark'?'bg-[#334155]':'bg-gray-100'} animate-pulse`}/>)}</div>;
  if (!items.length && emptyText) return <div className={`text-center py-12 ${t.textMuted}`}><EI className="w-8 h-8 mx-auto mb-2 opacity-40"/><p className="text-xs font-medium">{emptyText}</p>{emptyHint&&<p className="text-[10px] mt-1 opacity-70">{emptyHint}</p>}</div>;
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((item:any)=>(
        <button key={item.id} onClick={()=>onClick(item.url||item.thumbnail)}
          className={`group relative aspect-square rounded-lg overflow-hidden border ${t.panelBorder} hover:border-indigo-400 ${theme==='dark'?'bg-[#0f172a]':'bg-white'}`}
          title={item.title||''}>
          {(item.url||item.thumbnail) ? <img src={item.url||item.thumbnail} alt="" className="w-full h-full object-contain p-2" />
            : <div className="w-full h-full flex items-center justify-center text-gray-400"><EI className="w-6 h-6"/></div>}
        </button>
      ))}
    </div>
  );
}

function Modal({ title, onClose, children, theme }: any) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:0.96}}
        className={`relative ${theme==='dark'?'bg-[#1e293b] border-[#334155]':'bg-white border-gray-200'} border rounded-xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto`}
        onClick={e=>e.stopPropagation()}>
        <div className={`px-5 py-4 border-b ${theme==='dark'?'border-[#334155]':'border-gray-100'} flex items-center justify-between`}>
          <h3 className={`font-bold ${theme==='dark'?'text-gray-100':'text-gray-900'}`}>{title}</h3>
          <button onClick={onClose} className={`p-1 rounded ${theme==='dark'?'text-gray-400 hover:bg-[#334155]':'text-gray-400 hover:bg-gray-100'}`}><X className="w-4 h-4"/></button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

/* ─── UploadTab — uploads persist to Firebase Storage + Firestore so the user's
   library is available across sessions and from any device. Each uploaded image
   becomes a document in the `userUploads` collection with:
     userId, src (Storage URL), storagePath, name, nobg, createdAt
   On the bg-removed tab, the API call to remove.bg happens BEFORE the upload,
   so we only store the final transparent PNG (saves storage costs). */
/* TextTab — picks between rich text presets (Styles) and basic font picker (Fonts).
   Styles tab shows pre-designed editable text with effects (gradient, shadow,
   neon, 3D, outline) — equivalent to Canva's "Editable Text" templates.
   Fonts tab is the older simple font picker for plain text additions. */
function TextTab({ t, theme, addText, addTextPreset, selectedEl, commitElement, TEXT_PRESETS, DEFAULT_FONTS }: any) {
  const [subtab, setSubtab] = useState<'styles' | 'fonts'>('styles');

  // If a text element is selected, font clicks UPDATE it. Otherwise, ADD new.
  const isTextSelected = selectedEl?.type === 'text';

  /* Apply a font to the selected text element (changes only the font family/
     weight/italic/style — keeps existing text content, color, position, size). */
  const applyFontToSelected = (f: any) => {
    if (!isTextSelected || !commitElement) return;
    commitElement(selectedEl.id, {
      fontFamily: f.family,
      fontWeight: f.weight || 700,
      italic: f.italic || false,
    });
    toast.success('Font updated');
  };

  /* Apply a full text preset (font + color + gradient + shadow + etc.) to the
     selected text element. Preserves the text content. */
  const applyPresetToSelected = (preset: any) => {
    if (!isTextSelected || !commitElement) return;
    commitElement(selectedEl.id, {
      fontFamily: preset.fontFamily,
      fontWeight: preset.fontWeight,
      italic: preset.italic || false,
      fontSize: preset.fontSize,
      color: preset.color,
      gradient: preset.gradient,
      gradientAngle: preset.gradientAngle,
      textShadow: preset.textShadow,
      letterSpacing: preset.letterSpacing,
      textTransform: preset.textTransform,
    });
    toast.success('Style applied');
  };

  const handleFontClick = (f: any) => {
    if (isTextSelected) applyFontToSelected(f);
    else addText(f);
  };

  const handlePresetClick = (preset: any) => {
    if (isTextSelected) applyPresetToSelected(preset);
    else addTextPreset(preset);
  };

  return (
    <div className="space-y-3">
      {/* Mode hint — tells the user whether clicks will update or add */}
      {isTextSelected ? (
        <div className={`px-3 py-2 rounded-lg text-[11px] ${theme === 'dark' ? 'bg-indigo-900/30 text-indigo-200' : 'bg-indigo-50 text-indigo-700'} border ${theme === 'dark' ? 'border-indigo-800' : 'border-indigo-200'}`}>
          ✓ Tap a style or font to apply it to your selected text
        </div>
      ) : (
        <div className={`px-3 py-2 rounded-lg text-[11px] ${t.textMuted}`}>
          Tap any style or font to add new text
        </div>
      )}

      {/* Subtab switcher */}
      <div className={`flex border ${t.panelBorder} rounded-lg overflow-hidden`}>
        {(['styles', 'fonts'] as const).map(s => (
          <button key={s} onClick={() => setSubtab(s)}
            className={`flex-1 py-1.5 text-[11px] font-semibold capitalize transition-colors ${
              subtab === s ? 'bg-indigo-500 text-white' : `${t.text} ${t.hover}`
            }`}>{s === 'styles' ? 'Styles' : 'Fonts'}</button>
        ))}
      </div>

      {/* Styles — Canva-style preset gallery */}
      {subtab === 'styles' && (
        <div>
          <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted} mb-2`}>
            Editable Text Styles
          </p>
          <div className="grid grid-cols-2 gap-2">
            {TEXT_PRESETS.map((p: any) => (
              <button key={p.id} onClick={() => handlePresetClick(p)} title={p.preview}
                className={`aspect-square p-3 rounded-lg border ${t.panelBorder} hover:border-indigo-400 hover:shadow ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'} flex items-center justify-center overflow-hidden relative`}>
                <span
                  className="text-center leading-tight pointer-events-none"
                  style={{
                    fontFamily: p.fontFamily,
                    fontWeight: p.fontWeight,
                    fontStyle: p.italic ? 'italic' : 'normal',
                    fontSize: 22,
                    color: p.gradient ? 'transparent' : (p.color || '#1f2937'),
                    background: p.gradient ? `linear-gradient(${p.gradientAngle ?? 135}deg, ${p.gradient.join(', ')})` : 'transparent',
                    WebkitBackgroundClip: p.gradient ? 'text' : undefined,
                    backgroundClip: p.gradient ? 'text' : undefined,
                    WebkitTextFillColor: p.gradient ? 'transparent' : undefined,
                    textShadow: p.textShadow,
                    letterSpacing: p.letterSpacing ? `${p.letterSpacing * 0.3}px` : undefined,
                    textTransform: p.textTransform,
                    whiteSpace: 'pre-line',
                  }}
                >
                  {p.preview}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Fonts — font picker */}
      {subtab === 'fonts' && (
        <div className="space-y-2">
          <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted} mb-2`}>
            {isTextSelected ? 'Change font of selected text' : 'Click to add plain text'}
          </p>
          {DEFAULT_FONTS.map((f: any) => (
            <button key={f.name} onClick={() => handleFontClick(f)}
              className={`w-full text-left p-3 rounded-lg border ${t.panelBorder} hover:border-indigo-400 ${t.text} transition-all`}>
              <p className="text-lg truncate" style={{ fontFamily: f.family, fontWeight: f.weight || 700, fontStyle: f.italic ? 'italic' : 'normal' }}>{f.preview}</p>
              <p className="text-[10px] opacity-50 mt-0.5">{f.name}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* IconSearchTab — search across 200k+ icons from Iconify's API. Iconify is a
   free aggregator of 200+ open-source icon sets (Material, Tabler, Heroicons,
   Phosphor, Lucide, Mingcute, Fluent UI, Carbon, etc.). Search returns icon
   IDs like "mdi:home" which we then fetch as inline SVG with our chosen color
   and add to the canvas as a data URL — works offline thereafter. */
const FEATURED_ICONS = [
  'mdi:home', 'mdi:heart', 'mdi:star', 'mdi:fire', 'mdi:lightning-bolt',
  'mdi:trophy', 'mdi:crown', 'mdi:diamond-stone', 'mdi:rocket', 'mdi:music',
  'mdi:camera', 'mdi:video', 'mdi:microphone', 'mdi:headphones', 'mdi:gamepad-variant',
  'mdi:cart', 'mdi:tag', 'mdi:gift', 'mdi:cake', 'mdi:flower',
  'mdi:weather-sunny', 'mdi:moon-waning-crescent', 'mdi:cloud', 'mdi:snowflake', 'mdi:umbrella',
  'mdi:airplane', 'mdi:car', 'mdi:bike', 'mdi:earth', 'mdi:map-marker',
  'mdi:phone', 'mdi:email', 'mdi:bell', 'mdi:account', 'mdi:account-group',
  'mdi:book-open-page-variant', 'mdi:school', 'mdi:lightbulb', 'mdi:rocket-launch', 'mdi:brain',
  'mdi:currency-inr', 'mdi:currency-usd', 'mdi:bank', 'mdi:credit-card', 'mdi:wallet',
  'mdi:chart-line', 'mdi:trending-up', 'mdi:target', 'mdi:medal', 'mdi:flag',
];

function IconSearchTab({ t, theme, addImageElement }: any) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<string[]>(FEATURED_ICONS);
  const [loading, setLoading] = useState(false);
  const [iconColor, setIconColor] = useState('#1f2937');

  // Search with debounce
  useEffect(() => {
    if (!query.trim()) {
      setResults(FEATURED_ICONS);
      return;
    }
    const id = setTimeout(async () => {
      setLoading(true);
      try {
        // Iconify search API: returns array of icon IDs matching the query
        const res = await fetch(`https://api.iconify.design/search?query=${encodeURIComponent(query)}&limit=80`);
        const json = await res.json();
        if (Array.isArray(json?.icons)) {
          setResults(json.icons);
        } else {
          setResults([]);
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(id);
  }, [query]);

  const pickIcon = async (iconId: string) => {
    try {
      // Fetch the icon SVG with our chosen color baked in
      const [collection, name] = iconId.split(':');
      const color = iconColor.replace('#', '');
      const url = `https://api.iconify.design/${collection}/${name}.svg?color=%23${color}&width=512&height=512`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Icon fetch failed');
      const svgText = await res.text();
      // Convert SVG → data URL so it works offline and survives template saves
      const dataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgText)))}`;
      addImageElement(dataUrl);
      toast.success('Icon added');
    } catch (e: any) {
      toast.error('Could not load icon');
    }
  };

  return (
    <div className="space-y-3">
      {/* Search bar */}
      <div className="relative">
        <Search className={`w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 left-2.5 ${t.textMuted}`} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search 200k+ icons (e.g., home, heart, rocket)…"
          className={`w-full pl-8 pr-3 py-2 text-xs border rounded-lg outline-none ${t.input} focus:border-indigo-400`}
        />
      </div>

      {/* Color picker for icons */}
      <div className="flex items-center gap-2">
        <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted}`}>Color</p>
        <div className="flex items-center gap-1.5">
          {['#1f2937', '#ffffff', '#ef4444', '#f97316', '#fbbf24', '#10b981', '#06b6d4', '#6366f1', '#a855f7', '#ec4899'].map(c => (
            <button key={c} onClick={() => setIconColor(c)}
              className={`w-5 h-5 rounded-full border-2 ${iconColor === c ? 'border-indigo-500 scale-110' : 'border-gray-200'} transition-all`}
              style={{ backgroundColor: c }} />
          ))}
        </div>
      </div>

      {/* Results grid */}
      <div>
        <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted} mb-2`}>
          {loading ? 'Searching…' : query ? `${results.length} results` : 'Featured icons'}
        </p>
        {results.length === 0 && !loading ? (
          <div className={`text-center py-8 ${t.textMuted} text-xs`}>
            No icons found. Try a different search.
          </div>
        ) : (
          <div className="grid grid-cols-4 lg:grid-cols-3 gap-2">
            {results.map(iconId => (
              <button key={iconId} onClick={() => pickIcon(iconId)} title={iconId}
                className={`aspect-square p-2.5 rounded-lg border ${t.panelBorder} hover:border-indigo-400 hover:shadow ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'} flex items-center justify-center transition-all`}>
                {/* Live preview from Iconify's CDN — these load fast and cache aggressively */}
                <img
                  src={`https://api.iconify.design/${iconId.replace(':', '/')}.svg?color=%23${iconColor.replace('#', '')}&width=48&height=48`}
                  alt={iconId} className="w-7 h-7 object-contain"
                  onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0.3'; }}
                />
              </button>
            ))}
          </div>
        )}
      </div>

      <p className={`text-[10px] text-center ${t.textMuted} pt-2 border-t ${t.panelBorder}`}>
        Icons powered by <span className="font-semibold">Iconify</span> — 200+ open-source sets
      </p>
    </div>
  );
}

/* ElementsTab — unified stacked view: Shapes → Icons → Custom Images → Backgrounds.
   Each section starts with a small preview (6 items) and a "Show more" toggle
   that expands to show everything. Replaces the previous tabbed UI which forced
   users to switch context for each category. */
function ElementsTab({
  t, theme, BUILTIN_SHAPES, BUILTIN_BACKGROUNDS, assets,
  addShape, addImageElement, setBackground,
  elements, setElements, pushHistory, setSelectedId,
  CANVAS_W, CANVAS_H,
}: any) {
  // Toggle state per section so each "Show more" expands independently
  const [showAllShapes, setShowAllShapes] = useState(false);
  const [showAllImages, setShowAllImages] = useState(false);
  const [showAllBgs, setShowAllBgs] = useState(false);
  const PREVIEW_LIMIT = 6;

  const customImages = assets.elements || [];
  const customBgs = assets.backgrounds || [];
  const visibleShapes = showAllShapes ? BUILTIN_SHAPES : BUILTIN_SHAPES.slice(0, PREVIEW_LIMIT);
  const visibleImages = showAllImages ? customImages : customImages.slice(0, PREVIEW_LIMIT);
  const visibleBuiltInBgs = showAllBgs ? BUILTIN_BACKGROUNDS : BUILTIN_BACKGROUNDS.slice(0, PREVIEW_LIMIT);

  /* A canvas element is treated as the current background if it's an image
     that fills most of the canvas area (>= 95% coverage). We use a tolerant
     check rather than exact 0,0 + full-dimensions equality so backgrounds
     that were nudged a few pixels or resized are still recognized. */
  const isBackgroundImage = (el: CanvasElement): boolean => {
    if (el.type !== 'image') return false;
    const coverageX = el.width  / CANVAS_W;
    const coverageY = el.height / CANVAS_H;
    const nearOrigin = Math.abs(el.x) < CANVAS_W * 0.05 && Math.abs(el.y) < CANVAS_H * 0.05;
    return nearOrigin && coverageX >= 0.95 && coverageY >= 0.95;
  };

  const addBackgroundImage = (src: string) => {
    // Remove any existing background image so the new one REPLACES it
    // instead of stacking on top.
    const withoutOldBg = elements.filter((el: CanvasElement) => !isBackgroundImage(el));
    const newEl: CanvasElement = {
      id: `el-${Date.now()}`, type: 'image',
      x: 0, y: 0, width: CANVAS_W, height: CANVAS_H,
      src,
    };
    // Background goes FIRST in the array so it renders behind everything else
    const updated = [newEl, ...withoutOldBg];
    setElements(updated); pushHistory(updated);
    setSelectedId(newEl.id);
    toast.success('Background replaced');
  };

  return (
    <div className="space-y-5">
      {/* ── SHAPES ── */}
      <section>
        <SectionHeader t={t} title="Basic Shapes" count={BUILTIN_SHAPES.length} />
        <div className="grid grid-cols-4 lg:grid-cols-3 gap-2">
          {visibleShapes.map((s: any) => (
            <button key={s.id} onClick={() => addShape(s.type)} title={s.label}
              className={`aspect-square flex items-center justify-center rounded-lg border ${t.panelBorder} hover:border-indigo-400 ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'} ${t.text}`}>
              <s.icon className="w-7 h-7" />
            </button>
          ))}
        </div>
        {BUILTIN_SHAPES.length > PREVIEW_LIMIT && (
          <ShowMoreButton t={t} expanded={showAllShapes} onToggle={() => setShowAllShapes(v => !v)}
            remaining={BUILTIN_SHAPES.length - PREVIEW_LIMIT} />
        )}
      </section>

      {/* ── ICONS (Iconify-powered search) ── */}
      <section>
        <SectionHeader t={t} title="Icons" subtitle="200k+ professional icons" />
        <IconSearchTab t={t} theme={theme} addImageElement={addImageElement} />
      </section>

      {/* ── CUSTOM IMAGES ── */}
      {customImages.length > 0 && (
        <section>
          <SectionHeader t={t} title="Custom Images" count={customImages.length} />
          <div className="grid grid-cols-3 lg:grid-cols-2 gap-2">
            {visibleImages.map((img: any) => (
              <button key={img.id} onClick={() => addImageElement(img.url || img.thumbnail)}
                title={img.title || ''}
                className={`aspect-square rounded-lg border ${t.panelBorder} hover:border-indigo-400 overflow-hidden ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'}`}>
                <img src={img.thumbnail || img.url} alt={img.title || ''} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
          {customImages.length > PREVIEW_LIMIT && (
            <ShowMoreButton t={t} expanded={showAllImages} onToggle={() => setShowAllImages(v => !v)}
              remaining={customImages.length - PREVIEW_LIMIT} />
          )}
        </section>
      )}

      {/* ── BACKGROUNDS ── */}
      <section>
        <SectionHeader t={t} title="Backgrounds" count={BUILTIN_BACKGROUNDS.length + customBgs.length} />
        {customBgs.length > 0 && (
          <div className="mb-3">
            <p className={`text-[10px] ${t.textMuted} mb-1.5`}>Custom</p>
            <div className="grid grid-cols-3 lg:grid-cols-2 gap-2">
              {customBgs.map((b: any) => (
                <button key={b.id} onClick={() => addBackgroundImage(b.url || b.thumbnail)}
                  title={b.title || ''}
                  className={`aspect-video rounded-lg border ${t.panelBorder} hover:border-indigo-400 overflow-hidden ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-gray-100'}`}>
                  {(b.thumbnail || b.url)
                    ? <img src={b.thumbnail || b.url} alt={b.title || ''} className="w-full h-full object-cover" />
                    : <div className="w-full h-full flex items-center justify-center text-gray-400"><Palette className="w-5 h-5" /></div>}
                </button>
              ))}
            </div>
          </div>
        )}
        <p className={`text-[10px] ${t.textMuted} mb-1.5`}>Built-in</p>
        <div className="grid grid-cols-3 lg:grid-cols-2 gap-2">
          {visibleBuiltInBgs.map((b: any) => (
            <button key={b.id} onClick={() => setBackground(b)} title={b.label}
              className={`aspect-video rounded-lg border ${t.panelBorder} hover:border-indigo-400 overflow-hidden`}
              style={{ background: b.gradient ? `linear-gradient(135deg, ${b.gradient.join(', ')})` : b.color }} />
          ))}
        </div>
        {BUILTIN_BACKGROUNDS.length > PREVIEW_LIMIT && (
          <ShowMoreButton t={t} expanded={showAllBgs} onToggle={() => setShowAllBgs(v => !v)}
            remaining={BUILTIN_BACKGROUNDS.length - PREVIEW_LIMIT} />
        )}
      </section>
    </div>
  );
}

function SectionHeader({ t, title, subtitle, count }: any) {
  return (
    <div className="flex items-baseline justify-between mb-2">
      <p className={`text-[10px] font-bold uppercase tracking-wider ${t.textMuted}`}>{title}</p>
      {(subtitle || count != null) && (
        <p className={`text-[9px] ${t.textMuted}`}>
          {subtitle || `${count} items`}
        </p>
      )}
    </div>
  );
}

function ShowMoreButton({ t, expanded, onToggle, remaining }: any) {
  return (
    <button onClick={onToggle}
      className={`w-full mt-2 py-2 rounded-lg border ${t.panelBorder} ${t.hover} text-[11px] font-semibold ${t.text} transition-colors flex items-center justify-center gap-1.5`}>
      {expanded ? (
        <>Show less <ChevronUp className="w-3 h-3" /></>
      ) : (
        <>Show more ({remaining} more) <ChevronDown className="w-3 h-3" /></>
      )}
    </button>
  );
}

function UploadTab({ t, theme, user, addImageElement }: any) {
  const [tab, setTab] = useState<'regular' | 'nobg'>('regular');
  const [library, setLibrary] = useState<{
    id: string; src: string; name: string; nobg: boolean;
    storagePath?: string; loading?: boolean;
  }[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  /* Load the user's persisted upload library on mount.
     If this fails with a permissions error or missing index, the message will
     show in the toast so you can fix it without diving into devtools. */
  useEffect(() => {
    if (!user?.uid) { setLoadingLibrary(false); return; }
    (async () => {
      try {
        const snap = await getDocs(query(
          collection(db, 'userUploads'),
          where('userId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(100),
        ));
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
        console.log(`[UploadTab] loaded ${docs.length} items from userUploads for uid ${user.uid}`);
        setLibrary(docs);
      } catch (e: any) {
        console.error('[UploadTab] Could not load upload library:', e);
        // Most useful errors: missing index (failed-precondition) and rules (permission-denied)
        if (e?.code === 'failed-precondition') {
          toast.error('Firestore index missing — check browser console for the create-index link', { duration: 8000 });
        } else if (e?.code === 'permission-denied') {
          toast.error('Firestore rules block reading uploads. Deploy the rules.', { duration: 8000 });
        } else {
          toast.error(`Couldn't load uploads: ${e?.message || 'unknown error'}`, { duration: 6000 });
        }
        setLibrary([]);
      } finally {
        setLoadingLibrary(false);
      }
    })();
  }, [user?.uid]);

  /* Send a data URL to /api/remove-bg and return the transparent-PNG data URL. */
  const removeBg = async (dataUrl: string): Promise<string> => {
    const res = await fetch('/api/remove-bg', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl: dataUrl }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Background removal failed');
    return json.dataUrl;
  };

  /* Upload a data URL to Firebase Storage and create a matching Firestore doc.
     Returns the persisted library item. On error, the error bubbles up with a
     useful code (storage/unauthorized, permission-denied, etc.) so the caller's
     toast surfaces the real cause. */
  const persistUpload = async (dataUrl: string, name: string, nobg: boolean) => {
    if (!user?.uid) throw new Error('Login required to upload');
    const ext = nobg ? 'png' : (dataUrl.match(/data:image\/([a-zA-Z]+);/)?.[1] || 'png');
    const path = `user-uploads/${user.uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const ref = storageRef(storage, path);

    // 1. Upload bytes to Storage
    console.log(`[UploadTab] uploading to Storage: ${path}`);
    await uploadString(ref, dataUrl, 'data_url');
    const url = await getDownloadURL(ref);
    console.log(`[UploadTab] Storage upload OK, URL=${url}`);

    // 2. Write the metadata doc to Firestore
    console.log('[UploadTab] writing Firestore doc to userUploads');
    const docRef = await addDoc(collection(db, 'userUploads'), {
      userId: user.uid,
      src: url,
      storagePath: path,
      name,
      nobg,
      createdAt: serverTimestamp(),
    });
    console.log(`[UploadTab] Firestore write OK, docId=${docRef.id}`);
    return { id: docRef.id, src: url, storagePath: path, name, nobg };
  };

  /* Add a single file. For nobg, we remove bg BEFORE uploading so only the
     final transparent PNG is stored (no wasted storage for the original). */
  const addOne = async (file: File) => {
    if (!user) return toast.error('Please log in to upload');

    const dataUrl = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = ev => res(ev.target?.result as string);
      r.onerror = () => rej(new Error('Read failed'));
      r.readAsDataURL(file);
    });

    // Optimistic placeholder so the user sees instant feedback
    const tempId = `temp-${Date.now()}-${Math.random()}`;
    setLibrary(prev => [{ id: tempId, src: dataUrl, name: file.name, nobg: tab === 'nobg', loading: true }, ...prev]);

    if (tab === 'regular') {
      toast.loading('Uploading…', { id: tempId });
      try {
        const saved = await persistUpload(dataUrl, file.name, false);
        setLibrary(prev => prev.map(im => im.id === tempId ? saved : im));
        toast.success('Uploaded ✓', { id: tempId });
      } catch (e: any) {
        setLibrary(prev => prev.filter(im => im.id !== tempId));
        toast.error(e.message || 'Upload failed', { id: tempId });
      }
      return;
    }

    // Background-removed tab: remove bg, then upload the result
    toast.loading('Removing background…', { id: tempId });
    try {
      const transparent = await removeBg(dataUrl);
      toast.loading('Uploading…', { id: tempId });
      const saved = await persistUpload(transparent, file.name, true);
      setLibrary(prev => prev.map(im => im.id === tempId ? saved : im));
      toast.success('Background removed & saved ✨', { id: tempId });
    } catch (e: any) {
      setLibrary(prev => prev.filter(im => im.id !== tempId));
      toast.error(e.message || 'Failed', { id: tempId });
    }
  };

  /* Delete an upload from both Storage and Firestore. */
  const deleteUpload = async (item: typeof library[number]) => {
    if (item.loading) return;
    setDeletingId(item.id);
    try {
      if (item.storagePath) {
        const { deleteObject, ref: sRef } = await import('firebase/storage');
        await deleteObject(sRef(storage, item.storagePath)).catch(() => {});
      }
      const { deleteDoc, doc: fbDoc } = await import('firebase/firestore');
      await deleteDoc(fbDoc(db, 'userUploads', item.id)).catch(() => {});
      setLibrary(prev => prev.filter(im => im.id !== item.id));
      toast.success('Deleted');
    } catch (e: any) {
      toast.error(e.message || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach(addOne);
  };

  const onPaste = (e: React.ClipboardEvent) => {
    for (const item of e.clipboardData.items) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile(); if (f) addOne(f);
      }
    }
  };

  const items = library.filter(im => tab === 'nobg' ? im.nobg : !im.nobg);

  return (
    <div className="space-y-3" onPaste={onPaste}>
      <div className={`flex gap-2 rounded-xl p-1 ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-gray-100'}`}>
        <button onClick={() => setTab('regular')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold ${tab === 'regular' ? `${t.panel} ${t.text} border-2 border-indigo-500` : t.textMuted}`}>
          <ImageIcon className="w-3.5 h-3.5" /> Regular Images
        </button>
        <button onClick={() => setTab('nobg')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold ${tab === 'nobg' ? `${t.panel} ${t.text} border-2 border-indigo-500` : t.textMuted}`}>
          <Scissors className="w-3.5 h-3.5" /> Background Removed
        </button>
      </div>

      <label onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
        className={`block border-2 border-dashed ${t.panelBorder} hover:border-indigo-400 rounded-xl py-6 px-4 text-center cursor-pointer`}>
        <Upload className={`w-8 h-8 mx-auto mb-2 ${t.textMuted}`} />
        <p className={`text-sm font-semibold ${t.text}`}>
          {tab === 'nobg'
            ? 'Drop image to remove background'
            : 'Drag & drop images here or click to upload'}
        </p>
        <p className={`text-[11px] ${t.textMuted} mt-1.5`}>
          {tab === 'nobg'
            ? 'AI will remove the background automatically. Uses one remove.bg credit per image.'
            : 'Images are saved to your library and available across all your designs.'}
        </p>
        <p className={`text-[10px] ${t.textMuted} mt-1 opacity-75`}>You can also paste images directly</p>
        <input type="file" accept="image/*" multiple className="hidden" onChange={e => addFiles(e.target.files)} />
      </label>

      {loadingLibrary ? (
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={`aspect-square rounded-lg ${theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-100'} animate-pulse`} />
          ))}
        </div>
      ) : items.length > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {items.map(im => (
            <div key={im.id} className="relative group">
              <button onClick={() => !im.loading && addImageElement(im.src)} title={im.name}
                disabled={im.loading}
                className={`relative w-full aspect-square rounded-lg overflow-hidden border ${t.panelBorder} hover:border-indigo-400 ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'} ${im.loading ? 'opacity-60' : ''}`}
                style={{
                  backgroundImage: im.nobg && !im.loading
                    ? 'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)'
                    : undefined,
                  backgroundSize: im.nobg ? '12px 12px' : undefined,
                  backgroundPosition: im.nobg ? '0 0, 0 6px, 6px -6px, -6px 0' : undefined,
                }}>
                <img src={im.src} alt="" className="w-full h-full object-contain p-1" />
                {im.loading && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 text-white animate-spin" />
                  </div>
                )}
              </button>
              {/* Delete button — appears on hover, only for persisted uploads */}
              {!im.loading && im.storagePath && (
                <button onClick={(e) => { e.stopPropagation(); deleteUpload(im); }}
                  disabled={deletingId === im.id}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 hover:bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Delete from library">
                  {deletingId === im.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className={`text-center py-8 ${t.textMuted}`}>
          <div className={`w-14 h-14 mx-auto mb-3 rounded-full ${theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-200'} flex items-center justify-center`}>
            {tab === 'nobg' ? <Scissors className="w-6 h-6 opacity-60" /> : <ImageIcon className="w-6 h-6 opacity-60" />}
          </div>
          <p className={`text-sm font-semibold ${t.text}`}>
            {tab === 'nobg' ? 'No background-removed images yet' : 'No images uploaded yet'}
          </p>
          <p className="text-xs mt-1">
            {tab === 'nobg' ? 'Drop an image above and AI will remove the background' : 'Upload some images to get started'}
          </p>
        </div>
      )}
    </div>
  );
}

/* ─── AITab — separated AI module matching the reference design ─── */
/* AI image cost in the editor sidebar: 1 aiCoin per image generation. */
const AI_IMAGE_COST = 1;

function AITab({ t, theme, user, addImageElement }: any) {
  const [prompt, setPrompt] = useState('');
  const [file, setFile] = useState<{ src: string; name: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [history, setHistory] = useState<{ id: string; prompt: string; src: string; createdAt: any }[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const POPULAR = [
    { emoji: '👨‍🏫', prompt: 'A photorealistic friendly Indian male teacher in a casual t-shirt, neutral background' },
    { emoji: '👩‍🏫', prompt: 'A photorealistic friendly Indian female teacher in casual attire, warm smile, neutral background' },
    { emoji: '🪖',   prompt: 'A photorealistic Indian soldier in uniform, serious expression, dramatic lighting' },
  ];

  /* Load user's AI generation history from Firestore on mount.
     Requires a composite index on aiGenerations(userId ASC, createdAt DESC).
     If missing, the toast directs the admin to create it via the auto-link
     printed in the browser console. */
  useEffect(() => {
    if (!user?.uid) { setLoadingHistory(false); return; }
    (async () => {
      try {
        const snap = await getDocs(query(
          collection(db, 'aiGenerations'),
          where('userId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(20),
        ));
        setHistory(snap.docs.map(d => ({ id: d.id, ...d.data() } as any)));
      } catch (e: any) {
        console.error('[AITab] Failed to load history:', e);
        if (e?.code === 'failed-precondition') {
          // Composite index missing — direct admin to create it
          console.warn('Create the missing index by clicking the link in the error above.');
        }
        setHistory([]);
      } finally {
        setLoadingHistory(false);
      }
    })();
  }, [user?.uid]);

  /* Save a generated image to Firebase Storage + Firestore so it persists across sessions */
  const saveToHistory = async (genPrompt: string, dataUrl: string) => {
    if (!user?.uid) return null;
    try {
      const path = `ai-generations/${user.uid}/${Date.now()}.png`;
      const ref = storageRef(storage, path);
      await uploadString(ref, dataUrl, 'data_url');
      const url = await getDownloadURL(ref);
      const docRef = await addDoc(collection(db, 'aiGenerations'), {
        userId: user.uid,
        prompt: genPrompt,
        src: url,
        storagePath: path,
        createdAt: serverTimestamp(),
      });
      const newItem = { id: docRef.id, prompt: genPrompt, src: url, createdAt: new Date() };
      setHistory(prev => [newItem, ...prev]);
      return newItem;
    } catch (e: any) {
      console.error('[AITab] Could not save to history:', e);
      // Show a non-blocking warning so the user knows the image generated but
      // wasn't archived. The image is still on canvas, just won't appear in history.
      toast.error('Could not save to history (check Storage rules and Firestore index)', { duration: 6000 });
      return null;
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) return toast.error('Please enter a prompt');
    if (!user) return toast.error('Please login first');

    // Check AI coin balance BEFORE making the API call (so we don't waste an
    // OpenAI request for a user who can't afford it). Admins bypass the check.
    const isAdmin = user?.role === 'admin';
    const currentAiCoins = user?.aiCoins ?? user?.coins ?? 0;
    if (!isAdmin && currentAiCoins < AI_IMAGE_COST) {
      toast.error(`Not enough AI coins. You need ${AI_IMAGE_COST} coin per AI image. Buy AI coins from your profile menu.`);
      return;
    }

    setGenerating(true);
    toast.loading('Generating image…', { id: 'aigen' });
    try {
      const res = await fetch('/api/ai-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          imageDataUrl: file?.src,
          width: 1024,
          height: 1024,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Generation failed');

      // Add to canvas
      addImageElement(json.dataUrl);
      // Save to history (Firestore + Storage)
      await saveToHistory(prompt.trim(), json.dataUrl);

      // Deduct 1 aiCoin (skip for admins). Best-effort — if Firestore write
      // fails, the user got their image and we just don't sync the balance.
      if (!isAdmin) {
        const newBalance = currentAiCoins - AI_IMAGE_COST;
        try {
          await updateDoc(doc(db, 'users', user.uid), { aiCoins: newBalance, coins: newBalance });
          // Update the auth store so the UI reflects the new balance
          const { updateAiCoins } = useAuthStore.getState();
          updateAiCoins(newBalance);
        } catch (e) {
          console.warn('[AITab] Could not sync aiCoins balance', e);
        }
      }

      const usedReference = file && json.provider === 'openai-edit';
      toast.success(
        usedReference
          ? `Created from reference (–${AI_IMAGE_COST} coin) ✨`
          : `Image generated (–${AI_IMAGE_COST} coin) ✨`,
        { id: 'aigen' },
      );
    } catch (e: any) {
      toast.error(e.message || 'Generation failed', { id: 'aigen' });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Hero banner */}
      <div className="rounded-xl p-3 text-white flex items-center justify-between" style={{ background: 'linear-gradient(135deg, #312e81, #4338ca)' }}>
        <div className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-amber-300" /><span className="text-xs font-bold tracking-wider">POWERFUL AI</span></div>
        <div className="flex gap-1.5">
          <button className="text-[10px] font-semibold bg-amber-400 hover:bg-amber-300 text-amber-900 px-2.5 py-1 rounded">Buy Now AI</button>
          <button className="text-[10px] font-semibold bg-indigo-500/40 hover:bg-indigo-500/60 px-2.5 py-1 rounded border border-white/20">Tutorial</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <p className={`text-xs font-semibold mb-1.5 ${t.text}`}>
            Reference Image <span className={`text-[9px] ${t.textMuted}`}>(optional)</span>
          </p>
          <label className={`block aspect-square border-2 border-dashed ${t.panelBorder} hover:border-indigo-400 rounded-lg flex flex-col items-center justify-center cursor-pointer text-center p-2`}>
            <Upload className={`w-6 h-6 mb-1 ${t.textMuted}`} />
            <p className={`text-[10px] font-medium ${t.text}`}>Drag to Upload</p>
            <p className={`text-[9px] ${t.textMuted} my-1`}>or</p>
            <span className="text-[10px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white px-2 py-1 rounded">Browse File</span>
            <input type="file" accept="image/*" className="hidden" onChange={e => {
              const f = e.target.files?.[0]; if (!f) return;
              const r = new FileReader();
              r.onload = ev => setFile({ src: ev.target?.result as string, name: f.name });
              r.readAsDataURL(f);
            }} />
          </label>
        </div>
        <div>
          <p className={`text-xs font-semibold mb-1.5 ${t.text}`}>Preview</p>
          <div className={`aspect-square rounded-lg ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-gray-50'} border ${t.panelBorder} flex items-center justify-center overflow-hidden relative`}>
            {file ? (
              <>
                <img src={file.src} className="w-full h-full object-contain" alt="" />
                <button onClick={() => setFile(null)}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80">
                  <X className="w-3 h-3" />
                </button>
              </>
            ) : (
              <span className={`text-[10px] ${t.textMuted}`}>No image selected</span>
            )}
          </div>
        </div>
      </div>

      <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={3}
        placeholder="A photorealistic image of a sunset over the ocean, with palm trees silhouetted against the sky"
        className={`w-full px-3 py-2 border rounded-lg text-xs outline-none ${t.input} focus:border-indigo-400 resize-none placeholder:opacity-60`} />

      <button onClick={handleGenerate} disabled={generating || !prompt.trim()}
        className="w-full py-2 rounded-lg text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
        style={{ background: 'linear-gradient(135deg, #312e81, #4338ca)' }}>
        {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        {generating ? 'Generating…' : 'Generate'}
      </button>

      <div>
        <p className={`text-xs font-bold ${t.text} mb-2`}>Popular Prompt</p>
        <div className="grid grid-cols-3 gap-2">
          {POPULAR.map((p, i) => (
            <button key={i} onClick={() => setPrompt(p.prompt)} title={p.prompt.slice(0, 60)}
              className={`aspect-square rounded-full border-2 ${t.panelBorder} hover:border-indigo-400 ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'} flex items-center justify-center text-3xl`}>
              {p.emoji}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className={`px-3 py-2 ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-slate-900'} text-white rounded-lg text-xs font-bold tracking-wider`}>HISTORY</div>
        {loadingHistory ? (
          <div className="grid grid-cols-3 gap-2 mt-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className={`aspect-square rounded-lg ${theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-100'} animate-pulse`} />
            ))}
          </div>
        ) : history.length === 0 ? (
          <div className={`text-center py-4 ${t.textMuted}`}><p className="text-xs">No history available</p></div>
        ) : (
          <div className="grid grid-cols-3 gap-2 mt-2">
            {history.map(item => (
              <button key={item.id} onClick={() => addImageElement(item.src)}
                title={item.prompt}
                className={`aspect-square rounded-lg overflow-hidden border ${t.panelBorder} hover:border-indigo-400 ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-white'}`}>
                <img src={item.src} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── ImageEffectsPanel — filter previews + adjustment sliders ─── */
/* Scale an SVG path's coordinates from a 100×100 viewBox to pixel space (w × h).
   CSS clip-path: path() doesn't support viewBox, so we have to multiply each
   number in the path string by the box dimensions. */
function pathScaledToBox(d: string, w: number, h: number): string {
  // Split into commands + numbers, scale only the numbers, keep alternating x/y.
  return d.replace(/-?\d*\.?\d+/g, (() => {
    let isY = false;
    return (n: string) => {
      const v = parseFloat(n);
      const scaled = isY ? (v / 100) * h : (v / 100) * w;
      isY = !isY;
      return scaled.toFixed(2);
    };
  })());
}

/* ─── ImageMasksPanel — pick a shape to mask the image ─── */
function ImageMasksPanel({ el, t, theme, onClose, onPick }: any) {
  return (
    <div data-popup
      className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-xl shadow-2xl w-[420px] max-w-[92vw] max-h-[70vh] overflow-y-auto z-50`}>
      <div className={`flex items-center justify-between px-5 py-3.5 border-b ${t.panelBorder} sticky top-0 ${t.panel} z-10`}>
        <h3 className={`text-sm font-bold ${t.text}`}>Mask image</h3>
        <button onClick={onClose} className={`p-1 rounded ${t.btnIcon}`}><X className="w-4 h-4" /></button>
      </div>

      <div className="p-5">
        {/* "None" tile first to clear the mask */}
        <div className="grid grid-cols-4 gap-4">
          <button onClick={() => onPick('')}
            className={`aspect-square rounded-lg border-2 flex items-center justify-center ${!el.mask ? 'border-indigo-500' : t.panelBorder} ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-gray-50'}`}>
            <span className={`text-[10px] font-semibold ${t.textMuted}`}>None</span>
          </button>
          {BUILTIN_MASKS.map(m => {
            const active = el.mask === m.id;
            return (
              <button key={m.id} onClick={() => onPick(m.id)}
                title={m.label}
                className={`aspect-square p-3 rounded-lg border-2 transition-colors ${active ? 'border-indigo-500' : t.panelBorder} ${theme === 'dark' ? 'bg-[#0f172a] hover:bg-[#1e293b]' : 'bg-white hover:bg-gray-50'}`}>
                <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
                  <path d={m.path} fill={theme === 'dark' ? '#475569' : '#cbd5e1'} />
                </svg>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ImageEffectsPanel({ el, t, theme, onClose, onChange, onCommit }: any) {
  const filters = [
    { id: 'grayscale', label: 'Grayscale', css: 'grayscale(100%)' },
    { id: 'sepia',     label: 'Sepia',     css: 'sepia(80%)' },
    { id: 'cold',      label: 'Cold',      css: 'hue-rotate(180deg) saturate(110%)' },
    { id: 'natural',   label: 'Natural',   css: 'contrast(105%) saturate(105%)' },
    { id: 'warm',      label: 'Warm',      css: 'sepia(30%) saturate(140%)' },
  ];

  const adjustments: { key: keyof CanvasElement; label: string; min: number; max: number; default: number }[] = [
    { key: 'blur',         label: 'Blur',          min: 0,    max: 20,  default: 0 },
    { key: 'brightness',   label: 'Brightness',    min: -100, max: 100, default: 0 },
    { key: 'temperature',  label: 'Temperature',   min: -100, max: 100, default: 0 },
    { key: 'contrast',     label: 'Contrast',      min: -100, max: 100, default: 0 },
    { key: 'shadows',      label: 'Shadows',       min: -100, max: 100, default: 0 },
    { key: 'whitePoint',   label: 'White',         min: -100, max: 100, default: 0 },
    { key: 'blackPoint',   label: 'Black',         min: -100, max: 100, default: 0 },
    { key: 'vibrance',     label: 'Vibrance',      min: -100, max: 100, default: 0 },
    { key: 'saturation',   label: 'Saturation',    min: -100, max: 100, default: 0 },
    // Face / skin editing — useful for portrait thumbnails
    { key: 'smoothness',   label: 'Smoothness',    min: 0,    max: 100, default: 0 },
    { key: 'sharpness',    label: 'Sharpness',     min: -50,  max: 50,  default: 0 },
    { key: 'skinTone',     label: 'Skin Tone',     min: -50,  max: 50,  default: 0 },
    { key: 'borderWidth',  label: 'Border',        min: 0,    max: 20,  default: 0 },
    { key: 'cornerRadius', label: 'Corner Radius', min: 0,    max: 100, default: 0 },
  ];

  return (
    <div data-popup
      className={`absolute top-full left-0 mt-1 editor-popup ${t.panel} border ${t.panelBorder} rounded-lg shadow-2xl w-[360px] max-w-[92vw] max-h-[75vh] overflow-y-auto z-50`}>
      {/* Header */}
      <div className={`flex items-center justify-between px-5 py-3.5 border-b ${t.panelBorder} sticky top-0 ${t.panel} z-10`}>
        <h3 className={`text-sm font-bold ${t.text}`}>Effects</h3>
        <button onClick={onClose} className={`p-1 rounded ${t.btnIcon}`}><X className="w-4 h-4" /></button>
      </div>

      {/* Filter previews — 3 per row, bigger and roomier */}
      <div className="px-5 pt-5 pb-2">
        <div className="grid grid-cols-3 gap-3">
          {/* "None" / reset tile first */}
          <button onClick={() => onCommit({ effect: 'none' })} className="flex flex-col items-center gap-2">
            <div className={`w-full aspect-square rounded-md overflow-hidden border-2 ${(!el.effect || el.effect === 'none') ? 'border-indigo-500' : t.panelBorder}`}>
              {el.src
                ? <img src={el.src} alt="" className="w-full h-full object-cover" />
                : <div className={`w-full h-full ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-gray-100'}`} />}
            </div>
            <span className={`text-xs ${t.text}`}>Original</span>
          </button>
          {filters.map(f => {
            const active = el.effect === f.id;
            return (
              <button key={f.id} onClick={() => onCommit({ effect: active ? 'none' : (f.id as any) })}
                className="flex flex-col items-center gap-2">
                <div className={`w-full aspect-square rounded-md overflow-hidden border-2 ${active ? 'border-indigo-500' : t.panelBorder}`}>
                  {el.src
                    ? <img src={el.src} alt="" className="w-full h-full object-cover" style={{ filter: f.css }} />
                    : <div className={`w-full h-full ${theme === 'dark' ? 'bg-[#0f172a]' : 'bg-gray-100'}`} />}
                </div>
                <span className={`text-xs ${t.text}`}>{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Adjustments — more vertical breathing room between rows */}
      <div className={`px-5 py-4 space-y-5 border-t ${t.panelBorder}`}>
        {adjustments.map(a => {
          const val = (el as any)[a.key] as number | undefined;
          const enabled = val !== undefined && val !== a.default;
          return (
            <SliderToggle key={String(a.key)} label={a.label}
              enabled={enabled} value={val ?? a.default} min={a.min} max={a.max}
              t={t} theme={theme}
              onToggle={() => onCommit({ [a.key]: enabled ? a.default : (a.default + (a.max - a.min) * 0.25) })}
              onChange={(v: number) => onChange({ [a.key]: v })}
              onCommit={() => onCommit({})} />
          );
        })}

        {/* Drop shadow toggle */}
        <div className="flex items-center justify-between">
          <span className={`text-sm ${t.text}`}>Shadow</span>
          <Toggle on={!!el.dropShadow} theme={theme} onChange={() => onCommit({ dropShadow: !el.dropShadow })} />
        </div>
      </div>
    </div>
  );
}

/* Adjustment row: label + toggle on the right; when enabled, slider + numeric input below.
   Off state: knob on the LEFT, track gray. On: knob on the RIGHT, track indigo. */
function SliderToggle({ label, enabled, value, min, max, t, theme, onToggle, onChange, onCommit }: any) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className={`text-sm ${t.text}`}>{label}</span>
        <Toggle on={enabled} theme={theme} onChange={onToggle} />
      </div>
      {enabled && (
        <div className="flex items-center gap-3">
          <input type="range" min={min} max={max} value={value}
            onChange={e => onChange(+e.target.value)}
            onMouseUp={onCommit}
            className="flex-1 accent-indigo-500" />
          <input type="number" value={value} min={min} max={max}
            onChange={e => onChange(Math.max(min, Math.min(max, +e.target.value || 0)))}
            onBlur={onCommit}
            className={`w-14 px-2 py-1 border rounded text-xs text-center outline-none ${t.input} focus:border-indigo-400`} />
        </div>
      )}
    </div>
  );
}

/* Toggle switch — knob LEFT when off, RIGHT when on. Uses left positioning so
   the knob always stays inside the track regardless of theme/border quirks. */
function Toggle({ on, theme, onChange }: { on: boolean; theme: 'light' | 'dark'; onChange: () => void }) {
  return (
    <button onClick={onChange} type="button"
      className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
        on
          ? 'bg-indigo-500'
          : (theme === 'dark' ? 'bg-[#334155]' : 'bg-gray-300')
      }`}>
      <span
        className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-all duration-200"
        style={{ left: on ? '22px' : '2px' }} />
    </button>
  );
}

/* ─── ExportModal — "Export Your Design" UI (screenshot 2) ───
   Two-step modal:
   1. User picks format + quality + filename
   2. Clicking Continue → shows DownloadInfoModal with the credit breakdown
   3. User confirms → onConfirm(opts) fires
   For admins, step 2 is skipped and downloads are always free. */
function ExportModal({ theme, t, user, templateId, defaultName, canvasW, canvasH, isAdmin, onClose, onConfirm }: {
  theme: 'light' | 'dark';
  t: any;
  user: any;
  templateId: string | null;
  defaultName: string;
  canvasW: number;
  canvasH: number;
  isAdmin: boolean;
  onClose: () => void;
  onConfirm: (opts: { format: 'png' | 'jpg'; quality: 1 | 2 | 3; fileName: string; deductCredits: boolean }) => void;
}) {
  const [fileName, setFileName] = useState(defaultName || 'Untitled Design');
  const [format, setFormat] = useState<'png' | 'jpg'>('jpg');
  const [quality, setQuality] = useState<1 | 2 | 3>(2);
  const [copied, setCopied] = useState(false);
  const [showInfo, setShowInfo] = useState(false);

  /* Subscription check — downloads are gated by the user's Pro subscription, NOT
     by AI coins. AI coins are a separate balance for AI image generation only.
     A Pro plan is considered active if the user has plan == 'pro'/'premium' AND
     their proValidUntil timestamp is in the future. */
  const now = Date.now();
  const hasValidSubscription = (
    (user?.plan === 'pro' || user?.plan === 'premium') &&
    (!user?.proValidUntil || user.proValidUntil > now)
  );
  const isPro = hasValidSubscription;
  const aiCoins = user?.aiCoins ?? user?.coins ?? 0;
  const shareUrl = templateId
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/editor?template=${templateId}`
    : '';

  /* Subscription-based download model:
     - Admins: always free (testing / template-creation)
     - Pro subscribers (active): always free (their subscription pays for unlimited downloads)
     - Free users / expired Pro: blocked — must subscribe to download
     Downloads do NOT consume aiCoins. Those are reserved for AI generation. */
  const canDownload = isAdmin || isPro;

  const copyShare = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Link copied');
      setTimeout(() => setCopied(false), 2000);
    } catch { toast.error('Could not copy'); }
  };

  const handleContinue = () => {
    if (!fileName.trim()) return toast.error('Please enter a file name');
    // Admins + active Pro subscribers download free
    if (canDownload) {
      onConfirm({ format, quality, fileName: fileName.trim(), deductCredits: false });
      return;
    }
    // Free user → show the subscription upsell instead of attempting download
    setShowInfo(true);
  };

  const handleConfirmDownload = () => {
    setShowInfo(false);
    onConfirm({ format, quality, fileName: fileName.trim(), deductCredits: false });
  };

  return (
    <>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className={`relative w-full max-w-2xl ${theme === 'dark' ? 'bg-[#1e293b] border-[#334155]' : 'bg-white border-gray-200'} border rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col`}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className={`flex items-start justify-between px-6 py-5 border-b ${theme === 'dark' ? 'border-[#334155]' : 'border-gray-100'}`}>
            <div>
              <h2 className={`font-bold text-xl ${t.text}`}>Export Your Design</h2>
              <p className={`text-sm ${t.textMuted} mt-0.5`}>Choose your preferred format and settings</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 bg-amber-100 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-full">
                <Sparkles className="w-3.5 h-3.5" /> Pro Quality
              </span>
              <button onClick={onClose} className={`p-1.5 rounded ${t.btnIcon}`}>
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="overflow-y-auto px-6 py-5 space-y-5">
            {/* File name */}
            <div>
              <label className={`block text-sm font-semibold ${t.text} mb-2`}>File Name</label>
              <input
                type="text"
                value={fileName}
                onChange={e => setFileName(e.target.value)}
                placeholder="my-thumbnail"
                className={`w-full px-4 py-3 border rounded-lg outline-none text-sm ${t.input} focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100`}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Format */}
              <div>
                <label className={`flex items-center gap-2 text-sm font-semibold ${t.text} mb-2`}>
                  <ImageIcon className="w-4 h-4" /> File Format
                </label>
                <select
                  value={format}
                  onChange={e => setFormat(e.target.value as 'png' | 'jpg')}
                  className={`w-full px-4 py-3 border rounded-lg outline-none text-sm ${t.input} focus:border-indigo-400 cursor-pointer appearance-none`}
                  style={{ backgroundImage: 'url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23999%22 stroke-width=%222%22%3E%3Cpath d=%22M6 9l6 6 6-6%22/%3E%3C/svg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center', backgroundSize: '16px' }}
                >
                  <option value="jpg">Normal JPG</option>
                  <option value="png">High-quality PNG</option>
                </select>
              </div>

              {/* Quality */}
              <div>
                <label className={`block text-sm font-semibold ${t.text} mb-2`}>Quality</label>
                <select
                  value={quality}
                  onChange={e => setQuality(+e.target.value as 1 | 2 | 3)}
                  className={`w-full px-4 py-3 border rounded-lg outline-none text-sm ${t.input} focus:border-indigo-400 cursor-pointer appearance-none`}
                  style={{ backgroundImage: 'url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23999%22 stroke-width=%222%22%3E%3Cpath d=%22M6 9l6 6 6-6%22/%3E%3C/svg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center', backgroundSize: '16px' }}
                >
                  <option value={1}>1x (Standard)</option>
                  <option value={2}>2x (Recommended)</option>
                  <option value={3}>3x (Maximum)</option>
                </select>
              </div>
            </div>

            {/* Export size */}
            <div>
              <label className={`block text-sm font-semibold ${t.text} mb-2`}>Export Size</label>
              <div className={`px-4 py-3 border rounded-lg text-sm ${t.input}`}>
                {canvasW * quality} × {canvasH * quality} px
              </div>
            </div>

            {/* Share template URL */}
            {templateId && (
              <div>
                <label className={`flex items-center gap-2 text-sm font-semibold ${t.text} mb-2`}>
                  <Share2 className="w-4 h-4" /> Share Template
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={shareUrl}
                    readOnly
                    onClick={e => (e.target as HTMLInputElement).select()}
                    className={`flex-1 px-3 py-2.5 border rounded-lg text-xs outline-none ${t.input}`}
                  />
                  <button onClick={copyShare}
                    className={`w-11 h-11 rounded-lg flex items-center justify-center ${t.btn}`}>
                    {copied ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className={`text-[11px] ${t.textMuted} mt-1.5`}>Share this link to let others use your template</p>
              </div>
            )}

            {/* Subscription status — explains the download policy */}
            {!isAdmin && !isPro && (
              <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200">
                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                  <Crown className="w-5 h-5 text-amber-600" />
                </div>
                <div className="flex-1">
                  <p className="text-sm text-amber-900 font-semibold">Pro subscription required</p>
                  <p className="text-xs text-amber-800/80 mt-0.5">
                    Unlimited HD downloads with any Pro plan (₹699/mo). AI features sold separately.
                  </p>
                </div>
              </div>
            )}
            {!isAdmin && isPro && (
              <div className="flex items-center gap-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                </div>
                <div className="flex-1">
                  <p className="text-sm text-emerald-900 font-semibold">Pro Active — unlimited downloads</p>
                  {user?.proValidUntil && (
                    <p className="text-xs text-emerald-800/80 mt-0.5">
                      Valid until {new Date(user.proValidUntil).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className={`px-6 py-4 border-t ${theme === 'dark' ? 'border-[#334155]' : 'border-gray-100'} flex justify-end gap-2`}>
            <button onClick={onClose} className={`px-5 py-2.5 rounded-lg ${t.btn} font-semibold text-sm`}>
              Cancel
            </button>
            <button onClick={handleContinue}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg text-white font-semibold text-sm shadow-md"
              style={{ background: 'linear-gradient(135deg, #312e81, #4338ca)' }}>
              <Download className="w-4 h-4" />
              {canDownload ? 'Download' : 'Continue'}
            </button>
          </div>
        </motion.div>
      </div>

      {/* Confirmation step — only shown for paid downloads */}
      <AnimatePresence>
        {showInfo && (
          <SubscribeUpsellModal
            theme={theme}
            t={t}
            onCancel={() => setShowInfo(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/* ─── SubscribeUpsellModal — shown when a free user tries to download ───
   Downloads are gated behind an active Pro subscription (₹699/2999/3699).
   This modal explains the gate and routes the user to /pricing. */
function SubscribeUpsellModal({ theme, t, onCancel }: {
  theme: 'light' | 'dark';
  t: any;
  onCancel: () => void;
}) {
  const router = useRouter();
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onCancel} />

      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className={`relative w-full max-w-md ${theme === 'dark' ? 'bg-[#1e293b]' : 'bg-white'} rounded-2xl shadow-2xl overflow-hidden`}
        onClick={e => e.stopPropagation()}
      >
        {/* Hero gradient header */}
        <div
          className="px-6 py-7 text-white text-center"
          style={{ background: 'linear-gradient(135deg, #312e81, #4338ca, #6366f1)' }}
        >
          <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-white/15 backdrop-blur flex items-center justify-center">
            <Crown className="w-7 h-7" />
          </div>
          <h3 className="font-black text-xl">Subscribe to download</h3>
          <p className="text-white/80 text-sm mt-1">Unlimited HD downloads with any Pro plan</p>
        </div>

        <div className="p-6 space-y-4">
          {/* Plan summary */}
          <div className="space-y-2">
            <div className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 transition-colors">
              <div className="w-2 h-2 rounded-full bg-indigo-500 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className={`font-bold ${t.text}`}>Monthly</p>
                <p className={`text-xs ${t.textMuted}`}>30 days unlimited downloads</p>
              </div>
              <p className="font-black text-indigo-600">₹699</p>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-lg border-2 border-indigo-500 bg-indigo-50/30 relative">
              <span className="absolute -top-2 right-3 bg-indigo-600 text-white text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">Best Value</span>
              <div className="w-2 h-2 rounded-full bg-indigo-500 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className={`font-bold ${t.text}`}>6 Months</p>
                <p className={`text-xs ${t.textMuted}`}>180 days · Save 30%</p>
              </div>
              <p className="font-black text-indigo-600">₹2,999</p>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 transition-colors">
              <div className="w-2 h-2 rounded-full bg-indigo-500 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className={`font-bold ${t.text}`}>Yearly</p>
                <p className={`text-xs ${t.textMuted}`}>365 days · Save 56%</p>
              </div>
              <p className="font-black text-indigo-600">₹3,699</p>
            </div>
          </div>

          <p className={`text-xs text-center ${t.textMuted}`}>
            AI image generation uses a separate balance (1 coin per image)
          </p>
        </div>

        {/* Footer */}
        <div className={`px-6 py-4 border-t ${theme === 'dark' ? 'border-[#334155]' : 'border-gray-100'} flex justify-end gap-2`}>
          <button onClick={onCancel} className={`px-5 py-2.5 rounded-lg ${t.btn} font-semibold text-sm`}>
            Not now
          </button>
          <button
            onClick={() => { onCancel(); router.push('/pricing'); }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-white font-semibold text-sm shadow-md"
            style={{ background: 'linear-gradient(135deg, #312e81, #4338ca)' }}
          >
            <Crown className="w-4 h-4" />
            View plans
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default withAuth(EditorPage);
