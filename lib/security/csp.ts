/**
 * Content-Security-Policy sent on every route.
 *
 * Local mode adds only what Transformers.js needs in the browser:
 * - `wasm-unsafe-eval` so ONNX Runtime can compile its wasm glue
 * - `worker-src 'self' blob:` for the module worker and the blob URL ORT
 *   builds from the wasm factory
 * - Hugging Face Hub plus the hosts a real download redirects to
 *
 * Verified against `onnx-community/LFM3-1.7B-ONNX` (q4f16 weights and
 * tokenizer): the Hub 302s to `us.aws.cdn.hf.co` (Xet) and advertises
 * `cas-server.xethub.hf.co` for reconstruction metadata. `*.hf.co` covers
 * those and other regions (`eu.aws.cdn.hf.co`, …). `*.huggingface.co` covers
 * legacy `cdn-lfs*.huggingface.co` LFS redirects. The wasm files themselves
 * are copied to `/ort/` and are not loaded from a CDN.
 *
 * COOP and COEP are intentionally absent. Cross-origin isolation would break
 * Giscus and Vercel Analytics. WASM therefore runs single-threaded.
 *
 * Tradeoff: `'unsafe-inline'` stays enabled on `script-src` and `style-src` so
 * Next.js 16 static/ISR routes can hydrate inline framework/script tags without
 * switching every route to per-request dynamic rendering with middleware nonces.
 */

interface PolicyEnv {
  NODE_ENV?: string;
  CI?: string;
  VERCEL_ENV?: string;
}

const SCRIPT_HOSTS = [
  'https://va.vercel-scripts.com',
  'https://*.giscus.app',
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
  'https://*.sanity.io',
  'https://core.sanity-cdn.com',
  'https://browser.sentry-cdn.com',
] as const;

const PREVIEW_ONLY_SCRIPT_HOSTS = ['https://vercel.live'] as const;

const CONNECT_HOSTS = [
  'https://*.sanity.io',
  'https://cdn.sanity.io',
  'https://sanity-cdn.com',
  'https://*.sanity-cdn.com',
  'https://*.upstash.io',
  'https://vitals.vercel-insights.com',
  'https://va.vercel-scripts.com',
  'https://www.google-analytics.com',
  'https://analytics.google.com',
  'https://huggingface.co',
  'https://hf.co',
  'https://*.huggingface.co',
  'https://*.hf.co',
  'https://*.ingest.sentry.io',
  'https://*.ingest.us.sentry.io',
] as const;

export function buildContentSecurityPolicy(env: PolicyEnv = process.env): string {
  const upgrade = env.NODE_ENV === 'production' && !env.CI ? ['upgrade-insecure-requests'] : [];
  const allowVercelFeedback = env.NODE_ENV !== 'production' || env.VERCEL_ENV === 'preview';
  const scriptHosts = allowVercelFeedback
    ? [...SCRIPT_HOSTS, ...PREVIEW_ONLY_SCRIPT_HOSTS]
    : [...SCRIPT_HOSTS];

  return [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline' ${scriptHosts.join(' ')}`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://maxcdn.bootstrapcdn.com",
    "img-src 'self' data: blob: https://cdn.sanity.io https://avatars.githubusercontent.com https://media.licdn.com https://www.google-analytics.com https://www.googletagmanager.com https://img.shields.io https://badgen.net https://raw.githubusercontent.com https://github.com https://api.securityscorecards.dev https://codecov.io https://results.pre-commit.ci",
    "font-src 'self' https://fonts.gstatic.com https://maxcdn.bootstrapcdn.com data:",
    `connect-src 'self' ${CONNECT_HOSTS.join(' ')}`,
    "frame-src 'self' https://giscus.app",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...upgrade,
  ].join('; ');
}
