'use client';

/* Download History — grid view of every file the user has downloaded.
   - Big preview thumbnails (the actual exported image) in a Canva-style grid
   - File name + format + dimensions + date + quality multiplier
   - Re-download (if we have the data URL) or Re-open the source design
   - Search bar to filter by file name
   - Sort by recent / oldest / name
   - Grid size toggle (compact / comfortable / spacious)
   - Empty state with CTA to go create + download

   Loads from `downloads` collection. Single-field where(userId) query, no
   composite Firestore index needed. */

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  History, Search, Grid3X3, LayoutGrid, Rows3, Download, FileImage,
  Clock, ArrowUpDown, X, ChevronDown, Edit3, ExternalLink, RotateCw, Plus,
} from 'lucide-react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import PageShell from '@/components/layout/PageShell';
import { withAuth } from '@/components/providers/withAuth';
import toast from 'react-hot-toast';

interface DownloadEntry {
  id: string;
  fileName?: string;
  format?: string;
  quality?: number;
  creditsDeducted?: number;
  thumbnail?: string;
  designId?: string;
  templateId?: string;
  createdAt?: any;
}

type SortMode = 'recent' | 'oldest' | 'name';
type GridSize = 'compact' | 'comfortable' | 'spacious';

function DownloadsPage() {
  const { user } = useAuthStore();
  const router = useRouter();

  const [entries, setEntries] = useState<DownloadEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [gridSize, setGridSize] = useState<GridSize>('comfortable');

  useEffect(() => {
    if (!user?.uid) return;
    (async () => {
      try {
        // Single-field where so no composite index required
        const snap = await getDocs(query(
          collection(db, 'downloads'),
          where('userId', '==', user.uid),
          limit(500),
        ));
        const docs = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) } as DownloadEntry));
        setEntries(docs);
      } catch (e: any) {
        console.error('[Downloads] Failed to load:', e);
        toast.error('Could not load download history');
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.uid]);

  /* Filter + sort visible list, memoized */
  const visibleEntries = useMemo(() => {
    let list = entries;
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(e => (e.fileName || 'Untitled').toLowerCase().includes(q));
    }
    const sorted = [...list];
    if (sortMode === 'recent') {
      sorted.sort((a, b) => getTs(b) - getTs(a));
    } else if (sortMode === 'oldest') {
      sorted.sort((a, b) => getTs(a) - getTs(b));
    } else {
      sorted.sort((a, b) => (a.fileName || '').localeCompare(b.fileName || ''));
    }
    return sorted;
  }, [entries, search, sortMode]);

  /* Re-download by extracting the thumbnail data URL — works only if the
     thumbnail was saved as a data: URL (which our download flow does). Since
     thumbnails are downscaled previews, this gives a lower-res copy. For full
     res the user should re-open the source design and download again. */
  const reDownload = (e: DownloadEntry) => {
    if (!e.thumbnail) {
      toast.error('Preview not available — please re-open the design');
      return;
    }
    try {
      const link = document.createElement('a');
      link.href = e.thumbnail;
      link.download = `${e.fileName || 'design'}-preview.${e.format || 'jpg'}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Preview downloaded');
    } catch (err) {
      toast.error('Download failed');
    }
  };

  const gridClass =
    gridSize === 'compact'    ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3'
    : gridSize === 'spacious' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'
                              : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4';

  return (
    <PageShell title="Download History" subtitle="Every file you've exported" icon={History} maxWidth="full">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 mb-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search downloads…"
            className="w-full pl-9 pr-9 py-2.5 bg-gray-50 border border-gray-100 rounded-lg text-sm outline-none focus:border-indigo-300 focus:bg-white transition-colors"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-gray-200 text-gray-400">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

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

          <div className="hidden sm:flex items-center bg-gray-50 border border-gray-100 rounded-lg p-0.5">
            <button onClick={() => setGridSize('compact')} className={`p-1.5 rounded ${gridSize === 'compact' ? 'bg-white shadow text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`} title="Compact"><Grid3X3 className="w-4 h-4" /></button>
            <button onClick={() => setGridSize('comfortable')} className={`p-1.5 rounded ${gridSize === 'comfortable' ? 'bg-white shadow text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`} title="Comfortable"><LayoutGrid className="w-4 h-4" /></button>
            <button onClick={() => setGridSize('spacious')} className={`p-1.5 rounded ${gridSize === 'spacious' ? 'bg-white shadow text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`} title="Spacious"><Rows3 className="w-4 h-4" /></button>
          </div>
        </div>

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
      ) : visibleEntries.length === 0 ? (
        search ? (
          <div className="bg-white rounded-2xl p-12 shadow-sm text-center">
            <Search className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <h2 className="font-black text-gray-900 text-lg mb-1">No downloads match &ldquo;{search}&rdquo;</h2>
            <button onClick={() => setSearch('')} className="text-sm text-indigo-600 hover:underline mt-2">
              Clear search
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-12 shadow-sm text-center">
            <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-indigo-50 flex items-center justify-center">
              <Download className="w-10 h-10 text-indigo-500" />
            </div>
            <h2 className="font-black text-gray-900 text-xl mb-2">No downloads yet</h2>
            <p className="text-gray-600 mb-6">Create a design and click Download to see it here.</p>
            <Link href="/" className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-3 rounded-lg">
              <Plus className="w-4 h-4" /> Create your first design
            </Link>
          </div>
        )
      ) : (
        <div className={`grid ${gridClass}`}>
          {visibleEntries.map(e => (
            <DownloadCard
              key={e.id}
              entry={e}
              gridSize={gridSize}
              onOpenDesign={() => e.designId && router.push(`/editor?design=${e.designId}`)}
              onReDownload={() => reDownload(e)}
            />
          ))}
        </div>
      )}

      {!loading && visibleEntries.length > 0 && (
        <p className="text-xs text-gray-400 text-center mt-6">
          {visibleEntries.length} {visibleEntries.length === 1 ? 'download' : 'downloads'}
          {search && entries.length !== visibleEntries.length && ` (filtered from ${entries.length})`}
        </p>
      )}
    </PageShell>
  );
}

