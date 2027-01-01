/**
 * Security headers for the /api/* functions, added by functions/api/_middleware.js.
 * Cloudflare Pages doesn't apply public/_headers to responses made by functions.
 *
 * Keep this the same as the `/*` block in public/_headers, which explains the
 * choices. src/__tests__/security-headers.test.ts fails when they differ.
 */
export const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy':
    'geolocation=(), midi=(), sync-xhr=(), microphone=(), camera=(), magnetometer=(), gyroscope=(), usb=(), fullscreen=(self), payment=()',
}
