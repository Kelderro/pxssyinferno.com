// @ts-check
import { defineConfig, fontProviders } from 'astro/config'

import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// https://astro.build/config
// Public origin of the site, used for canonical URLs, og:url, absolute
// og:image, the sitemap and robots.txt. Same SITE_URL variable that
// /api/checkout uses for Stripe's return URLs, so cutting over to the custom
// domain (DEPLOY-CLOUDFLARE.md §5) is one setting plus a rebuild. Until then it
// is the production pages.dev address; branch previews also point here (and
// Cloudflare already sends them `x-robots-tag: noindex`).
const site = (process.env.SITE_URL || 'https://pxssyinferno-com.pages.dev').replace(/\/$/, '')

// The currency script is inlined in <head> by Layout.astro (is:inline, so it
// runs before first paint). Astro doesn't hash is:inline scripts, so allow it
// by its hash here; the bytes are the same file, so this can't drift.
const currencyInitHash =
  'sha256-' +
  createHash('sha256')
    .update(readFileSync(new URL('./src/scripts/currency-init.js', import.meta.url)))
    .digest('base64')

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
  // No Markdown code blocks on this site; Shiki's inline styles would clash with the CSP.
  markdown: { syntaxHighlight: false },
  // Content-Security-Policy: Astro adds a per-page <meta http-equiv> with
  // hashes for the scripts and styles it renders (plus the one is:inline script, below), so
  // no 'unsafe-inline'. NOTE: define:vars scripts are NOT hashed and get
  // blocked; pass page data in a <script type="application/json"> instead
  // (see products/[slug].astro). Headers a <meta> can't carry
  // (frame-ancestors, HSTS, ...) are in public/_headers.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        // Product photos from the Sanity CDN; data: for tiny inline images.
        "img-src 'self' https://cdn.sanity.io data:",
        "font-src 'self'",
        // Same-origin fetches only (/api/checkout, /api/contact, ...).
        "connect-src 'self'",
        // Cloudflare Turnstile renders its challenge in an iframe.
        'frame-src https://challenges.cloudflare.com',
        "form-action 'self'",
        "base-uri 'self'",
        "object-src 'none'",
      ],
      scriptDirective: {
        // Turnstile's loader script (forms); everything else is hashed or same-origin.
        resources: ["'self'", 'https://challenges.cloudflare.com'],
        hashes: [currencyInitHash],
      },
    },
  },
  // Put the CSS in a <style> in each page instead of a separate stylesheet:
  // saves a render-blocking request (~0.3 s on slow mobile connections) for
  // ~7 KB more HTML per page. The CSP above hashes these inline styles.
  build: { inlineStylesheets: 'always' },
  integrations: [
    sitemap({
      // Order confirmation / cancel pages are not content (also disallowed in robots.txt).
      filter: (page) => {
        const path = new URL(page).pathname
        return !path.startsWith('/checkout/') && !path.startsWith('/404')
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
})
