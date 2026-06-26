'use client';

import { useState } from 'react';
import { Mail, MessageCircle, Send, Loader2 } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';
import toast from 'react-hot-toast';

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return toast.error('Please fill all fields');
    setSending(true);
    // TODO: wire up to /api/contact route that emails support@
    setTimeout(() => {
      toast.success("Thanks! We'll get back to you within 24 hours.");
      setName(''); setEmail(''); setMessage(''); setSending(false);
    }, 800);
  };

  return (
    <PageShell title="Contact Us" subtitle="We're here to help" icon={Mail} maxWidth="normal">
      <div className="grid lg:grid-cols-5 gap-6">
        <form onSubmit={submit} className="lg:col-span-3 bg-white rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Your name</label>
            <input value={name} onChange={e => setName(e.target.value)} className="w-full px-4 py-3 border border-gray-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full px-4 py-3 border border-gray-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Message</label>
            <textarea rows={5} value={message} onChange={e => setMessage(e.target.value)} className="w-full px-4 py-3 border border-gray-200 rounded-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 resize-none" />
          </div>
          <button type="submit" disabled={sending} className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-white font-bold shadow-sm disabled:opacity-50" style={{ background: 'linear-gradient(135deg, #312e81, #4338ca)' }}>
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {sending ? 'Sending…' : 'Send Message'}
          </button>
        </form>
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-2xl p-6 shadow-sm">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center mb-3"><Mail className="w-5 h-5 text-indigo-600" /></div>
            <p className="font-bold text-gray-900">Email</p>
            <a href="mailto:hello@thumbnailbaba.in" className="text-sm text-indigo-600">hello@thumbnailbaba.in</a>
            <p className="text-xs text-gray-500 mt-2">We reply within 24 hours.</p>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-sm">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center mb-3"><MessageCircle className="w-5 h-5 text-emerald-600" /></div>
            <p className="font-bold text-gray-900">WhatsApp</p>
            <a href="https://wa.me/919801888417" target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-600">+91 98018 88417</a>
            <p className="text-xs text-gray-500 mt-2">Mon–Sat, 10am–7pm IST</p>
          </div>
        </div>
      </div>
    </PageShell>
  );
}