import {
  UserCircle2, FileText, History, Star, BookOpen, Info, PlayCircle,
  Smartphone, Lightbulb, Share2, Mail, Trophy, Gift, Wallet, Sparkles,
  CreditCard, HelpCircle, FileCheck, ShieldCheck, Crown, Receipt,
} from 'lucide-react';
import type { UserData } from '@/lib/firebase';

export interface ProfileMenuItem {
  label: string;
  icon: any;
  href?: string;
  onClick?: () => void;
  badge?: string;
  badgeColor?: string;   // tailwind utility classes for the badge background/text
}

export interface ProfileMenuSection {
  title: string;
  items: ProfileMenuItem[];
}

export interface ProfileMenuHandlers {
  openProfile: () => void;
  /* Opens the Profile modal pre-selected to the Billing & Plan tab.
     Shows subscription validity, AI credit balance, and transaction history. */
  openBilling: () => void;
  openCoins: () => void;
  openPricing: () => void;
}

/* Single source of truth for the profile menu. Both ProfileDropdown (desktop)
   and the Navbar mobile drawer call this with their own handlers and render
   the result. Adding/removing items here propagates everywhere.

   The `user` arg lets us show different menu items based on subscription:
   - Free users: "Upgrade to Pro" with PRO badge → opens pricing
   - Pro users: "Pro Active" with green badge → opens pricing (for renewal/upgrade) */
export function getProfileSections(h: ProfileMenuHandlers, user?: UserData | null): ProfileMenuSection[] {
  // A user is "Pro" if their plan is pro/premium AND their subscription hasn't expired.
  // proValidUntil is a ms timestamp; missing/null means perpetual (e.g., admins).
  const now = Date.now();
  const isPro = user && (
    user.role === 'admin' ||
    ((user.plan === 'pro' || user.plan === 'premium') && (!user.proValidUntil || user.proValidUntil > now))
  );

  return [
    {
      title: 'Account',
      items: [
        { label: 'Profile Settings', icon: UserCircle2, onClick: h.openProfile },
        { label: 'Billing & Transactions', icon: Receipt, onClick: h.openBilling },
        { label: 'Buy AI Credits',   icon: Wallet,      onClick: h.openCoins,
          badge: '+ ADD', badgeColor: 'bg-amber-400 text-amber-900' },
        isPro
          ? { label: 'Pro Active',          icon: Crown,    onClick: h.openPricing,
              badge: 'ACTIVE', badgeColor: 'bg-gradient-to-r from-emerald-500 to-green-600 text-white' }
          : { label: 'Upgrade to Pro',      icon: Sparkles, onClick: h.openPricing,
              badge: 'PRO',    badgeColor: 'bg-gradient-to-r from-orange-500 to-red-500 text-white' },
      ],
    },
    {
      title: 'My Content',
      items: [
        { label: 'My Projects',          icon: FileText, href: '/dashboard/projects' },
        { label: 'Download History',     icon: History,  href: '/dashboard/downloads' },
        { label: 'Bookmarked Templates', icon: Star,     href: '/dashboard/bookmarks' },
      ],
    },
    {
      title: 'Resources',
      items: [
        { label: 'Watch Tutorial', icon: PlayCircle, href: '/tutorial' },
        { label: 'Download App',   icon: Smartphone, href: '/app',
          badge: 'NEW', badgeColor: 'bg-emerald-500 text-white' },
        { label: 'Blog',           icon: BookOpen,   href: '/blog' },
        { label: 'FAQ',            icon: HelpCircle, href: '/faq' },
        { label: 'Contact Us',     icon: Mail,       href: '/contact' },
      ],
    },
    {
      title: 'Earn & Engage',
      items: [
        { label: 'Share & Earn',     icon: Share2,    href: '/refer',
          badge: 'EARN ₹', badgeColor: 'bg-emerald-500 text-white' },
        { label: 'Suggest Template', icon: Lightbulb, href: '/suggest' },
        { label: 'Leaderboard',      icon: Trophy,    href: '/leaderboard' },
        { label: 'Daily Rewards',    icon: Gift,      href: '/rewards' },
      ],
    },
    {
      title: 'Pages',
      items: [
        { label: 'About Us',       icon: Info,        href: '/about' },
        { label: 'Privacy Policy', icon: ShieldCheck, href: '/privacy-policy' },
        { label: 'Terms of Use',   icon: FileCheck,   href: '/terms' },
        { label: 'Refund Policy',  icon: CreditCard,  href: '/refund-policy' },
      ],
    },
  ];
}

/* All route paths in the profile menu — used by mobile drawer to close on
   navigation and also as a checklist for which page files to create. */
export const PROFILE_MENU_ROUTES = [
  '/dashboard/projects', '/dashboard/downloads', '/dashboard/bookmarks',
  '/tutorial', '/app', '/blog', '/faq', '/contact',
  '/refer', '/suggest', '/leaderboard', '/rewards',
  '/about', '/privacy-policy', '/terms', '/refund-policy',
];