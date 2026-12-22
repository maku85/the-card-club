/** @type {import('next').NextConfig} */
import withPWAInit from '@ducanh2912/next-pwa';
import { DECK_FAMILY_IDS, DECK_HISTORY, deckCoverPath } from './src/lib/decks.mjs';
import { validateData } from './src/lib/validate-data.mjs';

const games = validateData();
// HTML references hashed chunks, so every build must refresh every cached page.
const revision = String(Date.now());
const rulesRoutes = games.map(({ id }) => `/regole/${id}`);
const deckCovers = [...DECK_FAMILY_IDS, DECK_HISTORY.id].map(deckCoverPath);

const withPWA = withPWAInit({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  // Keep the offline fallback open when the failed URL is still unavailable.
  reloadOnOnline: false,
  workboxOptions: {
    // The exported .txt payloads are used for navigation through Next.js links.
    additionalManifestEntries: [
      '/',
      '/index.txt',
      ...rulesRoutes.flatMap((route) => [route, `${route}.txt`]),
      ...deckCovers,
    ].map((url) => ({
      url,
      revision,
    })),
    ignoreURLParametersMatching: [
      /^utm_/,
      /^(?:fbclid|_rsc|q|mazzo|giocatori|durata|difficolta|tipo)$/,
    ],
  },
});

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'export',
  // Static export has no image optimizer; deck covers are pre-compressed WebP.
  images: { unoptimized: true },
};

export default withPWA(nextConfig);
