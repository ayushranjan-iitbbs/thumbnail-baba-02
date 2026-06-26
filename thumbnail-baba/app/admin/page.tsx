'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileImage, Shapes, Palette, Type, Smile, Users,
  TrendingUp, Search, Eye, Trash2, Edit3, Plus, Upload,
  Image as ImageIcon, ArrowUpRight, MoreHorizontal, Filter,
  ChevronRight, ChevronDown, AlertCircle, X, Loader2, Save, Bell, Megaphone, Sparkles, Calendar, Tag,
} from 'lucide-react';
import Link from 'next/link';
import {
  collection, getDocs, addDoc, setDoc, deleteDoc, doc, updateDoc,
  query, orderBy, limit, serverTimestamp, where,
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { auth, db, storage } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import { withAdmin } from '@/components/providers/withAuth';
import { CATEGORIES } from '@/lib/constants';
import Navbar from '@/components/layout/Navbar';
import toast from 'react-hot-toast';



const indigo = {
  dark: '#1e1b4b',
  mid: '#312e81',
  base: '#4338ca',
  light: '#6366f1',
};

type Tab = 'overview' | 'templates' | 'shapes' | 'pngs' | 'icons' | 'backgrounds' | 'fonts3d' | 'textstyles' | 'users' | 'coupons' | 'notifications';

const NAV_ITEMS: { id: Tab; label: string; icon: any; description?: string }[] = [
  { id: 'overview',      label: 'Overview',     icon: TrendingUp },
  { id: 'templates',     label: 'Templates',    icon: FileImage,    description: 'Full design templates users can clone' },
  { id: 'shapes',        label: 'Shapes',       icon: Shapes,       description: 'Geometric shapes (circle, square, star, arrows…)' },
  { id: 'pngs',          label: 'PNG Elements', icon: ImageIcon,    description: 'Transparent PNG decorations & graphics' },
  { id: 'icons',         label: 'Icons',        icon: Smile,        description: 'Small UI icons & emoji stickers' },
  { id: 'backgrounds',   label: 'Backgrounds',  icon: Palette,      description: 'Full-canvas background images' },
  { id: 'fonts3d',       label: '3D Fonts',     icon: Type,         description: 'Hindi/English 3D fonts (.ttf or preset SVG)' },
  { id: 'textstyles',    label: 'Text Styles',  icon: Sparkles,     description: 'Pre-styled editable text templates (Canva-style)' },
  { id: 'users',         label: 'Users',        icon: Users },
  { id: 'coupons',       label: 'Coupons',      icon: Tag,          description: 'Create and manage coupon codes' },
  { id: 'notifications', label: 'Notifications',icon: Bell },
];

/* Maps the Tab key to its Firestore collection name. */
const TAB_TO_COLLECTION: Record<string, string> = {
  templates:   'templates',
  shapes:      'shapes',
  pngs:        'pngElements',
  icons:       'icons',
  backgrounds: 'backgrounds',
  fonts3d:     'fonts',
  textstyles:  'textStyles',
};

/* Human-readable singular labels for each tab. Used in modal titles, empty
   states ("Upload first X"), and toolbar buttons ("Upload X"). */
const TAB_LABEL_SINGULAR: Record<string, string> = {
  templates:   'template',
  shapes:      'shape',
  pngs:        'PNG element',
  icons:       'icon',
  backgrounds: 'background',
  fonts3d:     '3D font',
  textstyles:  'text style',
};
const labelOf = (t: string) => TAB_LABEL_SINGULAR[t] || t;

interface Item {
  id: string;
  title?: string;
  name?: string;
  thumbnail?: string;
  url?: string;
  category?: string;
  isPro?: boolean;
  published?: boolean;
  storagePath?: string;
  createdAt?: any;
}

interface Stats {
  templates: number; shapes: number; pngElements: number; icons: number;
  backgrounds: number; fonts: number; textStyles: number;
  users: number; coupons: number; drafts: number;
}

function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('overview');
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<Stats>({ templates: 0, shapes: 0, pngElements: 0, icons: 0, backgrounds: 0, fonts: 0, textStyles: 0, users: 0, coupons: 0, drafts: 0 });
  const [search, setSearch] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [editItem, setEditItem] = useState<Item | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<Item | null>(null);
  const { user } = useAuthStore();

  /* Load stats — counts docs in each collection */
  const loadStats = async () => {
    try {
      const collections: (keyof Stats)[] = ['templates', 'shapes', 'pngElements', 'icons', 'backgrounds', 'fonts', 'textStyles', 'users', 'coupons'];
      const counts: any = { drafts: 0 };
      for (const c of collections) {
        try {
          const snap = await getDocs(collection(db, c));
          counts[c] = snap.size;
        } catch { counts[c] = 0; }
      }
      try {
        const draftSnap = await getDocs(query(collection(db, 'templates'), where('published', '==', false)));
        counts.drafts = draftSnap.size;
      } catch {}
      setStats(counts);
    } catch (e) { console.warn(e); }
  };

  useEffect(() => { loadStats(); }, []);

  /* Load items for active tab */
  const loadItems = async () => {
    if (tab === 'overview' || tab === 'users' || tab === 'coupons' || tab === 'notifications') return;
    const collName = TAB_TO_COLLECTION[tab];
    if (!collName) return;
    setLoading(true);
    try {
      const q = query(collection(db, collName), orderBy('createdAt', 'desc'), limit(100));
      const snap = await getDocs(q);
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as Item)));
    } catch (e) {
      console.warn(e);
      setItems([]);
    } finally { setLoading(false); }
  };

  useEffect(() => { loadItems(); }, [tab]);

  /* DELETE */
  const handleDelete = async (item: Item) => {
    try {
      // Delete from Firestore
      await deleteDoc(doc(db, tab, item.id));
      // Try to delete from Storage too (best effort)
      if (item.storagePath) {
        try {
          await deleteObject(storageRef(storage, item.storagePath));
        } catch {}
      }
      setItems(prev => prev.filter(i => i.id !== item.id));
      setDeleteConfirm(null);
      loadStats();
      toast.success('Deleted successfully');
    } catch (e: any) {
      toast.error(e.message || 'Delete failed');
    }
  };

  const filteredItems = items.filter(i =>
    !search || (i.title || i.name || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="min-h-screen bg-[#fafafa]">
      <Navbar />

      <div className="flex">
        {/* SIDEBAR */}
        <aside className="hidden md:flex w-60 flex-col border-r border-gray-200 bg-white sticky top-16 self-start" style={{ height: 'calc(100vh - 64px)' }}>
          <div className="px-5 py-5 border-b border-gray-100">
            <p className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">Admin Console</p>
            <p className="text-sm text-gray-900 font-semibold mt-0.5 truncate">{user?.displayName || 'Admin'}</p>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-0.5">
            {NAV_ITEMS.map(item => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`}
                >
                  <item.icon className={`w-4 h-4 ${active ? 'text-indigo-600' : 'text-gray-400'}`} />
                  <span>{item.label}</span>
                  {item.id === 'templates' && stats.drafts > 0 && (
                    <span className="ml-auto text-[10px] font-semibold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">{stats.drafts}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-gray-100 p-3">
            <Link href="/" className="flex items-center gap-2 px-3 py-2 text-xs text-gray-500 hover:text-gray-700 transition-colors">
              <ArrowUpRight className="w-3.5 h-3.5" /> View public site
            </Link>
          </div>
        </aside>

        {/* MAIN */}
        <div className="flex-1 min-w-0">

          {/* Header */}
          <div className="border-b border-gray-200 bg-white sticky top-16 z-20">
            <div className="px-6 py-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-1">
                    <span>Admin</span>
                    <ChevronRight className="w-3 h-3" />
                    <span className="text-gray-900 font-medium">
                      {NAV_ITEMS.find(n => n.id === tab)?.label || tab}
                    </span>
                  </div>
                  <h1 className="text-xl font-bold text-gray-900">
                    {tab === 'overview' ? 'Dashboard' : NAV_ITEMS.find(n => n.id === tab)?.label || tab}
                  </h1>
                  {NAV_ITEMS.find(n => n.id === tab)?.description && (
                    <p className="text-xs text-gray-500 mt-1">
                      {NAV_ITEMS.find(n => n.id === tab)?.description}
                    </p>
                  )}
                </div>

                {tab === 'templates' && (
                  <Link
                    href="/editor?admin=true&publish=true"
                    className="flex items-center gap-1.5 text-white font-semibold px-4 py-2 rounded-lg text-sm transition-all shadow-sm hover:shadow-md"
                    style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
                  >
                    <Plus className="w-4 h-4" />
                    Create Template
                  </Link>
                )}
                {(tab === 'shapes' || tab === 'pngs' || tab === 'icons' || tab === 'backgrounds' || tab === 'fonts3d' || tab === 'textstyles') && (
                  <button
                    onClick={() => setShowUpload(true)}
                    className="flex items-center gap-1.5 text-white font-semibold px-4 py-2 rounded-lg text-sm transition-all shadow-sm hover:shadow-md"
                    style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
                  >
                    <Upload className="w-4 h-4" />
                    Upload {labelOf(tab)}
                  </button>
                )}
              </div>

              {/* Mobile nav */}
              <div className="md:hidden flex gap-1 overflow-x-auto scrollbar-hide mt-4 -mx-6 px-6">
                {NAV_ITEMS.map(item => (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      tab === item.id ? 'bg-indigo-50 text-indigo-700' : 'text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    <item.icon className="w-3.5 h-3.5" /> {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Body */}
          <div className="p-6 max-w-7xl mx-auto">

            {/* OVERVIEW */}
            {tab === 'overview' && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                <div>
                  <p className="text-gray-500 text-sm">Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'},</p>
                  <h2 className="text-2xl font-bold text-gray-900 mt-0.5">{user?.displayName?.split(' ')[0] || 'Admin'}</h2>
                  <p className="text-gray-500 text-sm mt-1">Here&apos;s what&apos;s happening on Thumbnail BABA today.</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <StatCard label="Total Templates" value={stats.templates} accent="indigo" />
                  <StatCard label="Total Users" value={stats.users} accent="violet" />
                  <StatCard label="Total Coupons" value={stats.coupons} accent="emerald" />
                  <StatCard label="Assets" value={stats.shapes + stats.pngElements + stats.icons + stats.backgrounds + stats.fonts + stats.textStyles} accent="cyan" />
                  <StatCard label="Drafts" value={stats.drafts} accent="amber" badge={stats.drafts > 0} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 bg-white border border-gray-200 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-gray-900 font-semibold">Quick actions</h3>
                      <p className="text-xs text-gray-400">Common tasks</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Link href="/editor?admin=true&publish=true" className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all group">
                        <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}>
                          <Edit3 className="w-4 h-4 text-white" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 text-sm">Create new template</p>
                          <p className="text-gray-500 text-xs mt-0.5">Design in editor and publish</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 mt-1" />
                      </Link>

                      <button onClick={() => { setTab('shapes'); setShowUpload(true); }} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all text-left group">
                        <div className="w-9 h-9 rounded-lg bg-pink-100 flex items-center justify-center flex-shrink-0">
                          <Shapes className="w-4 h-4 text-pink-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 text-sm">Upload shape</p>
                          <p className="text-gray-500 text-xs mt-0.5">Geometric shapes, banners</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 mt-1" />
                      </button>

                      <button onClick={() => { setTab('pngs'); setShowUpload(true); }} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all text-left group">
                        <div className="w-9 h-9 rounded-lg bg-sky-100 flex items-center justify-center flex-shrink-0">
                          <ImageIcon className="w-4 h-4 text-sky-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 text-sm">Upload PNG element</p>
                          <p className="text-gray-500 text-xs mt-0.5">Transparent decorations</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 mt-1" />
                      </button>

                      <button onClick={() => { setTab('icons'); setShowUpload(true); }} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all text-left group">
                        <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
                          <Smile className="w-4 h-4 text-amber-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 text-sm">Upload icon</p>
                          <p className="text-gray-500 text-xs mt-0.5">Small UI icons</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 mt-1" />
                      </button>

                      <button onClick={() => { setTab('backgrounds'); setShowUpload(true); }} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all text-left group">
                        <div className="w-9 h-9 rounded-lg bg-rose-100 flex items-center justify-center flex-shrink-0">
                          <Palette className="w-4 h-4 text-rose-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 text-sm">Upload background</p>
                          <p className="text-gray-500 text-xs mt-0.5">Full-canvas images</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 mt-1" />
                      </button>

                      <button onClick={() => { setTab('fonts3d'); setShowUpload(true); }} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all text-left group">
                        <div className="w-9 h-9 rounded-lg bg-emerald-100 flex items-center justify-center flex-shrink-0">
                          <Type className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 text-sm">Upload 3D font</p>
                          <p className="text-gray-500 text-xs mt-0.5">Hindi/English fonts</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 mt-1" />
                      </button>

                      <button onClick={() => { setTab('textstyles'); setShowUpload(true); }} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all text-left group">
                        <div className="w-9 h-9 rounded-lg bg-violet-100 flex items-center justify-center flex-shrink-0">
                          <Sparkles className="w-4 h-4 text-violet-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 text-sm">Upload text style</p>
                          <p className="text-gray-500 text-xs mt-0.5">Pre-styled editable text</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 mt-1" />
                      </button>

                      <button onClick={() => setTab('users')} className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all text-left group">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                          <Users className="w-4 h-4 text-slate-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900 text-sm">Manage users</p>
                          <p className="text-gray-500 text-xs mt-0.5">View all registered users</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 mt-1" />
                      </button>
                    </div>
                  </div>

                  <div className="bg-gradient-to-br from-indigo-50 to-violet-50 border border-indigo-100 rounded-xl p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center">
                        <AlertCircle className="w-4 h-4 text-indigo-600" />
                      </div>
                      <h3 className="text-gray-900 font-semibold text-sm">Best practices</h3>
                    </div>
                    <ul className="space-y-2.5 text-xs text-gray-600">
                      <li className="flex gap-2"><span className="text-indigo-400">•</span><span>Templates are designed in the editor and published — never uploaded as static images</span></li>
                      <li className="flex gap-2"><span className="text-indigo-400">•</span><span>Use clear, descriptive titles when publishing</span></li>
                      <li className="flex gap-2"><span className="text-indigo-400">•</span><span>Mark premium content as <strong>PRO</strong> to gate it behind paid plans</span></li>
                      <li className="flex gap-2"><span className="text-indigo-400">•</span><span>Drafts let you save work-in-progress without publishing</span></li>
                    </ul>
                  </div>
                </div>
              </motion.div>
            )}

            {/* TEMPLATES */}
            {tab === 'templates' && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <Toolbar search={search} setSearch={setSearch} placeholder="Search templates..." />
                {loading ? <SkeletonGrid /> : filteredItems.length === 0 ? (
                  <EmptyState
                    icon={FileImage}
                    title={search ? 'No templates match your search' : 'No templates yet'}
                    desc={search ? 'Try a different keyword.' : 'Click "Create Template" to design your first one.'}
                    action={!search ? (
                      <Link href="/editor?admin=true&publish=true" className="inline-flex items-center gap-1.5 text-white font-semibold px-5 py-2 rounded-lg text-sm shadow-sm" style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}>
                        <Plus className="w-4 h-4" /> Create your first template
                      </Link>
                    ) : null}
                  />
                ) : (
                  <ItemGrid
                    items={filteredItems}
                    onDelete={(item) => setDeleteConfirm(item)}
                    onEdit={(item) => setEditItem(item)}
                    editPath={(id) => `/editor?template=${id}&admin=true`}
                  />
                )}
              </motion.div>
            )}

            {/* ASSETS */}
            {(tab === 'shapes' || tab === 'pngs' || tab === 'icons' || tab === 'backgrounds' || tab === 'fonts3d' || tab === 'textstyles') && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <Toolbar search={search} setSearch={setSearch} placeholder={`Search ${tab}...`} />
                {loading ? <SkeletonGrid /> : filteredItems.length === 0 ? (
                  <EmptyState
                    icon={
                      tab === 'shapes'      ? Shapes :
                      tab === 'pngs'        ? ImageIcon :
                      tab === 'icons'       ? Smile :
                      tab === 'backgrounds' ? Palette :
                      tab === 'fonts3d'     ? Type :
                      tab === 'textstyles'  ? Sparkles : Shapes
                    }
                    title={search ? `No ${tab} match your search` : `No ${tab} yet`}
                    desc={search ? 'Try a different keyword.' : `Upload your first ${labelOf(tab)} to get started.`}
                    action={!search ? (
                      <button onClick={() => setShowUpload(true)} className="inline-flex items-center gap-1.5 text-white font-semibold px-5 py-2 rounded-lg text-sm shadow-sm" style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}>
                        <Upload className="w-4 h-4" /> Upload first {labelOf(tab)}
                      </button>
                    ) : null}
                  />
                ) : (
                  <ItemGrid
                    items={filteredItems}
                    onDelete={(item) => setDeleteConfirm(item)}
                    onEdit={(item) => setEditItem(item)}
                  />
                )}
              </motion.div>
            )}

            {tab === 'users' && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <UsersTable search={search} setSearch={setSearch} />
              </motion.div>
            )}

            {tab === 'coupons' && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <CouponsPanel search={search} setSearch={setSearch} />
              </motion.div>
            )}

            {tab === 'notifications' && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <NotificationsPanel />
              </motion.div>
            )}

          </div>
        </div>
      </div>

      {/* Upload modal */}
      <AnimatePresence>
        {showUpload && (tab === 'shapes' || tab === 'pngs' || tab === 'icons' || tab === 'backgrounds' || tab === 'fonts3d' || tab === 'textstyles') && (
          <UploadModal
            tab={tab}
            onClose={() => setShowUpload(false)}
            onSuccess={(newItem) => {
              setItems(prev => [newItem, ...prev]);
              setShowUpload(false);
              loadStats();
              toast.success('Uploaded successfully');
            }}
          />
        )}
      </AnimatePresence>

      {/* Edit modal */}
      <AnimatePresence>
        {editItem && (
          <EditModal
            tab={tab}
            item={editItem}
            onClose={() => setEditItem(null)}
            onSuccess={(updated) => {
              setItems(prev => prev.map(i => i.id === updated.id ? updated : i));
              setEditItem(null);
              toast.success('Updated successfully');
            }}
          />
        )}
      </AnimatePresence>

      {/* Delete confirmation */}
      <AnimatePresence>
        {deleteConfirm && (
          <DeleteDialog
            item={deleteConfirm}
            onCancel={() => setDeleteConfirm(null)}
            onConfirm={() => handleDelete(deleteConfirm)}
          />
        )}
      </AnimatePresence>
    </main>
  );
}

/* ===== Sub-components ===== */

function StatCard({ label, value, accent, badge }: { label: string; value: number; accent: 'indigo' | 'violet' | 'cyan' | 'amber' | 'emerald'; badge?: boolean }) {
  const colorMap = {
    indigo: 'before:bg-indigo-500',
    violet: 'before:bg-violet-500',
    cyan: 'before:bg-cyan-500',
    amber: 'before:bg-amber-500',
    emerald: 'before:bg-emerald-500',
  };
  return (
    <div className={`relative bg-white border border-gray-200 rounded-xl p-4 overflow-hidden before:absolute before:top-0 before:left-0 before:w-1 before:h-full ${colorMap[accent]}`}>
      <p className="text-xs text-gray-500 font-medium">{label}</p>
      <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">{value.toLocaleString()}</p>
      {badge && value > 0 && (
        <span className="absolute top-3 right-3 text-[10px] font-semibold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded">Review</span>
      )}
    </div>
  );
}

function Toolbar({ search, setSearch, placeholder }: { search: string; setSearch: (v: string) => void; placeholder: string }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <div className="flex-1 relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={placeholder}
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50 transition-all bg-white"
        />
      </div>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="aspect-video skeleton" />
          <div className="p-3"><div className="h-3 skeleton rounded w-3/4" /></div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({ icon: Icon, title, desc, action }: { icon: any; title: string; desc: string; action?: React.ReactNode }) {
  return (
    <div className="bg-white border border-dashed border-gray-200 rounded-xl py-14 px-4 text-center">
      <div className="w-14 h-14 rounded-full bg-gray-50 flex items-center justify-center mx-auto mb-4">
        <Icon className="w-6 h-6 text-gray-300" />
      </div>
      <h3 className="text-gray-900 font-semibold mb-1">{title}</h3>
      <p className="text-gray-500 text-sm mb-5 max-w-sm mx-auto">{desc}</p>
      {action}
    </div>
  );
}

function ItemGrid({ items, onDelete, onEdit, editPath }: {
  items: Item[];
  onDelete: (item: Item) => void;
  onEdit: (item: Item) => void;
  editPath?: (id: string) => string;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {items.map(item => (
        <ItemCard
          key={item.id}
          item={item}
          onDelete={() => onDelete(item)}
          onEdit={() => onEdit(item)}
          editPath={editPath?.(item.id)}
        />
      ))}
    </div>
  );
}

/**
 * ItemCard — uses an absolutely-positioned popover with portal-like z-index
 * so the menu always renders above other content and text is always visible.
 */
function ItemCard({ item, onDelete, onEdit, editPath }: {
  item: Item;
  onDelete: () => void;
  onEdit: () => void;
  editPath?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  /* Close on outside click */
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  return (
    <div className="bg-white rounded-lg border border-gray-200 hover:shadow-md transition-all relative">
      {/* Thumbnail — keeps rounded top corners */}
      <div className="aspect-video bg-gray-50 relative overflow-hidden rounded-t-lg">
        {item.thumbnail || item.url
          ? <img src={item.thumbnail || item.url} alt="" className="w-full h-full object-cover" />
          : <div className="w-full h-full flex items-center justify-center text-gray-300"><ImageIcon className="w-8 h-8" /></div>
        }
        {item.isPro && (
          <span className="absolute top-2 left-2 bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded">PRO</span>
        )}
        {item.published === false && (
          <span className="absolute top-2 right-2 bg-gray-800/80 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-0.5 rounded">DRAFT</span>
        )}
      </div>

      {/* Body */}
      <div className="p-3 flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-gray-900 text-sm font-semibold truncate">{item.title || item.name || 'Untitled'}</p>
          {item.category && <p className="text-gray-400 text-xs mt-0.5 capitalize truncate">{item.category}</p>}
        </div>

        {/* Menu trigger */}
        <div className="relative flex-shrink-0" ref={menuRef}>
          <button
            onClick={(e) => { e.stopPropagation(); setMenuOpen(v => !v); }}
            className={`p-1.5 rounded transition-colors ${menuOpen ? 'bg-gray-100 text-gray-700' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700'}`}
            aria-label="More actions"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.96 }}
                transition={{ duration: 0.12 }}
                className="absolute right-0 top-full mt-1 w-44 bg-white border border-gray-200 rounded-lg shadow-xl py-1"
                style={{ zIndex: 9999 }}
              >
                {editPath && (
                  <a
                    href={editPath}
                    className="flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <Edit3 className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>Edit in editor</span>
                  </a>
                )}

                <button
                  onClick={() => { setMenuOpen(false); onEdit(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors text-left"
                >
                  <Save className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <span>Edit details</span>
                </button>

                {(item.url || item.thumbnail) && (
                  <button
                    onClick={() => { setMenuOpen(false); window.open(item.url || item.thumbnail, '_blank'); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors text-left"
                  >
                    <Eye className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>Preview</span>
                  </button>
                )}

                <hr className="my-1 border-gray-100" />

                <button
                  onClick={() => { setMenuOpen(false); onDelete(); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors text-left"
                >
                  <Trash2 className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <span>Delete</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/* ===== Upload (CREATE) modal ===== */
function UploadModal({ tab, onClose, onSuccess }: {
  tab: 'shapes' | 'pngs' | 'icons' | 'backgrounds' | 'fonts3d' | 'textstyles';
  onClose: () => void;
  onSuccess: (item: Item) => void;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = (f: File) => {
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const handleSubmit = async () => {
    if (!title.trim()) return toast.error('Enter a title');
    if (!file) return toast.error('Choose a file');
    setUploading(true);
    try {
      const path = `${tab}/${Date.now()}-${file.name}`;
      const ref = storageRef(storage, path);
      await uploadBytes(ref, file);
      const url = await getDownloadURL(ref);
      const payload: any = { title, thumbnail: url, url, storagePath: path, createdAt: serverTimestamp() };
      if (category) payload.category = category;
      const collectionName = TAB_TO_COLLECTION[tab] || tab;
      const docRef = await addDoc(collection(db, collectionName), payload);
      onSuccess({ id: docRef.id, ...payload });
    } catch (e: any) {
      toast.error(e.message || 'Upload failed');
    } finally { setUploading(false); }
  };

  return (
    <ModalShell title={`Upload ${labelOf(tab)}`} onClose={onClose}>
      <div className="p-5 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">File</label>
          <label className="block border-2 border-dashed border-gray-200 hover:border-indigo-400 rounded-lg p-5 text-center cursor-pointer transition-colors">
            {preview
              ? <img src={preview} alt="" className="max-h-28 mx-auto rounded" />
              : (<><Upload className="w-6 h-6 text-gray-300 mx-auto mb-2" /><p className="text-xs text-gray-500">Click to choose file</p></>)
            }
            <input type="file" accept="image/*,.svg,.woff,.woff2,.ttf,.otf" className="hidden" onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
          </label>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">Title</label>
          <input
            type="text" value={title} onChange={e => setTitle(e.target.value)}
            placeholder={`e.g. "Modern ${labelOf(tab)}"`}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50"
          />
        </div>

        {tab !== 'fonts3d' && (
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Category
            </label>
            <div className="relative">
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full appearance-none pl-3 pr-9 py-2 border border-gray-200 rounded-lg text-sm bg-white outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50 cursor-pointer"
                style={{ color: category ? '#374151' : '#9ca3af' }}
              >
                <option value="" disabled>Select a category…</option>
                {CATEGORIES.map(c => (
                  <option key={c.id} value={c.id} style={{ color: '#374151' }}>{c.label}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        )}
      </div>

      <div className="px-5 py-4 border-t border-gray-100 flex justify-end gap-2">
        <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg transition-colors">Cancel</button>
        <button
          onClick={handleSubmit}
          disabled={uploading}
          className="flex items-center gap-1.5 text-white font-semibold px-5 py-2 rounded-lg text-sm transition-all disabled:opacity-50"
          style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
        >
          {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {uploading ? 'Uploading...' : 'Upload'}
        </button>
      </div>
    </ModalShell>
  );
}

/* ===== Edit (UPDATE) modal — works for ALL tabs ===== */
function EditModal({ tab, item, onClose, onSuccess }: {
  tab: Tab;
  item: Item;
  onClose: () => void;
  onSuccess: (item: Item) => void;
}) {
  const [title, setTitle] = useState(item.title || item.name || '');
  const [category, setCategory] = useState(item.category || '');
  const [isPro, setIsPro] = useState(item.isPro || false);
  const [published, setPublished] = useState(item.published !== false);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!title.trim()) return toast.error('Title cannot be empty');
    setSaving(true);
    try {
      const payload: any = {
        title: title.trim(),
        updatedAt: serverTimestamp(),
      };
      if (category !== undefined) payload.category = category.trim() || null;
      if (tab === 'templates') {
        payload.isPro = isPro;
        payload.published = published;
      }
      await updateDoc(doc(db, tab, item.id), payload);
      onSuccess({ ...item, ...payload });
    } catch (e: any) {
      toast.error(e.message || 'Update failed');
    } finally { setSaving(false); }
  };

  return (
    <ModalShell title="Edit details" onClose={onClose}>
      <div className="p-5 space-y-4">
        {/* Preview */}
        {(item.thumbnail || item.url) && (
          <div className="aspect-video bg-gray-50 rounded-lg overflow-hidden border border-gray-100">
            <img src={item.thumbnail || item.url} alt="" className="w-full h-full object-cover" />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">Title</label>
          <input
            type="text" value={title} onChange={e => setTitle(e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50"
          />
        </div>

        {tab !== 'fonts3d' && tab !== 'users' && (
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">Category</label>
            <div className="relative">
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full appearance-none pl-3 pr-9 py-2 border border-gray-200 rounded-lg text-sm bg-white outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50 cursor-pointer"
                style={{ color: category ? '#374151' : '#9ca3af' }}
              >
                <option value="">— No category —</option>
                {CATEGORIES.map(c => (
                  <option key={c.id} value={c.id} style={{ color: '#374151' }}>{c.label}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        )}

        {tab === 'templates' && (
          <>
            <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-50">
              <div>
                <p className="text-sm font-semibold text-gray-900">Premium template</p>
                <p className="text-xs text-gray-500 mt-0.5">Only available to PRO users</p>
              </div>
              <input type="checkbox" checked={isPro} onChange={e => setIsPro(e.target.checked)} className="w-4 h-4 accent-indigo-500" />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-gray-200 cursor-pointer hover:bg-gray-50">
              <div>
                <p className="text-sm font-semibold text-gray-900">Published</p>
                <p className="text-xs text-gray-500 mt-0.5">Visible to all users when on</p>
              </div>
              <input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} className="w-4 h-4 accent-indigo-500" />
            </label>
          </>
        )}
      </div>

      <div className="px-5 py-4 border-t border-gray-100 flex justify-end gap-2">
        <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg transition-colors">Cancel</button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-1.5 text-white font-semibold px-5 py-2 rounded-lg text-sm transition-all disabled:opacity-50"
          style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {saving ? 'Saving...' : 'Save changes'}
        </button>
      </div>
    </ModalShell>
  );
}

/* ===== Delete confirmation ===== */
function DeleteDialog({ item, onCancel, onConfirm }: { item: Item; onCancel: () => void; onConfirm: () => void }) {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    await onConfirm();
    setDeleting(false);
  };

  return (
    <ModalShell title="Delete item?" onClose={onCancel} small>
      <div className="p-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
            <Trash2 className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <p className="text-sm text-gray-700">
              Are you sure you want to delete <strong className="text-gray-900">{item.title || item.name || 'this item'}</strong>?
            </p>
            <p className="text-xs text-gray-500 mt-1">This action cannot be undone. The file will be removed from storage too.</p>
          </div>
        </div>
      </div>

      <div className="px-5 py-4 border-t border-gray-100 flex justify-end gap-2">
        <button onClick={onCancel} disabled={deleting} className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg transition-colors disabled:opacity-50">Cancel</button>
        <button
          onClick={handleConfirm}
          disabled={deleting}
          className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white font-semibold px-5 py-2 rounded-lg text-sm transition-colors disabled:opacity-50"
        >
          {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {deleting ? 'Deleting...' : 'Delete'}
        </button>
      </div>
    </ModalShell>
  );
}

/* ===== Modal shell — consistent wrapper ===== */
function ModalShell({ title, onClose, children, small }: { title: string; onClose: () => void; children: React.ReactNode; small?: boolean }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.18 }}
        className={`relative bg-white rounded-xl shadow-2xl w-full ${small ? 'max-w-sm' : 'max-w-md'} max-h-[90vh] overflow-y-auto`}
        onClick={e => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white">
          <h3 className="font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

/* ===== Users table ===== */
function UsersTable({ search, setSearch }: { search: string; setSearch: (v: string) => void }) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200)));
        setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } finally { setLoading(false); }
    })();
  }, []);

  const filtered = users.filter(u => !search ||
    (u.displayName || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.phone || '').includes(search) ||
    (u.email || '').toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <SkeletonGrid />;

  return (
    <>
      <Toolbar search={search} setSearch={setSearch} placeholder="Search by name, phone, or email..." />
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
          <p className="text-sm text-gray-600"><span className="font-semibold text-gray-900">{filtered.length}</span> users</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="px-5 py-3 text-left font-semibold">User</th>
                <th className="px-5 py-3 text-left font-semibold">Contact</th>
                <th className="px-5 py-3 text-left font-semibold">State</th>
                <th className="px-5 py-3 text-left font-semibold">Plan</th>
                <th className="px-5 py-3 text-left font-semibold">Coins</th>
                <th className="px-5 py-3 text-left font-semibold">Role</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(u => (
                <tr key={u.id} className="border-t border-gray-100 hover:bg-gray-50/50">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs" style={{ background: `linear-gradient(135deg, ${indigo.light}, ${indigo.base})` }}>
                        {(u.displayName || u.phone || 'U')[0]}
                      </div>
                      <span className="font-medium text-gray-900">{u.displayName || 'Anonymous'}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-gray-600">{u.phone || u.email || '—'}</td>
                  <td className="px-5 py-3 text-gray-600">{u.state || '—'}</td>
                  <td className="px-5 py-3">
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                      u.plan === 'premium' ? 'bg-violet-100 text-violet-700' :
                      u.plan === 'pro' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>{(u.plan || 'free').toUpperCase()}</span>
                  </td>
                  <td className="px-5 py-3 text-gray-700 font-semibold tabular-nums">{u.coins ?? 0}</td>
                  <td className="px-5 py-3">
                    {u.role === 'admin'
                      ? <span className="text-[10px] font-semibold bg-amber-100 text-amber-700 px-2 py-0.5 rounded">ADMIN</span>
                      : <span className="text-xs text-gray-400">User</span>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/* ─── NotificationsPanel — admins publish announcements that appear in the
   user bell popover. Stored in the `notifications` Firestore collection. ─── */
function NotificationsPanel() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState<any>(null);

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(
        collection(db, 'notifications'),
        orderBy('createdAt', 'desc'),
        limit(50),
      ));
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.warn('Could not load notifications', e);
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (item: any) => {
    try {
      await deleteDoc(doc(db, 'notifications', item.id));
      setItems(prev => prev.filter(i => i.id !== item.id));
      toast.success('Notification deleted');
    } catch (e: any) {
      toast.error(e.message || 'Could not delete');
    } finally {
      setConfirmDelete(null);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Notifications</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Announcements published here appear in the user bell popover. Newest first.
          </p>
        </div>
        <button
          onClick={() => { setEditing(null); setShowForm(true); }}
          className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded-lg text-sm shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Notification
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white border border-gray-100 rounded-xl p-4 animate-pulse h-20" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-gray-100 rounded-xl py-16 text-center">
          <Bell className="w-12 h-12 mx-auto text-gray-300 mb-3" />
          <p className="font-bold text-gray-900">No notifications yet</p>
          <p className="text-sm text-gray-500 mt-1 mb-4">
            Publish your first announcement to let users know what's new.
          </p>
          <button
            onClick={() => { setEditing(null); setShowForm(true); }}
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded-lg text-sm"
          >
            <Plus className="w-4 h-4" />
            Create Notification
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => {
            const IconC = n.icon === 'megaphone' ? Megaphone : n.icon === 'sparkles' ? Sparkles : Bell;
            const created = n.createdAt?.toDate ? n.createdAt.toDate() : null;
            return (
              <div key={n.id} className="bg-white border border-gray-100 rounded-xl p-4 flex items-start gap-3 hover:shadow-md transition-shadow">
                <div
                  className="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #4338ca)' }}
                >
                  <IconC className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-900 leading-snug">{n.title}</p>
                  {n.body && <p className="text-sm text-gray-600 mt-1 leading-snug">{n.body}</p>}
                  <div className="flex items-center gap-1.5 mt-2 text-gray-400">
                    <Calendar className="w-3 h-3" />
                    <span className="text-[11px] font-medium">
                      {created ? created.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => { setEditing(n); setShowForm(true); }}
                    className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                    title="Edit"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setConfirmDelete(n)}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New/Edit form modal */}
      <AnimatePresence>
        {showForm && (
          <NotificationFormModal
            editing={editing}
            onClose={() => { setShowForm(false); setEditing(null); }}
            onSaved={(item, isEdit) => {
              if (isEdit) {
                setItems(prev => prev.map(i => i.id === item.id ? { ...i, ...item } : i));
              } else {
                setItems(prev => [item, ...prev]);
              }
              setShowForm(false);
              setEditing(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* Confirm delete */}
      <AnimatePresence>
        {confirmDelete && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50" onClick={() => setConfirmDelete(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0">
                  <AlertCircle className="w-6 h-6 text-red-500" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Delete notification?</h3>
                  <p className="text-sm text-gray-500 mt-0.5">This cannot be undone.</p>
                </div>
              </div>
              <p className="text-sm text-gray-700 mb-5 bg-gray-50 rounded-lg p-3 line-clamp-2">
                "{confirmDelete.title}"
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 font-semibold text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleDelete(confirmDelete)}
                  className="flex-1 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white font-semibold text-sm"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

/* Form modal for creating/editing a notification */
function CouponsPanel({ search, setSearch }: { search: string; setSearch: (v: string) => void }) {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState<any>(null);

  const loadCoupons = async () => {
    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken(true).catch(() => '');
      const res = await fetch('/api/admin/coupons', {
        headers: {
          Authorization: token ? `Bearer ${token}` : '',
        },
      });
      if (!res.ok) {
        throw new Error('Could not load coupons');
      }
      const data = await res.json();
      const docs = (data.coupons || []).map((d: any) => ({ id: d.id, ...d }));
      docs.sort((a: any, b: any) => (a.id || '').localeCompare(b.id || ''));
      setCoupons(docs as any[]);
    } catch (e) {
      console.warn('Could not load coupons', e);
      setCoupons([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadCoupons(); }, []);

  const filtered = coupons.filter(c =>
    !search ||
    (c.id || '').toLowerCase().includes(search.toLowerCase()) ||
    (c.description || '').toLowerCase().includes(search.toLowerCase())
  );

  const handleDelete = async (coupon: any) => {
    try {
      const token = await auth.currentUser?.getIdToken(true).catch(() => '');
      const res = await fetch('/api/admin/coupons', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token ? `Bearer ${token}` : '',
        },
        body: JSON.stringify({ code: coupon.id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not delete coupon');
      }
      setCoupons(prev => prev.filter(c => c.id !== coupon.id));
      toast.success('Coupon deleted');
    } catch (e: any) {
      toast.error(e.message || 'Could not delete coupon');
    } finally {
      setConfirmDelete(null);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Coupons</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Create coupon codes for plans and download add-ons. Coupons validate at checkout.
          </p>
        </div>
        <button
          onClick={() => { setEditing(null); setShowForm(true); }}
          className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded-lg text-sm shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Coupon
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white border border-gray-100 rounded-xl p-4 animate-pulse h-20" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-gray-100 rounded-xl py-16 text-center">
          <Tag className="w-12 h-12 mx-auto text-gray-300 mb-3" />
          <p className="font-bold text-gray-900">No coupons yet</p>
          <p className="text-sm text-gray-500 mt-1 mb-4">
            Create a coupon to let customers redeem a discount during checkout.
          </p>
          <button
            onClick={() => { setEditing(null); setShowForm(true); }}
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-4 py-2 rounded-lg text-sm"
          >
            <Plus className="w-4 h-4" />
            Add your first coupon
          </button>
        </div>
      ) : (
        <div className="bg-white border border-gray-100 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Value</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(coupon => (
                  <tr key={coupon.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 font-semibold text-gray-900 uppercase">{coupon.id}</td>
                    <td className="px-4 py-3 text-gray-600 capitalize">{coupon.type || 'percent'}</td>
                    <td className="px-4 py-3 text-gray-700">
                      {coupon.type === 'flat' ? `₹${coupon.value}` : `${coupon.value}%`}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-full ${coupon.active === false ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
                        {coupon.active === false ? 'Inactive' : 'Active'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {coupon.expiresAt?.toDate ? coupon.expiresAt.toDate().toLocaleDateString('en-IN') : coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleDateString('en-IN') : 'Never'}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {typeof coupon.usageCount === 'number' ? coupon.usageCount : 0}
                      {typeof coupon.usageLimit === 'number' && coupon.usageLimit > 0 ? ` / ${coupon.usageLimit}` : ''}
                      {coupon.oncePerUser ? ' · 1 per user' : ''}
                    </td>
                    <td className="px-4 py-3 pr-5">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => { setEditing(coupon); setShowForm(true); }}
                          className="text-indigo-600 hover:text-indigo-800 text-xs font-semibold"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => setConfirmDelete(coupon)}
                          className="text-red-600 hover:text-red-800 text-xs font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AnimatePresence>
        {showForm && (
          <CouponFormModal
            editing={editing}
            onClose={() => { setShowForm(false); setEditing(null); }}
            onSaved={(coupon, isEdit) => {
              if (isEdit) {
                setCoupons(prev => prev.map(item => item.id === coupon.id ? { ...item, ...coupon } : item));
              } else {
                setCoupons(prev => [coupon, ...prev]);
              }
              setShowForm(false);
              setEditing(null);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDelete && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/50" onClick={() => setConfirmDelete(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center">
                  <AlertCircle className="w-6 h-6 text-red-500" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Delete coupon?</h3>
                  <p className="text-sm text-gray-500 mt-0.5">This will permanently remove the coupon from checkout.</p>
                </div>
              </div>
              <div className="text-sm text-gray-700 mb-5">
                <strong>{confirmDelete.id}</strong>
                {confirmDelete.description ? ` — ${confirmDelete.description}` : ''}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="flex-1 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 font-semibold text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleDelete(confirmDelete)}
                  className="flex-1 py-2 rounded-lg bg-red-600 text-white font-semibold text-sm hover:bg-red-700"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

function CouponFormModal({ editing, onClose, onSaved }: {
  editing: any;
  onClose: () => void;
  onSaved: (item: any, isEdit: boolean) => void;
}) {
  const [code, setCode] = useState(editing?.id || '');
  const [type, setType] = useState<'percent' | 'flat'>(editing?.type === 'flat' ? 'flat' : 'percent');
  const [value, setValue] = useState(editing?.value?.toString?.() || '');
  const [active, setActive] = useState(editing?.active !== false);
  const [oncePerUser, setOncePerUser] = useState(editing?.oncePerUser || false);
  const [usageLimit, setUsageLimit] = useState(editing?.usageLimit?.toString?.() || '');
  const [expiresAt, setExpiresAt] = useState(editing?.expiresAt?.toDate ? editing.expiresAt.toDate().toISOString().slice(0, 16) : editing?.expiresAt ? new Date(editing.expiresAt).toISOString().slice(0, 16) : '');
  const [description, setDescription] = useState(editing?.description || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    const codeValue = editing?.id ? editing.id : code.trim().toUpperCase();
    if (!codeValue) return toast.error('Coupon code is required');
    if (!/^[A-Z0-9_-]{2,32}$/.test(codeValue)) return toast.error('Coupon code may only contain letters, numbers, _ and -');
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      return toast.error('Coupon value must be a positive number');
    }
    if (type === 'percent' && numericValue > 100) {
      return toast.error('Percent value cannot exceed 100');
    }

    setSaving(true);
    try {
      const token = await auth.currentUser?.getIdToken(true).catch(() => '');
      const payload: any = {
        code: codeValue,
        type,
        value: numericValue,
        active,
        oncePerUser,
        description: description.trim() || null,
        usageLimit: usageLimit ? Number(usageLimit) : null,
        expiresAt: expiresAt || null,
      };
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token ? `Bearer ${token}` : '',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not save coupon');
      }
      const data = await res.json();
      onSaved(data.coupon, Boolean(editing));
      toast.success(editing ? 'Coupon updated' : 'Coupon created');
      onClose();
    } catch (e: any) {
      toast.error(e.message || 'Could not save coupon');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-lg text-gray-900">{editing ? 'Edit Coupon' : 'New Coupon'}</h3>
            <p className="text-sm text-gray-500">Coupons can be used in subscription and download checkout.</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full text-gray-400 hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 grid gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Coupon code</label>
              <input
                type="text"
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase())}
                disabled={Boolean(editing)}
                placeholder="EXAMPLE20"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Discount type</label>
              <select
                value={type}
                onChange={e => setType(e.target.value as 'percent' | 'flat')}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50"
              >
                <option value="percent">Percent</option>
                <option value="flat">Flat amount</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Value</label>
              <input
                type="number"
                min={0}
                value={value}
                onChange={e => setValue(e.target.value)}
                placeholder={type === 'flat' ? '149' : '20'}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Expiry date</label>
              <input
                type="datetime-local"
                value={expiresAt}
                onChange={e => setExpiresAt(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Usage limit</label>
              <input
                type="number"
                min={0}
                value={usageLimit}
                onChange={e => setUsageLimit(e.target.value)}
                placeholder="Leave blank for unlimited"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50"
              />
            </div>
            <div className="flex flex-col justify-end gap-2">
              <label className="text-xs font-semibold text-gray-700">Options</label>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} className="accent-indigo-500" />
                  Active
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={oncePerUser} onChange={e => setOncePerUser(e.target.checked)} className="accent-indigo-500" />
                  Once per user
                </label>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Optional note shown in admin lists"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-50 resize-none"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 font-semibold text-sm"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm disabled:opacity-50"
          >
            {saving ? 'Saving…' : editing ? 'Update coupon' : 'Create coupon'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function NotificationFormModal({ editing, onClose, onSaved }: {
  editing: any;
  onClose: () => void;
  onSaved: (item: any, isEdit: boolean) => void;
}) {
  const [title, setTitle] = useState(editing?.title || '');
  const [body, setBody] = useState(editing?.body || '');
  const [icon, setIcon] = useState<'bell' | 'megaphone' | 'sparkles'>(editing?.icon || 'bell');
  const [saving, setSaving] = useState(false);

  const isEdit = !!editing?.id;

  const handleSubmit = async () => {
    if (!title.trim()) return toast.error('Title is required');
    setSaving(true);
    try {
      const payload: any = { title: title.trim(), body: body.trim(), icon };
      if (isEdit) {
        await updateDoc(doc(db, 'notifications', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        onSaved({ id: editing.id, ...payload, createdAt: editing.createdAt }, true);
        toast.success('Notification updated');
      } else {
        const ref = await addDoc(collection(db, 'notifications'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        // Fake createdAt so it shows immediately at top
        onSaved({ id: ref.id, ...payload, createdAt: { toDate: () => new Date() } }, false);
        toast.success('Notification published');
      }
    } catch (e: any) {
      toast.error(e.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="font-bold text-gray-900">
            {isEdit ? 'Edit Notification' : 'New Notification'}
          </h3>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-gray-100 text-gray-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Icon picker */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Icon</label>
            <div className="flex gap-2">
              {[
                { id: 'bell', label: 'Bell', Icon: Bell },
                { id: 'megaphone', label: 'Announcement', Icon: Megaphone },
                { id: 'sparkles', label: 'Special', Icon: Sparkles },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => setIcon(id as any)}
                  type="button"
                  className={`flex-1 py-3 rounded-lg border-2 flex flex-col items-center gap-1.5 transition-colors ${
                    icon === id
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-gray-200 hover:border-gray-300 text-gray-500'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-semibold">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. New Templates Added 🎉"
              maxLength={120}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
            <p className="text-[10px] text-gray-400 mt-1">{title.length}/120</p>
          </div>

          {/* Body */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              Message
            </label>
            <textarea
              rows={3}
              value={body}
              onChange={e => setBody(e.target.value)}
              placeholder="e.g. 30 fresh thumbnails for Republic Day are now live ✅"
              maxLength={300}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 resize-none"
            />
            <p className="text-[10px] text-gray-400 mt-1">{body.length}/300</p>
          </div>

          {/* Preview */}
          {(title || body) && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Preview</label>
              <div className="bg-gray-50 rounded-xl p-3 flex gap-3 items-start">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #4338ca)' }}
                >
                  {icon === 'megaphone' && <Megaphone className="w-5 h-5 text-white" />}
                  {icon === 'sparkles' && <Sparkles className="w-5 h-5 text-white" />}
                  {icon === 'bell' && <Bell className="w-5 h-5 text-white" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-900 text-sm leading-snug">{title || 'Title goes here'}</p>
                  {body && <p className="text-sm text-gray-600 mt-1 leading-snug">{body}</p>}
                  <div className="flex items-center gap-1.5 mt-2 text-gray-400">
                    <Calendar className="w-3 h-3" />
                    <span className="text-[11px] font-medium">Just now</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-gray-100 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 font-semibold text-sm disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving || !title.trim()}
            className="flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isEdit ? 'Update' : 'Publish'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default withAdmin(AdminDashboard);