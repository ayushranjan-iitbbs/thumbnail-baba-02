'use client';

import { BookOpen } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';

export default function BlogPage() {
  return (
    <PageShell title="Blog" subtitle="Tips, tutorials, and creator stories" icon={BookOpen} maxWidth="wide">
      <div className="bg-white rounded-2xl p-12 shadow-sm text-center">
        <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-indigo-50 flex items-center justify-center">
          <BookOpen className="w-10 h-10 text-indigo-500" />
        </div>
        <h2 className="font-black text-gray-900 text-xl mb-2">Coming soon</h2>
        <p className="text-gray-600">We're working on guides about thumbnail psychology, YouTube growth, and AI design. Stay tuned.</p>
      </div>
    </PageShell>
  );
}