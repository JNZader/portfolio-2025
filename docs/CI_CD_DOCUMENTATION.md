# CI/CD pipeline

The repository defines 8 workflows under `.github/workflows/`:

- **Active on GitHub Actions:** `Security` (PRs targeting `main`, pushes to `main`, and weekly schedule; includes Dependency Review, Gitleaks, CodeQL JS + Python, blocking `npm audit --audit-level=critical`, and advisory `--audit-level=high`), `Release` (pushes to `main`: quality gate + `release-please`), `ML tests` (filtered by `paths:` on `ml/**` and `lib/qa/**`), and `Retrain chat model` (filtered on QA corpus files, self-hosted GPU runner).
- **Paused (`disabled_manually`) on GitHub Actions:** `CI`, `Tests`, `E2E`, and `Lighthouse`. These workflows stay in the repo for on-demand/local execution (`npm run verify`, `npm run test:coverage`, `npm run e2e`, `npm run lighthouse`, and `./ci-local/ci-local.sh`) without consuming GitHub Actions minutes automatically. The app workflows `CI`, `Tests`, `E2E`, `Lighthouse`, and `Security` do not use `paths:` filters; `CI` and `Tests` cover `main` and `develop`, while `E2E`, `Lighthouse`, and `Security` target `main`.

Pull requests targeting `develop` do not trigger E2E, Lighthouse, or pull-request Security jobs.

## Pull-request gates

| Workflow | Required work | Artifacts |
| --- | --- | --- |
| CI | Biome, TypeScript, production build | — |
| Tests | Vitest with explicit first-party coverage surface | `coverage-report` (7 days), Codecov |
| E2E | Production build and Playwright browser matrix | `playwright-report`, `test-results` (30 days) |
| Lighthouse | `lighthouserc.js` via the checked-in `@lhci/cli` | `lighthouse-results` (30 days) |
| Security | Dependency review, CodeQL, npm audit | GitHub security results |

CI uses dummy service credentials only to build and exercise non-networked paths. Redis is required in production because it stores the single-use GDPR export/deletion confirmation tokens as well as rate-limit state.

## Release

A push to `main` first runs the release quality gate (`verify`, unit tests, and production build). Only then does `release-please` open or update the release PR against `main`; merging that release PR tags `vX.Y.Z`, updates `CHANGELOG.md`, and publishes a GitHub Release.

## Local verification

```bash
npm ci
npx prisma generate
npm run verify
npm run test:coverage
npm run build
npm run e2e
npm run lighthouse
```

`lighthouserc.js` defines the desktop budgets and `lighthouserc.mobile.js` runs mobile diagnostics (`continue-on-error: true` in CI). Playwright reports are saved locally to `playwright-report/` (and failures to `test-results/`), while Lighthouse reports are saved to `.lighthouseci` (`target: 'filesystem'`), and both are uploaded as workflow artifacts for 30 days, even when a workflow fails.

## Coverage contract

Vitest includes first-party `app/actions`, `app/api`, `components`, `hooks`, and `lib` files (excluding generated/data/template-only code). The current rounded floors are 35% lines, 35% statements, 30% functions, and 25% branches; they reflect the measured baseline while preventing regressions from hiding behind import-only coverage. Raise these floors as the uncovered surface gains tests.
