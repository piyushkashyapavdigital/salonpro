import type { NextConfig } from 'next';

/**
 * SalonPro's server side: the API, on Vercel (or on this machine behind
 * `scripts/serve.sh`), plus the hosted review pages and web workspaces.
 *
 * The API itself lives in `@salonpro/core` (framework-free business logic) and
 * is exposed by `app/api/[...path]/route.ts`; this config only wires the
 * workspace packages into the build and sets defence-in-depth headers for the
 * HTML surface.
 */
const isDev = process.env.NODE_ENV !== 'production';

/* Razorpay checkout loads its own script/frame; everything else stays 'self'.
 * Next.js hydrates with inline bootstrap scripts, hence 'unsafe-inline' for
 * scripts in this single-page workspace bundle. */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://checkout.razorpay.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com",
  "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const config: NextConfig = {
  /* The API package is TypeScript source, not a prebuilt bundle. */
  transpilePackages: ['@salonpro/core', '@salonpro/shared'],

  /* Native/database drivers must not be bundled: `pg` opens sockets and PGlite
   * ships a wasm build + worker files that a bundler cannot inline. */
  serverExternalPackages: ['pg', '@electric-sql/pglite'],

  poweredByHeader: false,

  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders },
    ];
  },
};

export default config;
