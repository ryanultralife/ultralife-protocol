import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'UltraLife Protocol (UL) — Ownerless Preprod Companion',
  description:
    'The bar for participation is: can you talk? Ownerless Cardano Preprod companion: WebAuthn/2FA onboarding, CIP-30 + Preprod signing, scoped delegation, UBI, bioregions, receipts, and LLM specs.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' }
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }]
  }
};

export const viewport: Viewport = {
  themeColor: '#09090B',
  width: 'device-width',
  initialScale: 1
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="alternate" type="text/plain" href="/llms.txt" title="UltraLife Protocol LLM Bootstrap" />
        <link rel="alternate" type="text/plain" href="/llms-full.txt" title="UltraLife Protocol Full LLM Spec" />
        <link rel="describedby" type="application/json" href="/api/spec" />
      </head>
      <body className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-zinc-200 selection:text-zinc-950">
        {children}
      </body>
    </html>
  );
}
