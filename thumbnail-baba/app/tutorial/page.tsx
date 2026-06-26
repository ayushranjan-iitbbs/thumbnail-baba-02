'use client';

import { PlayCircle, Image as ImageIcon, Type, Layers, Download } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';

const TUTORIALS = [
  { icon: ImageIcon, title: 'Pick a template',     body: 'Browse our gallery, search by category, or use the eye icon to preview before opening.' },
  { icon: Type,      title: 'Edit text and images', body: 'Double-click any text to edit. Drag images from your computer or use AI to generate fresh art.' },
  { icon: Layers,    title: 'Add layers and effects', body: 'Combine shapes, icons, and stickers. Apply filters, gradients, and rotations to bring your design to life.' },
  { icon: Download,  title: 'Download in HD',      body: 'Click Download → choose format and quality → done. Your file is ready to upload to YouTube or Instagram.' },
];

export default function TutorialPage() {
  return (
    <PageShell title="Watch Tutorials" subtitle="Get started in under 5 minutes" icon={PlayCircle} maxWidth="wide">
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        {/* Video placeholder */}
        <div className="aspect-video bg-gradient-to-br from-indigo-900 via-indigo-700 to-indigo-500 flex items-center justify-center text-white">
          <div className="text-center px-4">
            <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-white/15 backdrop-blur flex items-center justify-center">
              <PlayCircle className="w-12 h-12" />
            </div>
            <p className="font-bold text-lg">Tutorial coming soon</p>
            <p className="text-sm text-white/70 mt-1">Subscribe to our YouTube channel to be notified</p>
          </div>
        </div>
        <div className="p-6 sm:p-8 grid sm:grid-cols-2 gap-4">
          {TUTORIALS.map(({ icon: Icon, title, body }, i) => (
            <div key={i} className="flex gap-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center flex-shrink-0">
                <Icon className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <p className="font-bold text-gray-900">{i + 1}. {title}</p>
                <p className="text-sm text-gray-600 mt-0.5">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </PageShell>
  );
}