'use client';

import { useState } from 'react';
import { Lightbulb, Send, Loader2 } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';
import toast from 'react-hot-toast';

const CATEGORIES = ['YouTube Thumbnail', 'Instagram Post', 'Instagram Reel', 'Facebook Cover', 'LinkedIn Banner', 'Festival/Event', 'Sale/Marketing', 'Other'];

export default function SuggestPage() {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return toast.error('Please describe the template');
    setSending(true);
    // TODO: wire up to /api/template-suggestions Firestore collection
    setTimeout(() => {
      toast.success('Suggestion received! Top picks get added to our roadmap.');
      setDescription(''); setReference(''); setSending(false);
    }, 800);
  };

  return (
    <PageShell title="Suggest a Template" subtitle="Help us build what you need" icon={Lightbulb} maxWidth="normal">
      <form onSubmit={submit} className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Category</label>
          <select value={category} onChange={e => setCategory(e.target.value)} className="w-full px-4 py-3 border border-gray-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100">
            {CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Describe the template</label>
          <textarea rows={5} value={description} onChange={e => setDescription(e.target.value)} placeholder="e.g., A Diwali sale thumbnail with diyas, gold and red colors, big '50% OFF' text..." className="w-full px-4 py-3 border border-gray-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 resize-none" />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Reference link (optional)</label>
          <input value={reference} onChange={e => setReference(e.target.value)} placeholder="A YouTube video, Instagram post, or any image you like" className="w-full px-4 py-3 border border-gray-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
        </div>
        <button type="submit" disabled={sending} className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-white font-bold shadow-sm disabled:opacity-50" style={{ background: 'linear-gradient(135deg, #312e81, #4338ca)' }}>
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {sending ? 'Sending…' : 'Submit Suggestion'}
        </button>
        <p className="text-xs text-gray-500 text-center">If your suggestion gets built, you'll get 100 bonus credits!</p>
      </form>
    </PageShell>
  );
}