/* Download card — preview, file name, format/quality badge, dates, actions. */
function DownloadCard({
  entry, gridSize, onOpenDesign, onReDownload,
}: {
  entry: DownloadEntry;
  gridSize: GridSize;
  onOpenDesign: () => void;
  onReDownload: () => void;
}) {
  const titleSizeClass = gridSize === 'compact' ? 'text-xs' : gridSize === 'spacious' ? 'text-base' : 'text-sm';
  const padClass = gridSize === 'compact' ? 'p-2.5' : gridSize === 'spacious' ? 'p-4' : 'p-3';
  const lastUpdated = formatRelativeTime(getTs(entry));
  const format = (entry.format || 'jpg').toUpperCase();
  const hasSource = !!entry.designId;

  return (
    <div className="group relative bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg transition-all border border-gray-100 hover:border-indigo-200">
      {/* Preview */}
      <div className="block w-full bg-gradient-to-br from-gray-50 to-gray-100 overflow-hidden relative aspect-video">
        {entry.thumbnail ? (
          <img
            src={entry.thumbnail}
            alt={entry.fileName || 'Download'}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
            <FileImage className="w-8 h-8 mb-1" />
            <span className="text-[10px] font-medium">No preview</span>
          </div>
        )}

        {/* Hover action overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-3 gap-2 px-3">
          {hasSource && (
            <button
              onClick={onOpenDesign}
              className="bg-white text-gray-900 font-bold text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 hover:scale-105 transition-transform"
            >
              <Edit3 className="w-3 h-3" />
              Open
            </button>
          )}
          <button
            onClick={onReDownload}
            className="bg-indigo-600 text-white font-bold text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 hover:scale-105 transition-transform"
          >
            <Download className="w-3 h-3" />
            Save
          </button>
        </div>

        {/* Format badge */}
        <div className="absolute top-2 left-2 bg-black/60 backdrop-blur text-white text-[10px] font-black px-2 py-0.5 rounded">
          {format}
        </div>
        {/* Quality badge (if not 1x) */}
        {entry.quality && entry.quality > 1 && (
          <div className="absolute top-2 right-2 bg-indigo-600/90 backdrop-blur text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
            {entry.quality}x
          </div>
        )}
      </div>

      {/* Card body */}
      <div className={padClass}>
        <p className={`font-semibold text-gray-900 truncate ${titleSizeClass}`}>
          {entry.fileName || 'Untitled'}.{(entry.format || 'jpg').toLowerCase()}
        </p>
        <div className="flex items-center gap-2 text-[10px] text-gray-400 mt-0.5 flex-wrap">
          <span className="flex items-center gap-1">
            <Clock className="w-2.5 h-2.5" />
            {lastUpdated}
          </span>
          {entry.creditsDeducted ? (
            <span className="bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded">
              {entry.creditsDeducted} credits
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ── helpers ────────────────────────────────────────────────────────── */

function getTs(e: DownloadEntry): number {
  return e.createdAt?.toMillis?.() ?? 0;
}

function formatRelativeTime(ms: number): string {
  if (!ms) return '';
  const diff = Date.now() - ms;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: new Date(ms).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
}

export default withAuth(DownloadsPage);