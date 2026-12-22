import type { Metadata } from 'next';
import { Cormorant_Garamond } from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import './styles/catalog.css';
import './styles/game-table.css';
import './styles/modals.css';
import './styles/scoreboard.css';
import './styles/accessibility.css';
import './styles/offline.css';
import { SITE_URL } from '@/lib/site';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
  display: 'swap',
});

export const viewport = {
  themeColor: '#f6f6f6',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'The Card Club — Regole di giochi di carte',
  description:
    'Un piccolo archivio di giochi di carte — napoletane, francesi, e qualche mazzo speciale.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'The Card Club',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  verification: {
    google: 'i8CcsSnOaZLdKNZGEhZoq3MXmAhoy8w5-eyBpEBbMns',
  },
};

const cloudflareBeaconToken = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={cormorant.variable}>
      <body>{children}</body>
      {cloudflareBeaconToken && (
        <Script
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon={`{"token": "${cloudflareBeaconToken}"}`}
          strategy="afterInteractive"
        />
      )}
    </html>
  );
}
