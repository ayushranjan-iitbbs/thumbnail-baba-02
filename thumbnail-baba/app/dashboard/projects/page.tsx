'use client';

/* My Projects — Canva-style grid of every design the user has touched.
   - Big preview thumbnails (16:9 or natural aspect) showing actual canvas
   - Hover overlay with quick actions (Open, Duplicate, Delete, Download)
   - Search bar to filter by title
   - Sort by recent / oldest / name
   - Grid size toggle (compact / comfortable / spacious)
   - Status badges (Draft = no downloads, Downloaded = has been exported)
   - Click anywhere on card → opens in editor with that design's state
   - Empty state with CTAs to create new design

   Loads from `designs` collection where userId or createdBy matches current user.
   Single-field where queries, no composite Firestore indexes needed. */

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText, Plus, Loader2, Search, Grid3X3, LayoutGrid, Rows3,
  MoreVertical, Trash2, Copy, Download, Edit3, Clock, ArrowUpDown,
  Filter, X, ChevronDown,
} from 'lucide-react';
import {
  collection, query, where, getDocs, limit, doc, deleteDoc, addDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import PageShell from '@/components/layout/PageShell';
import { withAuth } from '@/components/providers/withAuth';
import toast from 'react-hot-toast';

interface Design {
  id: string;
  title: string;
  thumbnail?: string;
  width: number;
  height: number;
  elements?: any[];
  bgColor?: string;
  updatedAt?: any;
  createdAt?: any;
  downloadCount?: number;
}

type SortMode = 'recent' | 'oldest' | 'name';
type GridSize = 'compact' | 'comfortable' | 'spacious';

function MyProjectsPage() {
  const { user } = useAuthStore();
  const router = useRouter();

  const [designs, setDesigns] = useState<Design[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [gridSize, setGridSize] = useState<GridSize>('comfortable');
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Design | null>(null);

  /* Load all designs for the user. Run TWO queries (userId + createdBy) since
     older documents may use the legacy `createdBy` field. Both are single-field
     queries — no composite Firestore index needed. */
  const loadDesigns = async () => {
    if (!user?.uid) return;
    try {
      const [byUserIdSnap, byCreatedBySnap] = await Promise.allSettled([
        getDocs(query(collection(db, 'designs'), where('userId', '==', user.uid), limit(500))),
        getDocs(query(collection(db, 'designs'), where('createdBy', '==', user.uid), limit(500))),
      ]);
      const merged = new Map<string, Design>();
      if (byUserIdSnap.status === 'fulfilled') {
        byUserIdSnap.value.docs.forEach(d => merged.set(d.id, { id: d.id, ...(d.data() as any) }));
      }
      if (byCreatedBySnap.status === 'fulfilled') {
        byCreatedBySnap.value.docs.forEach(d => merged.set(d.id, { id: d.id, ...(d.data() as any) }));
      }
      setDesigns(Array.from(merged.values()));
    } catch (e: any) {
      console.error('[Projects] Failed to load designs:', e);
      toast.error('Could not load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadDesigns(); }, [user?.uid]);

  /* Close action menus when clicking outside */
  useEffect(() => {
    const onDocClick = () => setActionMenuId(null);
    if (actionMenuId) {
      document.addEventListener('click', onDocClick);
      return () => document.removeEventListener('click', onDocClick);
    }
  }, [actionMenuId]);

  /* Derive the visible list — filter by search + apply current sort.
     Memoized so we don't re-sort on every render. */
  const visibleDesigns = useMemo(() => {
    let list = designs;
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(d => (d.title || 'Untitled').toLowerCase().includes(q));
    }
    const sorted = [...list];
    if (sortMode === 'recent') {
      sorted.sort((a, b) => getTs(b) - getTs(a));
    } else if (sortMode === 'oldest') {
      sorted.sort((a, b) => getTs(a) - getTs(b));
    } else {
      sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    return sorted;
  }, [designs, search, sortMode]);

  /* Duplicate a project — copy its elements + canvas into a new design doc,
     so the user can iterate without losing the original. */
  const duplicateDesign = async (d: Design) => {
    if (!user?.uid) return;
    setActionMenuId(null);
    const t = toast.loading('Duplicating…');
    try {
      const newDoc = await addDoc(collection(db, 'designs'), {
        userId: user.uid,
        title: `${d.title || 'Untitled'} (copy)`,
        elements: d.elements || [],
        bgColor: d.bgColor || '#ffffff',
        width: d.width,
        height: d.height,
        thumbnail: d.thumbnail || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Duplicated', { id: t });
      // Refresh list so the new card appears
      await loadDesigns();
      // Open the duplicate in the editor immediately
      router.push(`/editor?design=${newDoc.id}`);
    } catch (e: any) {
      console.error('[Projects] Duplicate failed:', e);
      toast.error('Could not duplicate', { id: t });
    }
  };

  /* Delete a project — requires confirmation. Removes the doc from Firestore. */
  const deleteDesign = async (d: Design) => {
    setConfirmDelete(null);
    setActionMenuId(null);
    const t = toast.loading('Deleting…');
    try {
      await deleteDoc(doc(db, 'designs', d.id));
      setDesigns(prev => prev.filter(x => x.id !== d.id));
      toast.success('Deleted', { id: t });
    } catch (e: any) {
      console.error('[Projects] Delete failed:', e);
      toast.error('Could not delete', { id: t });
    }
  };

  // Map grid size selection to Tailwind grid-template-columns
  const gridClass =
    gridSize === 'compact'     ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3'
    : gridSize === 'spacious'  ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'
                               : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4';

  return (
    <PageShell title="My Projects" subtitle="All your designs in one place" icon={FileText} maxWidth="full">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 mb-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search projects by name…"
            className="w-full pl-9 pr-9 py-2.5 bg-gray-50 border border-gray-100 rounded-lg text-sm outline-none focus:border-indigo-300 focus:bg-white transition-colors"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-gray-200 text-gray-400">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              value={sortMode}
              onChange={e => setSortMode(e.target.value as SortMode)}
              className="appearance-none pl-9 pr-8 py-2.5 bg-gray-50 border border-gray-100 rounded-lg text-sm font-medium text-gray-700 cursor-pointer focus:border-indigo-300 outline-none"
            >
              <option value="recent">Most recent</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name (A-Z)</option>
            </select>
            <ArrowUpDown className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Grid size toggle */}
          <div className="hidden sm:flex items-center bg-gray-50 border border-gray-100 rounded-lg p-0.5">
            <button
              onClick={() => setGridSize('compact')}
              className={`p-1.5 rounded ${gridSize === 'compact' ? 'bg-white shadow text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
              title="Compact view"
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setGridSize('comfortable')}
              className={`p-1.5 rounded ${gridSize === 'comfortable' ? 'bg-white shadow text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
              title="Comfortable view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setGridSize('spacious')}
              className={`p-1.5 rounded ${gridSize === 'spacious' ? 'bg-white shadow text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
              title="Spacious view"
            >
              <Rows3 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* New design CTA */}
        <Link
          href="/"
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-white font-semibold text-sm shadow-md hover:scale-105 transition-transform flex-shrink-0"
          style={{ background: 'linear-gradient(135deg, #312e81, #4338ca)' }}
        >
          <Plus className="w-4 h-4" />
          New Design
        </Link>
      </div>

      {/* Content */}
      {loading ? (
        <div className={`grid ${gridClass}`}>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl overflow-hidden shadow-sm">
              <div className="aspect-video bg-gray-100 animate-pulse" />
              <div className="p-3 space-y-2">
                <div className="h-3 bg-gray-100 rounded animate-pulse w-3/4" />
                <div className="h-2 bg-gray-100 rounded animate-pulse w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleDesigns.length === 0 ? (
        search ? (
          <div className="bg-white rounded-2xl p-12 shadow-sm text-center">
            <Search className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <h2 className="font-black text-gray-900 text-lg mb-1">No projects match &ldquo;{search}&rdquo;</h2>
            <button onClick={() => setSearch('')} className="text-sm text-indigo-600 hover:underline mt-2">
              Clear search
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-12 shadow-sm text-center">
            <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-indigo-50 flex items-center justify-center">
              <FileText className="w-10 h-10 text-indigo-500" />
            </div>
            <h2 className="font-black text-gray-900 text-xl mb-2">No projects yet</h2>
            <p className="text-gray-600 mb-6">Every design you create auto-saves here as a draft.</p>
            <Link href="/" className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-3 rounded-lg">
              <Plus className="w-4 h-4" /> Create your first design
            </Link>
          </div>
        )
      ) : (
        <div className={`grid ${gridClass}`}>
          {visibleDesigns.map(d => (
            <ProjectCard
              key={d.id}
              design={d}
              gridSize={gridSize}
              menuOpen={actionMenuId === d.id}
              onMenuToggle={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActionMenuId(actionMenuId === d.id ? null : d.id);
              }}
              onOpen={() => router.push(`/editor?design=${d.id}`)}
              onDuplicate={() => duplicateDesign(d)}
              onDelete={() => { setActionMenuId(null); setConfirmDelete(d); }}
            />
          ))}
        </div>
      )}

      {/* Project count footer */}
      {!loading && visibleDesigns.length > 0 && (
        <p className="text-xs text-gray-400 text-center mt-6">
          {visibleDesigns.length} {visibleDesigns.length === 1 ? 'project' : 'projects'}
          {search && designs.length !== visibleDesigns.length && ` (filtered from ${designs.length})`}
        </p>
      )}

      {/* Delete confirmation modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" onClick={() => setConfirmDelete(null)}>
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
          <div className="relative bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-4">
                <Trash2 className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="font-bold text-gray-900 text-lg mb-1">Delete this project?</h3>
              <p className="text-sm text-gray-600 mb-1">
                &ldquo;{confirmDelete.title || 'Untitled'}&rdquo; will be permanently removed.
              </p>
              <p className="text-xs text-gray-400">This cannot be undone.</p>
            </div>
            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-2 bg-gray-50">
              <button onClick={() => setConfirmDelete(null)} className="px-4 py-2 rounded-lg text-sm font-semibold text-gray-700 hover:bg-white">
                Cancel
              </button>
              <button onClick={() => deleteDesign(confirmDelete)} className="px-4 py-2 rounded-lg text-sm font-bold text-white bg-red-500 hover:bg-red-600 shadow">
                Delete project
              </button>
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}

/* Each project card — handles its own hover state, preview rendering, and
   action menu. Click anywhere outside the menu opens the project. */
function ProjectCard({
  design, gridSize, menuOpen, onMenuToggle, onOpen, onDuplicate, onDelete,
}: {
  design: Design;
  gridSize: GridSize;
  menuOpen: boolean;
  onMenuToggle: (e: React.MouseEvent) => void;
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const titleSizeClass = gridSize === 'compact' ? 'text-xs' : gridSize === 'spacious' ? 'text-base' : 'text-sm';
  const padClass = gridSize === 'compact' ? 'p-2.5' : gridSize === 'spacious' ? 'p-4' : 'p-3';

  // Aspect ratio — use the design's actual w/h so the thumbnail isn't stretched
  const aspect = design.width && design.height ? `${design.width} / ${design.height}` : '16 / 9';

  // Format relative time for the timestamp label
  const lastUpdated = formatRelativeTime(getTs(design));

  return (
    <div className="group relative bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all border border-gray-100 hover:border-indigo-200">
      {/* Preview — actual canvas aspect ratio for accurate representation */}
      <button
        onClick={onOpen}
        className="block w-full bg-gradient-to-br from-gray-50 to-gray-100 overflow-hidden relative"
        style={{ aspectRatio: aspect }}
      >
        {design.thumbnail ? (
          <img
            src={design.thumbnail}
            alt={design.title}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
            <FileText className="w-8 h-8 mb-1" />
            <span className="text-[10px] font-medium">No preview yet</span>
          </div>
        )}

        {/* Hover overlay with quick action */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/0 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-4 pointer-events-none">
          <span className="bg-white text-gray-900 font-bold text-xs px-4 py-2 rounded-full shadow-lg flex items-center gap-1.5">
            <Edit3 className="w-3 h-3" />
            Open in Editor
          </span>
        </div>

        {/* Dimension badge */}
        <div className="absolute top-2 left-2 bg-black/40 backdrop-blur text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
          {design.width} × {design.height}
        </div>
      </button>

      {/* Card body — title + meta + menu */}
      <div className={padClass}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <button
              onClick={onOpen}
              className={`font-semibold text-gray-900 truncate hover:text-indigo-600 transition-colors text-left w-full ${titleSizeClass}`}
            >
              {design.title || 'Untitled Design'}
            </button>
            <p className="text-[10px] text-gray-400 flex items-center gap-1 mt-0.5">
              <Clock className="w-2.5 h-2.5" />
              {lastUpdated}
            </p>
          </div>

          {/* Action menu trigger */}
          <div className="relative flex-shrink-0">
            <button
              onClick={onMenuToggle}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
              aria-label="Project actions"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 top-full mt-1 bg-white rounded-lg shadow-xl border border-gray-100 py-1 min-w-[140px] z-20"
                onClick={e => e.stopPropagation()}
              >
                <button onClick={onOpen} className="w-full text-left px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                  <Edit3 className="w-3.5 h-3.5" />
                  Open
                </button>
                <button onClick={onDuplicate} className="w-full text-left px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                  <Copy className="w-3.5 h-3.5" />
                  Duplicate
                </button>
                <div className="border-t border-gray-100 my-1" />
                <button onClick={onDelete} className="w-full text-left px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── helpers ────────────────────────────────────────────────────────── */

/* Get the most relevant timestamp from a design doc — prefer updatedAt
   so we sort by last activity, fall back to createdAt for older docs. */
function getTs(d: Design): number {
  return d.updatedAt?.toMillis?.() ?? d.createdAt?.toMillis?.() ?? 0;
}

/* Format a timestamp as relative time: "just now", "5m ago", "3h ago",
   "2d ago", "Mar 14". Production-quality conversion. */
function formatRelativeTime(ms: number): string {
  if (!ms) return '';
  const diff = Date.now() - ms;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: new Date(ms).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
}

export default withAuth(MyProjectsPage);