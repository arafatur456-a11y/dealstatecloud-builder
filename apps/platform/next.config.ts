import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js and the previewed sites use inline bootstrap scripts.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // The builder (M6) shows the preview in a frame of its own origin.
  "frame-ancestors 'self'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
];

const renderFiles = [
  '../../packages/templates/**/*',
  '../../packages/runtime/dist/dsb.js',
  '../../node_modules/@fontsource/*/files/*.woff2',
  '../../node_modules/@fontsource-variable/*/files/*.woff2',
  '../../node_modules/@fontsource*/*/package.json',
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Types are checked by `npm run check` (tsc -p apps/platform) in CI. A deploy may install production packages
  // only (no TypeScript, @types or vitest), so `next build` does not repeat the check.
  typescript: { ignoreBuildErrors: true },
  // Previewed sites use /en/about/ addresses like the published ones; the preview route adds missing slashes.
  skipTrailingSlashRedirect: true,
  // Workspace packages are TypeScript source.
  transpilePackages: ['@dsb/renderer', '@dsb/schema', '@dsb/runtime', '@dsb/publisher', '@dsb/bridge'],
  // esbuild is a native binary; the renderer falls back to the prebuilt runtime bundle where it is missing.
  // ssh2 and basic-ftp (publishing) use Node's net/tls and optional native code; they load from node_modules.
  serverExternalPackages: ['esbuild', 'mysql2', 'ssh2', 'basic-ftp'],
  outputFileTracingRoot: repoRoot,
  // The renderer reads designs, fonts and the prebuilt runtime from disk while it renders a preview.
  outputFileTracingIncludes: {
    // instrumentation.ts brings a fresh database up to date (lib/db/ensure.ts) from these files.
    '/**': [
      './migrations/*.sql',
      // The public pages, sign-up and sign-in list the designs (lib/templates.ts listTemplates).
      '../../packages/templates/*/manifest.json',
      '../../packages/templates/*/demo/site.json',
    ],
    // The gallery's live preview renders each design's demo site.
    '/templates/**': renderFiles,
    '/preview/**': renderFiles,
    '/builder-assets/**': renderFiles,
    '/onboarding': ['../../packages/templates/**/*'],
    // The builder reads the design's manifest and sample media.
    '/sites/**': ['../../packages/templates/**/*'],
    // Publishing renders the whole site and adds the ERP bridge's PHP files.
    '/api/sites/**': [...renderFiles, '../../packages/bridge-php/php/**/*'],
    '/api/cron/**': ['../../packages/templates/**/*'],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/preview/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/templates/:id/demo/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
};

export default nextConfig;
