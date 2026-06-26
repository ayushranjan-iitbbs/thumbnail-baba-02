'use client';

import { Info, Sparkles, Users, Rocket } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';

export default function AboutPage() {
  return (
    <PageShell title="About Thumbnail BABA" subtitle="The fastest way to create stunning thumbnails for India" icon={Info} maxWidth="wide">
      <div className="bg-white rounded-2xl p-6 sm:p-10 shadow-sm space-y-6 text-gray-700 leading-relaxed">
        <p>
          <strong>Thumbnail BABA</strong> is built for India's creators — YouTubers, educators,
          news channels, fitness coaches, and small businesses who need professional thumbnails
          without paying premium prices or wrestling with complex design software.
        </p>
        <p>
          We give you templates that work, an editor that's fast, AI tools that actually help, and
          a pricing model that respects your wallet. Whether you're publishing your first video or
          your thousandth, we want to make the thumbnail the easiest part of your workflow.
        </p>
        <div className="grid sm:grid-cols-3 gap-4 pt-4">
          {[
            { icon: Sparkles, title: 'Built for Speed',  body: 'Drag, click, download. No learning curve.' },
            { icon: Users,    title: 'Built for India',  body: 'Templates and pricing tuned for Indian creators.' },
            { icon: Rocket,   title: 'Built to Grow',    body: 'New templates and tools added every week.' },
          ].map(({ icon: Icon, title, body }) => (
            <div key={title} className="border border-gray-100 rounded-xl p-4 bg-gray-50">
              <Icon className="w-6 h-6 text-indigo-500 mb-2" />
              <p className="font-bold text-gray-900">{title}</p>
              <p className="text-sm text-gray-600 mt-1">{body}</p>
            </div>
          ))}
        </div>
        <div className="pt-4 border-t border-gray-100">
          <p className="font-bold text-gray-900 mb-1">Get in touch</p>
          <p>Have feedback or questions? Email us at <a href="mailto:hello@thumbnailbaba.in" className="text-indigo-600 font-semibold">hello@thumbnailbaba.in</a> — we read every message.</p>
        </div>
      </div>
    </PageShell>
  );
}