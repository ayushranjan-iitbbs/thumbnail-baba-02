'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { X, Bookmark, Copy, Check, ImageIcon, Lock } from 'lucide-react';
import toast from 'react-hot-toast';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

interface TemplateInfo {
  id: string;
  title: string;
  category?: string;
  thumbnail?: string;
  url?: string;
  isPro?: boolean;
  width?: number;
  height?: number;
}

interface Props {
  template: TemplateInfo;
  onClose: () => void;
  /* Called when user clicks "Use this Template". Parent decides whether the
     user has enough credits — if they do, navigate to /editor; if not, open
     the insufficient-credits modal. */
  onUse: (tmpl: TemplateInfo) => void;
}

export default function TemplatePreviewModal({ template, onClose, onUse }: Props) {
  const [bookmarked, setBookmarked] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/editor?template=${template.id}`;
  const w = template.width || 1920;
  const h = template.height || 1080;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Link copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.18 }}
        className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-8 py-4 sm:py-5 border-b border-gray-100 bg-gray-50">
          <h2 className="font-black text-lg sm:text-2xl text-gray-900 truncate flex-1 uppercase">
            {template.title || 'Untitled Template'}
          </h2>
          <button
            onClick={() => { setBookmarked(v => !v); toast.success(bookmarked ? 'Removed bookmark' : 'Bookmarked'); }}
            className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors flex-shrink-0 ${
              bookmarked
                ? 'border-indigo-500 bg-indigo-50 text-indigo-600'
                : 'border-gray-200 hover:border-gray-300 text-gray-500'
            }`}
            aria-label="Bookmark"
          >
            <Bookmark className={`w-5 h-5 ${bookmarked ? 'fill-current' : ''}`} />
          </button>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-lg hover:bg-gray-100 text-gray-500 flex items-center justify-center flex-shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8 p-5 sm:p-8 overflow-y-auto">
          {/* Preview image */}
          <div className="bg-gray-50 rounded-2xl p-5 flex items-center justify-center">
            <div className="relative w-full overflow-hidden rounded-xl shadow-lg" style={{ aspectRatio: `${w} / ${h}` }}>
              {(template.thumbnail || template.url) ? (
                <img
                  src={template.thumbnail || template.url}
                  alt={template.title || ''}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gray-100 flex items-center justify-center">
                  <ImageIcon className="w-12 h-12 text-gray-300" />
                </div>
              )}
              {template.isPro && (
                <span className="absolute top-3 left-3 flex items-center gap-1 bg-amber-500 text-white text-[11px] font-black px-2.5 py-1 rounded-full shadow">
                  <Lock className="w-3 h-3" /> PRO
                </span>
              )}
            </div>
          </div>

          {/* Right column: details + share + CTA */}
          <div className="flex flex-col gap-5">
            {/* Detail rows */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <span className="text-gray-500 text-sm">Type</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-900 text-sm">
                    {template.isPro ? 'Pro Template' : 'Free Template'}
                  </span>
                  {template.isPro && (
                    <span className="bg-amber-500 text-white text-[10px] font-black px-2 py-0.5 rounded-md">PRO</span>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <span className="text-gray-500 text-sm">Category</span>
                <span className="font-bold text-gray-900 text-sm capitalize">{template.category || 'General'}</span>
              </div>
              <div className="flex items-center justify-between pb-1">
                <span className="text-gray-500 text-sm">Size</span>
                <span className="font-bold text-gray-900 text-sm">{w} × {h}px</span>
              </div>
            </div>

            {/* Share box */}
            <div className="bg-gray-50 rounded-xl p-4">
              <p className="font-bold text-gray-900 mb-2.5 text-sm">Share Template</p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={shareUrl}
                  readOnly
                  onClick={e => (e.target as HTMLInputElement).select()}
                  className="flex-1 bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-600 outline-none"
                />
                <button
                  onClick={copyUrl}
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-white flex-shrink-0"
                  style={{ background: 'linear-gradient(135deg, #f97316, #ef4444)' }}
                  aria-label="Copy link"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Use this Template */}
            <button
              onClick={() => onUse(template)}
              className="w-full py-4 rounded-xl text-white font-bold text-base shadow-lg hover:shadow-xl transition-all"
              style={{ background: `linear-gradient(135deg, ${indigo.light}, ${indigo.mid})` }}
            >
              Use this Template
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}