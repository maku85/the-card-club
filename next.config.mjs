/** @type {import('next').NextConfig} */
import withPWAInit from '@ducanh2912/next-pwa';
import { EXPORT_REVISION_PREFIX, exportPrecacheFiles } from './src/lib/export-precache.mjs';
import { validateData } from './src/lib/validate-data.mjs';

const games = validateData();
// The build script replaces this revision after Next.js writes the final export.
const revision = `${EXPORT_REVISION_PREFIX}${Date.now()}`;

const withPWA = withPWAInit({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  // Keep the offline fallback open when the failed URL is still unavailable.
  reloadOnOnline: false,
  workboxOptions: {
    // The exported .txt payloads are used for navigation through Next.js links.
    additionalManifestEntries: Array.from(exportPrecacheFiles(games).keys(), (url) => ({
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
