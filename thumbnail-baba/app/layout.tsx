import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from 'react-hot-toast';
import AuthProvider from '@/components/providers/AuthProvider';

export const metadata: Metadata = {
  title: 'Thumbnail BABA — Create Stunning Thumbnails for Free',
  description: 'Create professional YouTube, Instagram & Facebook thumbnails in seconds. 50,000+ free templates.',
  icons: { icon: '/favicon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Bebas+Neue&family=Anton&family=Oswald:wght@500;600;700&family=Montserrat:wght@600;700;800;900&family=Poppins:wght@500;600;700;800;900&family=Playfair+Display:ital,wght@0,400;0,700;0,900;1,400;1,700&family=Lobster&family=Pacifico&family=Caveat:wght@400;700&family=Permanent+Marker&family=Press+Start+2P&family=Bungee&family=Righteous&family=Black+Ops+One&family=Tiro+Devanagari+Hindi&family=Hind:wght@400;500;600;700&family=Mukta:wght@400;500;600;700;800&family=Anek+Devanagari:wght@400;500;600;700;800&family=Noto+Sans+Devanagari:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="bg-gray-50 text-gray-900 antialiased" suppressHydrationWarning>
        <AuthProvider>
          {children}
        </AuthProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: '#ffffff',
              color: '#0f172a',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              fontSize: '14px',
              boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
            },
            success: { iconTheme: { primary: '#16a34a', secondary: '#ffffff' } },
          }}
        />
      </body>
    </html>
  );
}