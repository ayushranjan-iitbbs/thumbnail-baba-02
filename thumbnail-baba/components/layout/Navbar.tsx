'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell, Crown, Sparkles, Menu, X, LogOut, LayoutDashboard, Shield, Edit3,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useAuthStore } from '@/stores/authStore';
import AuthModal from '@/components/auth/AuthModal';
import ProfileDropdown from '@/components/layout/ProfileDropdown';
import ProfileModal from '@/components/auth/ProfileModal';
import PricingModal from '@/components/billing/PricingModal';
import AddCoinsModal from '@/components/billing/AddCoinsModal';
import BillingModal from '@/components/billing/BillingModal';
import NotificationsPopover from '@/components/layout/NotificationsPopover';
import CustomSizeModal from '@/components/home/CustomSizeModal';
import { getProfileSections } from '@/components/layout/profileMenuConfig';
import toast from 'react-hot-toast';

const ANNOUNCEMENTS = [
  '🎉 AI Tools Are Now Live!',
  '🚀 50,000+ Free Templates Available',
  '⚡ New Templates Added Daily',
  '🎨 Create Stunning Thumbnails',
];

const indigo = {
  dark: '#1e1b4b',
  mid: '#312e81',
  base: '#4338ca',
  light: '#6366f1',
};

interface NavbarProps {
  onResetFilters?: () => void;
}

