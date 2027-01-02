# Lighthouse CI

`lighthouserc.js` is the source of truth for desktop audited URLs, run count, throttling, and score budgets, while `lighthouserc.mobile.js` extends it with diagnostic mobile thresholds (`continue-on-error: true`). Both local runs and `.github/workflows/lighthouse.yml` (currently paused as `disabled_manually` on GitHub Actions, run locally on demand) use the checked-in `@lhci/cli`; there is no global CLI version.

## Run locally

```bash
npm run build
npm run lighthouse
```

The config starts `npm start`, audits 6 URLs (`/`, `/cv`, `/proyectos`, `/proyectos/apigen`, `/blog`, and `/contacto`) three times, and writes reports locally (`target: 'filesystem'`, `outputDir: '.lighthouseci'`). When `lighthouse.yml` runs on GitHub, it uploads `.lighthouseci` as the `lighthouse-results` artifact for 30 days.

Performance, accessibility, best-practices, SEO, and CLS are blocking assertions. FCP, LCP, and TBT remain warning budgets because shared CI runner variance can affect them.
