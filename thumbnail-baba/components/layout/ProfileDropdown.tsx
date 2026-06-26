'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown, Sparkles, LogOut, Shield, LayoutDashboard,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import toast from 'react-hot-toast';
import ProfileModal from '@/components/auth/ProfileModal';
import AddCoinsModal from '@/components/billing/AddCoinsModal';
import PricingModal from '@/components/billing/PricingModal';
import BillingModal from '@/components/billing/BillingModal';
import { getProfileSections } from './profileMenuConfig';

const indigo = { dark: '#1e1b4b', mid: '#312e81', base: '#4338ca', light: '#6366f1' };

export default function ProfileDropdown() {
  const [open, setOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [coinsOpen, setCoinsOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { user } = useAuthStore();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = async () => {
    await signOut(auth);
    toast.success('Logged out successfully');
    router.push('/');
  };

  const sections = getProfileSections({
    openProfile: () => { setOpen(false); setProfileModalOpen(true); },
    openBilling: () => { setOpen(false); setBillingOpen(true); },
    openCoins:   () => { setOpen(false); setCoinsOpen(true); },
    openPricing: () => { setOpen(false); setPricingOpen(true); },
  }, user);

  if (!user) return null;
  const initials = (user.displayName || user.phone || 'U').charAt(0).toUpperCase();

  return (
    <>
      <AnimatePresence>
        {profileModalOpen && <ProfileModal onClose={() => setProfileModalOpen(false)} />}
        {coinsOpen        && <AddCoinsModal onClose={() => setCoinsOpen(false)} />}
        {pricingOpen      && <PricingModal  onClose={() => setPricingOpen(false)} />}
        {billingOpen      && <BillingModal  onClose={() => setBillingOpen(false)} />}
      </AnimatePresence>

      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setOpen(v => !v)}
          className="flex items-center gap-2 border border-indigo-200 hover:border-indigo-300 hover:bg-indigo-50/50 pl-1 pr-3 py-1 rounded-full transition-all"
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0"
            style={{ background: `linear-gradient(135deg, ${indigo.base}, ${indigo.light})` }}
          >
            {user.photoURL
              ? <img src={user.photoURL} alt="" className="w-full h-full object-cover" />
              : <span className="text-white font-bold text-sm">{initials}</span>}
          </div>
          <span className="text-sm font-semibold text-gray-700 max-w-[100px] truncate">
            {user.displayName || `User ${user.phone?.slice(-4) || ''}`}
          </span>
          <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              className="absolute top-full right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-gray-100 z-50 flex flex-col overflow-y-auto overscroll-contain scrollbar-hide"
              style={{ maxHeight: 'min(80vh, 640px)' }}
            >
              <div
                className="px-4 py-4 text-white sticky top-0 z-10"
                style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur flex items-center justify-center overflow-hidden flex-shrink-0">
                    {user.photoURL
                      ? <img src={user.photoURL} alt="" className="w-full h-full object-cover" />
                      : <span className="text-white font-black text-lg">{initials}</span>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-base truncate">
                      {user.displayName || `User ${user.phone?.slice(-4) || ''}`}
                    </p>
                    <p className="text-xs text-white/70 truncate">{user.phone || user.email || ''}</p>
                  </div>
                </div>
                <button
                  onClick={() => { setOpen(false); setCoinsOpen(true); }}
                  className="flex items-center gap-1.5 mt-3 bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-full transition-colors w-full justify-between"
                >
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
                    <span className="text-sm font-medium">Coins: {user.coins ?? 0}</span>
                  </span>
                  <span className="text-[10px] font-black bg-amber-400 text-amber-900 px-1.5 py-0.5 rounded-full">+ ADD</span>
                </button>
                {user.role === 'admin' && (
                  <span className="inline-flex items-center gap-1 mt-2 bg-white/20 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    <Shield className="w-3 h-3" /> ADMIN
                  </span>
                )}
              </div>

              {user.role === 'admin' && (
                <div className="p-2 border-b border-gray-100 bg-orange-50">
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-orange-700 hover:bg-orange-100 transition-colors"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    Admin Dashboard
                    <span className="ml-auto bg-orange-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">ADMIN</span>
                  </Link>
                </div>
              )}

              {sections.map(section => (
                <div key={section.title} className="border-b border-gray-100 last:border-b-0">
                  <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    {section.title}
                  </p>
                  {section.items.map(item => {
                    const content = (
                      <>
                        <item.icon className="w-4 h-4 text-gray-400 group-hover:text-indigo-500 transition-colors flex-shrink-0" />
                        <span className="font-medium flex-1">{item.label}</span>
                        {item.badge && (
                          <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${item.badgeColor || 'bg-gray-200 text-gray-700'}`}>
                            {item.badge}
                          </span>
                        )}
                      </>
                    );
                    const baseCls = 'w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-indigo-50 transition-colors group text-left';
                    if (item.onClick) {
                      return (
                        <button key={item.label} onClick={item.onClick} className={baseCls}>
                          {content}
                        </button>
                      );
                    }
                    return (
                      <Link key={item.label} href={item.href!} onClick={() => setOpen(false)} className={baseCls}>
                        {content}
                      </Link>
                    );
                  })}
                </div>
              ))}

              <div className="border-t border-gray-100 bg-red-50/30 mt-auto">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  LOGOUT
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}