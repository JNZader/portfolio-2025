# Cache Optimization Guide

## Overview

This project combines **HTTP cache headers** (global rules in `next.config.ts` plus per-route headers in specific Route Handlers) with **Next.js Server-Side ISR** (`sanityFetch` and GitHub API caching).

There is no client-side SWR cache layer (`swr`) or custom `/api/revalidate` endpoint in the codebase.

## HTTP Cache Headers

### 1. Global immutable static rules (`next.config.ts` → `headers()`)

`next.config.ts` sets `Cache-Control: public, max-age=31536000, immutable` on four static/asset prefixes:

- `/fonts/:path*`
- `/_next/static/:path*`
- `/images/:path*`
- `/ort/:path*` (ONNX Runtime WebAssembly/JS binaries served same-origin for local browser inference)

Because `_next/static` uses content-hashed filenames, 1-year `immutable` caching avoids re-fetches across visits without serving stale bundles.

### 2. Per-route `Cache-Control` headers

Individual routes set explicit cache policies suited to their freshness and sensitivity requirements:

| Route | `Cache-Control` Header | Purpose |
| --- | --- | --- |
| `/feed.xml` (`app/feed.xml/route.ts`) | `public, max-age=3600, s-maxage=7200, stale-while-revalidate=86400` | Cache RSS feed at CDN/browser with 1h/2h TTL |
| `/api/resume` (`app/api/resume/route.ts`) | `public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400` | Cache generated PDF resume for 1h |
| `/api/health` (`app/api/health/route.ts`) | `no-cache, no-store, must-revalidate` | Always reflect live health probe state |
| `/api/admin/health` (`app/api/admin/health/route.ts`) | `no-cache, no-store, must-revalidate` | Prevent caching admin system health status |
| `/api/admin/uptime` (`app/api/admin/uptime/route.ts`) | `private, max-age=60` on success (errors omit `Cache-Control`) | Short private cache for authenticated admin uptime snapshot |
| `/api/data-export/confirm` (`app/api/data-export/confirm/route.ts`) | `no-store, max-age=0` | Prevent caching personal GDPR export downloads |

### 3. CORS for Giscus Custom Theme (`next.config.ts`)

`/giscus-theme.css` restricts cross-origin embedding to the Giscus iframe host:

```typescript
Access-Control-Allow-Origin: https://giscus.app
Access-Control-Allow-Methods: GET, OPTIONS
Access-Control-Allow-Headers: Content-Type
```

## Server-Side Caching (Next.js ISR)

### Sanity CMS (`sanity/lib/client.ts`)

Content fetches use Next.js `revalidate` intervals in Server Components so blog posts, projects, and resume content refresh cleanly without client-side polling.

### GitHub API (`lib/github/queries.ts`)

Public GitHub repository data and non-badge README previews are merged in Server Components with `revalidate = 3600` (1 hour ISR). If Sanity or GitHub is unavailable or unconfigured, pages degrade cleanly to local fallbacks (`lib/data/case-studies/`, `lib/data/resume*.json`).

## References

- [MDN: HTTP Caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching)
- [Next.js Caching](https://nextjs.org/docs/app/building-your-application/caching)
- [Vercel Edge Network](https://vercel.com/docs/edge-network/overview)
