'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Star, Loader2 } from 'lucide-react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import PageShell from '@/components/layout/PageShell';
import { withAuth } from '@/components/providers/withAuth';

interface Bookmark {
  id: string;
  templateId: string;
  title?: string;
  thumbnail?: string;
}

function BookmarksPage() {
  const { user } = useAuthStore();
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.uid) return;
    (async () => {
      try {
        const snap = await getDocs(query(
          collection(db, 'bookmarks'),
          where('userId', '==', user.uid),
          limit(200),
        ));
        const docs = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
        docs.sort((a: any, b: any) => {
          const ta = a.createdAt?.toMillis?.() ?? Date.now();
          const tb = b.createdAt?.toMillis?.() ?? Date.now();
          return tb - ta;
        });
        setBookmarks(docs);
      } catch (e: any) {
        console.error('[Bookmarks] Failed to load:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.uid]);

  return (
    <PageShell title="Bookmarked Templates" subtitle="Your favorite designs, saved for later" icon={Star} maxWidth="full">
      {loading ? (
        <div className="bg-white rounded-2xl p-12 shadow-sm flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
        </div>
      ) : bookmarks.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 shadow-sm text-center">
          <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-amber-50 flex items-center justify-center">
            <Star className="w-10 h-10 text-amber-500" />
          </div>
          <h2 className="font-black text-gray-900 text-xl mb-2">No bookmarks yet</h2>
          <p className="text-gray-600 mb-6">Click the star icon on any template to save it here.</p>
          <Link href="/" className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-3 rounded-lg">
            Browse templates
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {bookmarks.map(b => (
            <Link key={b.id} href={`/editor?template=${b.templateId}`} className="group bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all">
              <div className="aspect-video bg-gray-100 overflow-hidden">
                {b.thumbnail
                  ? <img src={b.thumbnail} alt={b.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  : <div className="w-full h-full flex items-center justify-center text-gray-300">No preview</div>}
              </div>
              <div className="p-4 flex items-center justify-between">
                <p className="font-semibold text-gray-900 truncate flex-1">{b.title || 'Template'}</p>
                <Star className="w-4 h-4 text-amber-400 fill-amber-400 flex-shrink-0" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </PageShell>
  );
}

export default withAuth(BookmarksPage);