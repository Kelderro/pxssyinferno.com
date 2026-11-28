// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
// Public origin of the site, used for canonical URLs, og:url, absolute
// og:image, the sitemap and robots.txt. Same SITE_URL variable that
// /api/checkout uses for Stripe's return URLs, so cutting over to the custom
// domain (DEPLOY-CLOUDFLARE.md §5) is one setting plus a rebuild. Until then it
// is the production pages.dev address; branch previews also point here (and
// Cloudflare already sends them `x-robots-tag: noindex`).
const site = (process.env.SITE_URL || 'https://pxssyinferno-com.pages.dev').replace(/\/$/, '');

export default defineConfig({
  site,
  // Self-hosted fonts: downloaded from Fontsource at build time and served
  // from this site (no render-blocking Google Fonts stylesheet, no extra
  // connections, no visitor IPs sent to Google). Astro also generates
  // size-adjusted fallback fonts so text doesn't shift when the web font
  // arrives. Weights match what the site used before.
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'Inter',
      cssVariable: '--font-inter',
      weights: [400, 600, 800, 900],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['sans-serif'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'Bungee',
      cssVariable: '--font-bungee',
      weights: [400],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['Impact', 'Arial Black', 'sans-serif'],
    },
  ],
  integrations: [
    sitemap({
      // Order confirmation / cancel pages are not content (also disallowed in robots.txt).
      filter: (page) => {
        const path = new URL(page).pathname;
        return !path.startsWith('/checkout/') && !path.startsWith('/404');
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()]
  }
});
