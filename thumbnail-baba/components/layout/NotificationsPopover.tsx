'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Bell, Calendar, RefreshCw, Megaphone, Sparkles } from 'lucide-react';
import { collection, query, orderBy, limit, getDocs, deleteDoc, doc, type Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

interface Notification {
  id: string;
  title: string;
  body?: string;
  icon?: 'bell' | 'megaphone' | 'sparkles';
  createdAt?: Timestamp | { seconds: number } | Date | string;
}

interface Props {
  onClose: () => void;
  /* Optional ref to the bell button so we can detect outside-click and exclude
     the bell from "outside" (so clicking the bell doesn't re-open the popup). */
  anchorRef?: React.RefObject<HTMLElement>;
}

const ICON_MAP = {
  bell:      Bell,
  megaphone: Megaphone,
  sparkles:  Sparkles,
};

/* Format a Firestore timestamp / Date / string into a short pretty date. */
function formatTime(t: Notification['createdAt']): string {
  if (!t) return '';
  let d: Date;
  if (t instanceof Date) d = t;
  else if (typeof t === 'string') d = new Date(t);
  else if (typeof (t as any).toDate === 'function') d = (t as any).toDate();
  else if (typeof (t as any).seconds === 'number') d = new Date((t as any).seconds * 1000);
  else return '';

  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const min = 60 * 1000;
  const hour = 60 * min;
  const day = 24 * hour;

  if (diff < 60_000) return 'Just now';
  if (diff < hour) return `${Math.floor(diff / min)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 2 * day) return 'Yesterday';

  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/* Per-user dismissed notification IDs, persisted to localStorage so a cut sticks
   across reopens even when the server-side delete is blocked by Firestore rules
   (these are shared/announcement docs, so a normal user usually can't delete them). */
const DISMISSED_KEY = 'tb_dismissed_notifs';
function loadDismissed(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try { return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]')); }
  catch { return new Set(); }
}
function saveDismissed(s: Set<string>) {
  try { localStorage.setItem(DISMISSED_KEY, JSON.stringify([...s])); } catch {}
}

export default function NotificationsPopover({ onClose, anchorRef }: Props) {
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cuttingId, setCuttingId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  /* Dismissed IDs (lazy-loaded once from localStorage). */
  const dismissedRef = useRef<Set<string> | null>(null);
  if (dismissedRef.current === null) dismissedRef.current = loadDismissed();

  const fetchNotifs = async () => {
    try {
      const snap = await getDocs(query(
        collection(db, 'notifications'),
        orderBy('createdAt', 'desc'),
        limit(20),
      ));
      const docs = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as Notification))
        .filter(n => !dismissedRef.current!.has(n.id));
      setNotifs(docs);
    } catch {
      // Firestore unavailable / no collection — just show the empty state
      setNotifs([]);
    }
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      await fetchNotifs();
      setLoading(false);
    })();
  }, []);

  /* Close on outside click (excluding the panel and the anchor button) */
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [onClose, anchorRef]);

  /* Close on Escape */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  /* Dismiss a notification.
     - Removed from the UI immediately (optimistic) AND persisted to localStorage,
       so it never "stays" and never comes back on reopen — even if the server
       delete is denied by rules.
     - Removal is animated via AnimatePresence, which keeps the clicked node
       mounted through the click cycle so the parent's outside-click handler
       doesn't see a detached node and close the whole popover. */
  const handleCut = async (id: string) => {
    setCuttingId(id);
    dismissedRef.current!.add(id);
    saveDismissed(dismissedRef.current!);
    setNotifs(prev => prev.filter(item => item.id !== id));
    try {
      await deleteDoc(doc(db, 'notifications', id));
    } catch {
      // Server delete blocked — fine, it stays dismissed for this user via localStorage.
    } finally {
      setCuttingId(null);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchNotifs();
    setTimeout(() => setRefreshing(false), 400); // keep spinner visible briefly
  };

  return (
    <motion.div
      ref={panelRef}
      initial={{ opacity: 0, y: -8, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.97 }}
      transition={{ duration: 0.18 }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="
        fixed left-3 right-3 top-[4.5rem]
        sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2
        w-auto sm:w-[360px]
        max-h-[calc(100dvh-6rem)] sm:max-h-[520px]
        flex flex-col
        bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-50
      "
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
        <div>
          <h3 className="font-bold text-gray-900">Notifications</h3>
          {notifs.length > 0 && (
            <p className="text-xs text-gray-500 mt-0.5">
              {notifs.length} unread {notifs.length === 1 ? 'item' : 'items'}
            </p>
          )}
        </div>
        <button
          onClick={onClose}
          className="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-500 flex items-center justify-center flex-shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <div className="p-5 space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <div className="w-10 h-10 rounded-lg bg-gray-100 animate-pulse flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-3/4 bg-gray-100 rounded animate-pulse" />
                  <div className="h-3 w-1/2 bg-gray-100 rounded animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : notifs.length === 0 ? (
          <div className="text-center py-12 px-5">
            <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-indigo-50 flex items-center justify-center">
              <Bell className="w-7 h-7 text-indigo-300" />
            </div>
            <p className="text-sm font-bold text-gray-900">No notifications yet</p>
            <p className="text-xs text-gray-500 mt-1">We&apos;ll let you know when there&apos;s something new.</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            <AnimatePresence initial={false}>
              {notifs.map((n) => {
                const Icon = ICON_MAP[n.icon || 'bell'] || Bell;
                return (
                  <motion.li
                    key={n.id}
                    layout
                    initial={false}
                    exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0 }}
                    transition={{ duration: 0.2, ease: 'easeInOut' }}
                    className="px-5 py-4 hover:bg-indigo-50/30 transition-colors overflow-hidden"
                  >
                    <div className="flex gap-3 items-start">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm"
                        style={{ background: `linear-gradient(135deg, ${indigo.light}, ${indigo.base})` }}
                      >
                        <Icon className="w-5 h-5 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-bold text-gray-900 text-sm leading-snug">{n.title}</p>
                          <button
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleCut(n.id); }}
                            disabled={cuttingId === n.id}
                            className="w-7 h-7 rounded-full hover:bg-gray-100 text-indigo-600 hover:text-indigo-700 flex items-center justify-center flex-shrink-0 disabled:opacity-50"
                            aria-label="Dismiss notification"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {n.body && (
                          <p className="text-sm text-gray-600 mt-1 leading-snug">{n.body}</p>
                        )}
                        <div className="flex items-center gap-1.5 mt-2 text-gray-400">
                          <Calendar className="w-3 h-3" />
                          <span className="text-[11px] font-medium">{formatTime(n.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* Footer — refresh */}
      <button
        onClick={handleRefresh}
        disabled={refreshing}
        className="w-full px-5 py-3.5 border-t border-gray-100 flex items-center justify-center gap-2 font-semibold text-sm transition-colors disabled:opacity-50 hover:bg-indigo-50 flex-shrink-0"
        style={{ color: indigo.base }}
      >
        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        Refresh notifications
      </button>
    </motion.div>
  );
}