export default function Navbar({ onResetFilters }: NavbarProps) {
  const [announcementVisible, setAnnouncementVisible] = useState(true);
  const [currentMsg, setCurrentMsg] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModal, setAuthModal] = useState<null | 'login' | 'register'>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [coinsOpen, setCoinsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [showCustomSize, setShowCustomSize] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const bellRefDesktop = useRef<HTMLButtonElement>(null);
  const bellRefMobile = useRef<HTMLButtonElement>(null);
  const { user } = useAuthStore();

  useEffect(() => {
    if (!announcementVisible) return;
    const interval = setInterval(() => {
      setAnimating(true);
      setTimeout(() => {
        setCurrentMsg(prev => (prev + 1) % ANNOUNCEMENTS.length);
        setAnimating(false);
      }, 400);
    }, 3500);
    return () => clearInterval(interval);
  }, [announcementVisible]);

  /* Lock body scroll when mobile menu is open */
  useEffect(() => {
    if (mobileOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const handleLogout = async () => {
    await signOut(auth);
    setMobileOpen(false);
    toast.success('Logged out');
  };

  const openProfile = () => {
    setMobileOpen(false);
    setProfileModalOpen(true);
  };

  /* Compute live Pro subscription status. Used by both desktop + mobile UI.
     A user is "Pro" when their plan is pro/premium AND the proValidUntil
     timestamp (if set) is still in the future. Admins are treated as Pro for
     UI purposes even without a paid subscription. */
  const now = Date.now();
  const isProActive = !!(user && (
    user.role === 'admin' ||
    ((user.plan === 'pro' || user.plan === 'premium') && (!user.proValidUntil || user.proValidUntil > now))
  ));
  const proDaysLeft = user?.proValidUntil && user.proValidUntil > now
    ? Math.max(1, Math.ceil((user.proValidUntil - now) / (24 * 60 * 60 * 1000)))
    : null;
  const proExpiringSoon = proDaysLeft != null && proDaysLeft <= 7;

  /* Mobile menu items — same as ProfileDropdown */
  const profileSections = getProfileSections({
    openProfile,
    openBilling: () => { setMobileOpen(false); setBillingOpen(true); },
    openCoins:   () => setCoinsOpen(true),
    openPricing: () => setPricingOpen(true),
  }, user);

  return (
    <>
      <AnimatePresence>
        {authModal && <AuthModal onClose={() => setAuthModal(null)} initialView={authModal} />}
        {profileModalOpen && <ProfileModal onClose={() => setProfileModalOpen(false)} />}
        {pricingOpen && <PricingModal onClose={() => setPricingOpen(false)} />}
        {coinsOpen && <AddCoinsModal onClose={() => setCoinsOpen(false)} />}
        {billingOpen && <BillingModal onClose={() => setBillingOpen(false)} />}
        {showCustomSize && <CustomSizeModal onClose={() => setShowCustomSize(false)} />}
      </AnimatePresence>

      {/* ============ ANNOUNCEMENT BAR ============ */}
      {announcementVisible && (
        <div className="bg-gradient-to-r from-orange-500 to-orange-400 text-white py-2 px-2 sm:px-4 flex items-center justify-center relative overflow-hidden">
          <div className="flex items-center gap-1.5 sm:gap-3 overflow-hidden max-w-full pr-8 sm:pr-12">
            <div
              className="text-[11px] sm:text-sm font-medium truncate min-w-0"
              style={{
                opacity: animating ? 0 : 1,
                transform: animating ? 'translateY(-12px)' : 'translateY(0)',
                transition: 'opacity 0.35s ease, transform 0.35s ease',
                whiteSpace: 'nowrap',
              }}
            >
              {ANNOUNCEMENTS[currentMsg]}
            </div>
            <button
              onClick={() => !user && setAuthModal('login')}
              className="bg-white text-orange-500 font-bold text-[10px] sm:text-xs px-2 sm:px-3 py-1 rounded-full hover:bg-orange-50 transition-colors whitespace-nowrap flex-shrink-0"
            >
              Try AI Now
            </button>
          </div>
          <button onClick={() => setAnnouncementVisible(false)} className="absolute right-2 sm:right-4 text-white/80 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ============ MAIN NAVBAR ============ */}
      <nav className="bg-white border-b border-indigo-100 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2">

            {/* Logo */}
            <Link href="/" className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0 min-w-0" onClick={() => onResetFilters?.()}>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full overflow-hidden shadow-sm ring-2 ring-indigo-100 flex-shrink-0">
                <img src="/assets/logo.png" alt="Thumbnail BABA" className="w-full h-full object-cover" />
              </div>
              <div className="flex items-baseline gap-0.5 sm:gap-1 min-w-0">
                <span
                  style={{
                    fontFamily: '"Arial Black","Impact","Franklin Gothic Heavy",sans-serif',
                    fontWeight: 900,
                    letterSpacing: '-0.02em',
                    color: indigo.base,
                  }}
                  className="text-[13px] sm:text-xl"
                >THUMBNAIL</span>
                <span
                  style={{
                    fontFamily: '"Arial Black","Impact","Franklin Gothic Heavy",sans-serif',
                    fontWeight: 900,
                    letterSpacing: '-0.02em',
                    color: '#111827',
                  }}
                  className="text-[13px] sm:text-xl"
                >BABA</span>
              </div>
            </Link>

            {/* ============ Desktop right ============ */}
            <div className="hidden sm:flex items-center gap-2.5">
              <div className="relative">
                <button
                  ref={bellRefDesktop}
                  onClick={() => setNotifOpen(v => !v)}
                  className={`p-2 rounded-full transition-colors ${notifOpen ? 'bg-indigo-50 text-indigo-500' : 'hover:bg-indigo-50 text-indigo-300 hover:text-indigo-500'}`}
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5" />
                </button>
                {notifOpen && (
                  <NotificationsPopover
                    onClose={() => setNotifOpen(false)}
                    anchorRef={bellRefDesktop}
                  />
                )}
              </div>

              <Link
                href={user ? '/ai-thumbnail' : '#'}
                onClick={(e) => { if (!user) { e.preventDefault(); setAuthModal('login'); } }}
                className="flex items-center gap-2 text-white font-semibold px-5 py-2.5 rounded-full text-sm transition-all"
                style={{
                  background: `linear-gradient(135deg, ${indigo.light}, ${indigo.base})`,
                  boxShadow: `0 0 18px rgba(99,102,241,0.45)`,
                }}
              >
                <Sparkles className="w-4 h-4" />
                AI Thumbnail
              </Link>

              <button
                onClick={() => setShowCustomSize(true)}
                className="flex items-center gap-2 font-semibold px-5 py-2.5 rounded-full text-sm transition-all border-2 hover:bg-indigo-50"
                style={{ borderColor: indigo.light, color: indigo.base }}
                title="Create custom-size design"
              >
                <Edit3 className="w-4 h-4" />
                Custom Size
              </button>

              {(() => {
                if (isProActive) {
                  // Active subscriber — green pill with days remaining
                  const isAdmin = user?.role === 'admin';
                  return (
                    <button
                      onClick={() => setPricingOpen(true)}
                      className="flex items-center gap-2 text-white font-semibold px-4 py-2 rounded-full text-sm transition-all hover:scale-105"
                      style={{
                        background: proExpiringSoon
                          ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                          : 'linear-gradient(135deg, #10b981, #059669)',
                        boxShadow: proExpiringSoon
                          ? '0 2px 8px rgba(245,158,11,0.4)'
                          : '0 2px 8px rgba(16,185,129,0.3)',
                      }}
                      title={
                        isAdmin                      ? 'Admin — unlimited access'
                        : user?.proValidUntil        ? `Valid until ${new Date(user.proValidUntil).toLocaleDateString()}`
                        : 'Active subscription'
                      }
                    >
                      <Crown className="w-4 h-4" />
                      {isAdmin
                        ? 'Admin'
                        : proDaysLeft != null
                          ? proExpiringSoon
                            ? `Pro · ${proDaysLeft}d left`
                            : 'Pro Active'
                          : 'Pro Active'}
                    </button>
                  );
                }
                // Free user — original Upgrade CTA
                return (
                  <button
                    onClick={() => {
                      if (!user) return setAuthModal('login');
                      setPricingOpen(true);
                    }}
                    className="flex items-center gap-2 text-white font-semibold px-5 py-2.5 rounded-full text-sm transition-all"
                    style={{ background: 'linear-gradient(135deg, #f97316, #ef4444)', boxShadow: '0 2px 8px rgba(249,115,22,0.3)' }}
                  >
                    <Crown className="w-4 h-4" />
                    Upgrade Pro
                    <span className="bg-white text-orange-500 text-[10px] font-black px-2 py-0.5 rounded-full leading-none">20% OFF</span>
                  </button>
                );
              })()}

              {user ? <ProfileDropdown /> : (
                <button
                  onClick={() => setAuthModal('login')}
                  className="font-bold px-5 py-2 rounded-full text-sm transition-all whitespace-nowrap border-2"
                  style={{ borderColor: indigo.light, color: indigo.base }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#eef2ff')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  LOG IN / REGISTER
                </button>
              )}
            </div>

            {/* ============ Mobile right — compact ============ */}
            <div className="sm:hidden flex items-center gap-1 flex-shrink-0">

              {/* Bell — opens notifications popover */}
              <div className="relative">
                <button
                  ref={bellRefMobile}
                  onClick={() => setNotifOpen(v => !v)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-all flex-shrink-0 ${notifOpen ? 'bg-indigo-50 text-indigo-500' : 'text-indigo-300 hover:bg-indigo-50'}`}
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                </button>
                {notifOpen && (
                  <NotificationsPopover
                    onClose={() => setNotifOpen(false)}
                    anchorRef={bellRefMobile}
                  />
                )}
              </div>

              {/* Crown icon button — green when Pro active, amber when expiring, orange when free */}
              <button
                onClick={() => {
                  if (!user) return setAuthModal('login');
                  setPricingOpen(true);
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white transition-all flex-shrink-0"
                style={{
                  background: isProActive
                    ? (proExpiringSoon ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #10b981, #059669)')
                    : 'linear-gradient(135deg, #f97316, #ef4444)',
                  boxShadow: isProActive
                    ? (proExpiringSoon ? '0 2px 6px rgba(245,158,11,0.4)' : '0 2px 6px rgba(16,185,129,0.3)')
                    : '0 2px 6px rgba(249,115,22,0.3)',
                }}
                aria-label={isProActive ? 'Pro Active' : 'Upgrade Pro'}
                title={
                  user?.role === 'admin'      ? 'Admin'
                  : isProActive && proDaysLeft ? `Pro · ${proDaysLeft} days left`
                  : isProActive                ? 'Pro Active'
                  : 'Upgrade to Pro'
                }
              >
                <Crown className="w-3.5 h-3.5" />
              </button>

              {/* AI Thumbnail — compact icon-only pill on mobile (label was overflowing) */}
              <Link
                href={user ? '/ai-thumbnail' : '#'}
                onClick={(e) => { if (!user) { e.preventDefault(); setAuthModal('login'); } }}
                className="flex items-center gap-1 text-white font-semibold px-2 py-1.5 rounded-full text-[10px] transition-all flex-shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${indigo.light}, ${indigo.base})`,
                  boxShadow: `0 0 8px rgba(99,102,241,0.35)`,
                }}
                aria-label="AI Thumbnail"
                title="AI Thumbnail Generator"
              >
                <Sparkles className="w-3 h-3" />
                AI
              </Link>

              {/* Custom Size lives in the mobile drawer now (not the top bar)
                 — it was making the navbar overflow on small screens. */}

              {/* Hamburger */}
              <button
                onClick={() => setMobileOpen(true)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-100 transition-colors flex-shrink-0"
                aria-label="Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* ============ MOBILE FULL-SCREEN DRAWER ============ */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm sm:hidden"
            />

            {/* Drawer slides in from right */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 right-0 w-[88%] max-w-sm z-[90] bg-white shadow-2xl flex flex-col sm:hidden"
            >
              {/* Drawer header */}
              <div className="flex items-center justify-between p-4 border-b border-gray-100 flex-shrink-0">
                <Link href="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-indigo-100">
                    <img src="/assets/logo.png" alt="" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex items-baseline gap-0.5">
                    <span
                      style={{
                        fontFamily: '"Arial Black","Impact",sans-serif',
                        fontWeight: 900, letterSpacing: '-0.02em', color: indigo.base,
                      }}
                      className="text-sm"
                    >THUMBNAIL</span>
                    <span
                      style={{
                        fontFamily: '"Arial Black","Impact",sans-serif',
                        fontWeight: 900, letterSpacing: '-0.02em', color: '#111827',
                      }}
                      className="text-sm"
                    >BABA</span>
                  </div>
                </Link>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-2 rounded-full hover:bg-gray-100 text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer scrollable body */}
              <div
                className="flex-1 overflow-y-auto overscroll-contain"
                style={{ scrollBehavior: 'smooth', WebkitOverflowScrolling: 'touch' }}
              >
                {/* Quick action — Custom Size. Always visible at top of drawer
                   for both logged-in and logged-out users since this is the
                   key "start a new design" entry point. */}
                <div className="p-3 border-b border-gray-100">
                  <button
                    onClick={() => { setMobileOpen(false); setShowCustomSize(true); }}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-white font-semibold text-sm shadow-md transition-transform active:scale-95"
                    style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
                  >
                    <Edit3 className="w-4 h-4 flex-shrink-0" />
                    <span className="flex-1 text-left">Custom Size</span>
                    <span className="text-[10px] font-black bg-white/20 backdrop-blur px-2 py-0.5 rounded-full">NEW</span>
                  </button>
                </div>

                {user ? (
                  <>
                    {/* User card */}
                    <div className="p-4 text-white" style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}>
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full overflow-hidden bg-white/20 flex items-center justify-center flex-shrink-0 ring-2 ring-white/30">
                          {user.photoURL
                            ? <img src={user.photoURL} alt="" className="w-full h-full object-cover" />
                            : <span className="font-bold text-lg">{(user.displayName || 'U')[0].toUpperCase()}</span>
                          }
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate">{user.displayName || 'User'}</p>
                          <button
                            onClick={() => { setMobileOpen(false); setCoinsOpen(true); }}
                            className="flex items-center gap-1.5 mt-1 bg-white/15 hover:bg-white/25 px-2 py-1 rounded-full transition-colors"
                          >
                            <Sparkles className="w-3 h-3 text-yellow-300" />
                            <span className="text-xs font-semibold">Coins: {user.coins ?? 0}</span>
                            <span className="text-[10px] font-black bg-amber-400 text-amber-900 px-1.5 py-0.5 rounded-full">+ ADD</span>
                          </button>
                          {user.role === 'admin' && (
                            <span className="inline-flex items-center gap-1 mt-1.5 bg-white/20 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              <Shield className="w-2.5 h-2.5" /> ADMIN
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Admin panel quick link */}
                    {user.role === 'admin' && (
                      <Link
                        href="/admin"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-3 px-4 py-3 text-sm font-semibold text-orange-700 bg-orange-50 hover:bg-orange-100 transition-colors border-b border-orange-100"
                      >
                        <LayoutDashboard className="w-4 h-4" />
                        Admin Dashboard
                        <span className="ml-auto bg-orange-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">NEW</span>
                      </Link>
                    )}

                    {/* Sectioned profile menu */}
                    {profileSections.map(section => (
                      <div key={section.title} className="border-t border-gray-100 first:border-t-0">
                        <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          {section.title}
                        </p>
                        {section.items.map(item => {
                          const content = (
                            <>
                              <item.icon className="w-4 h-4 text-gray-400 group-hover:text-indigo-500 flex-shrink-0" />
                              <span className="font-medium flex-1">{item.label}</span>
                              {item.badge && (
                                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${item.badgeColor || 'bg-gray-200 text-gray-700'}`}>
                                  {item.badge}
                                </span>
                              )}
                            </>
                          );
                          const baseCls = 'w-full flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-indigo-50 transition-colors group text-left';
                          if (item.onClick) {
                            return (
                              <button
                                key={item.label}
                                onClick={() => { setMobileOpen(false); item.onClick!(); }}
                                className={baseCls}
                              >
                                {content}
                              </button>
                            );
                          }
                          return (
                            <Link
                              key={item.label}
                              href={item.href!}
                              onClick={() => setMobileOpen(false)}
                              className={baseCls}
                            >
                              {content}
                            </Link>
                          );
                        })}
                      </div>
                    ))}

                    {/* Logout */}
                    <div className="border-t border-gray-100 bg-red-50/30">
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        LOGOUT
                      </button>
                    </div>
                  </>
                ) : (
                  /* Not logged in */
                  <div className="p-4 space-y-3">
                    <button
                      onClick={() => { setMobileOpen(false); setAuthModal('login'); }}
                      className="w-full text-white font-bold py-3 rounded-full text-sm"
                      style={{ background: `linear-gradient(135deg, ${indigo.mid}, ${indigo.base})` }}
                    >
                      LOG IN
                    </button>
                    <button
                      onClick={() => { setMobileOpen(false); setAuthModal('register'); }}
                      className="w-full border-2 font-bold py-2.5 rounded-full text-sm"
                      style={{ borderColor: indigo.light, color: indigo.base }}
                    >
                      REGISTER
                    </button>

                    <div className="pt-4 border-t border-gray-100 space-y-1">
                      {['Blog', 'Contact', 'Watch Tutorial', 'About', 'Privacy Policy', 'Terms', 'FAQ'].map(p => (
                        <Link
                          key={p}
                          href={`/${p.toLowerCase().replace(/\s/g, '-')}`}
                          onClick={() => setMobileOpen(false)}
                          className="block px-3 py-2 text-sm text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                        >
                          {p}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
