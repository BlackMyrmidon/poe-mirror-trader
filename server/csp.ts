/**
 * Production Content Security Policy for the local UI.
 *
 * Dev-mode Vite HMR is intentionally not covered (the dev server is not used by
 * the packaged app); production Electron and standalone builds are served by
 * server/standalone.ts with this header.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  // React sets inline style attributes for progress bars and overlay geometry.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.poecdn.com https://*.poe.ninja",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
