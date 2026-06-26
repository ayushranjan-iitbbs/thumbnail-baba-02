# Thumbnail BABA 🎨

A production-grade thumbnail creation platform built with Next.js 14, Firebase, and Tailwind CSS — inspired by thumbnailguru.in.

## Features

- **50,000+ Templates** — Browse professionally designed thumbnails
- **Canva-like Editor** — Drag & drop elements, text, shapes, images
- **Firebase Auth** — Google, Phone OTP, Email/Password sign-in
- **20 Free Credits** — Given to every new user on signup
- **Admin Panel** — Add/manage templates and elements
- **User Dashboard** — Manage designs and credits
- **Pro/Premium Plans** — Razorpay-ready pricing tiers
- **Fully Responsive** — Mobile, tablet, desktop optimized
- **Dark UI** — Modern dark theme with orange brand accent

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Set up Firebase
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a project
3. Enable Authentication (Google, Phone, Email/Password)
4. Enable Firestore Database
5. Enable Firebase Storage
6. Copy credentials to `.env.local`

```bash
cp .env.local.example .env.local
# Edit .env.local with your Firebase credentials
```

### 3. Run development server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Project Structure

```
thumbnail-baba/
├── app/
│   ├── page.tsx              # Home page with templates grid
│   ├── layout.tsx            # Root layout with AuthProvider
│   ├── globals.css           # Global styles
│   ├── auth/
│   │   ├── login/page.tsx    # Login page
│   │   └── signup/page.tsx   # Signup page
│   ├── editor/page.tsx       # Canva-like editor
│   ├── dashboard/page.tsx    # User dashboard
│   ├── admin/page.tsx        # Admin panel
│   └── pricing/page.tsx      # Pricing page
├── components/
│   ├── layout/
│   │   ├── Navbar.tsx        # Sticky navbar with mobile drawer
│   │   └── Footer.tsx        # Footer with newsletter
│   ├── home/
│   │   ├── Hero.tsx          # Hero + sticky filter bar
│   │   └── TemplateGrid.tsx  # Template cards grid
│   ├── auth/
│   │   └── AuthPage.tsx      # Auth flows (Google/Phone/Email)
│   ├── providers/
│   │   └── AuthProvider.tsx  # Firebase auth state provider
│   └── ui/
│       ├── Button.tsx        # Reusable button
│       ├── Badge.tsx         # Plan/status badges
│       └── Spinner.tsx       # Loading spinner
├── lib/
│   └── firebase.ts           # Firebase init + upsertUser
├── stores/
│   └── authStore.ts          # Zustand auth state
└── public/
    ├── favicon.svg
    └── assets/
        ├── logo.png
        ├── logo-mark.svg
        └── icons/            # SVG icon assets
```

## Firebase Firestore Schema

### users/{uid}
```json
{
  "uid": "string",
  "email": "string | null",
  "phone": "string | null",
  "displayName": "string | null",
  "photoURL": "string | null",
  "credits": 20,
  "plan": "free | pro | premium",
  "isAdmin": false,
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

### templates/{id}
```json
{
  "title": "string",
  "category": "youtube | instagram | facebook | streaming | trending",
  "thumbnail": "string (Firebase Storage URL)",
  "canvasData": "object (editor state)",
  "isPro": false,
  "isTrending": false,
  "isNew": true,
  "likes": 0,
  "downloads": 0,
  "createdBy": "admin uid",
  "createdAt": "timestamp"
}
```

### designs/{id}
```json
{
  "userId": "string",
  "title": "string",
  "thumbnail": "string",
  "canvasData": "object",
  "width": 1280,
  "height": 720,
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

## Environment Variables

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

## Tech Stack

- **Framework:** Next.js 14 (App Router)
- **UI:** Tailwind CSS + Framer Motion
- **Icons:** Lucide React
- **Auth & DB:** Firebase v10
- **State:** Zustand
- **Notifications:** React Hot Toast

## Deployment (Vercel)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Add environment variables in Vercel dashboard
# Go to: Settings > Environment Variables
```

## Making a User Admin

In Firebase Console > Firestore > users > {uid} > Edit:
```json
{ "isAdmin": true }
```

## Credits System

- New users: 20 free credits
- Each download: 1 credit
- Free plan: 20 credits total
- Pro plan (₹299/mo): 500 credits/month
- Premium plan (₹799/mo): Unlimited credits
