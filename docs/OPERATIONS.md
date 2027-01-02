# Operación y Runbooks (Tier 2 — Small Production)

Documento operativo para `portfolio-2025`. Complementa las alertas en Sentry, Vercel Crons y UptimeRobot.

## 1. Matriz de dependencias y degradación

| Dependencia | Flujos afectados | Comportamiento ante falla | Señal principal |
|---|---|---|---|
| **PostgreSQL (Prisma)** | Newsletter, GDPR export/delete, Cron retención, `/api/health` | Error 500/503 explícito; `/api/health` responde `503` | Sentry + `/api/admin/health` (`database: error`) + UptimeRobot |
| **Upstash Redis** | Contacto, Newsletter, Confirm/Unsub, GDPR, `/api/qa`, `/api/health` | **Fail-closed (`503`)** en mutaciones y `/api/qa`; **fail-open** en lectura/health público | `/api/admin/health` (`redis: error`) + logs `rate-limit` |
| **Sanity CMS** | `/blog`, `/blog/[slug]`, `/proyectos`, `/cv` (ES) | Degrada a vacío o case studies/JSON locales en listados; HTTP 500 en detalle si falla fetch | Sentry (`blog`/`sitemap`) |
| **Resend** | Contacto, Newsletter confirm/welcome/broadcast, GDPR links | Capturado por `logger.error` (verificando `sendResult.error`); contacto/GDPR anti-enumeración loguean sin filtrar | Sentry (`Failed to send ...`) |
| **Gemini (`@ai-sdk/google`)** | `POST /api/qa` | Fallback `gemini-3.5-flash` -> `gemini-2.5-flash` (`warn` intermedio); outage total emite sentinel + `logger.error` | Sentry (`QA model chain exhausted`) |
| **Vercel Cron** | `/api/cron/gdpr-retention` (`0 4 * * *` UTC) | Requiere `CRON_SECRET`; monitoreado con `Sentry.withMonitor('gdpr-retention')` | Sentry Crons + Vercel Cron Logs |

## 2. SLIs mínimos (Tier 2)

- **Disponibilidad externa (`/`, `/api/health`):** verificada vía UptimeRobot (intervalo <= 5 min).
- **Mutaciones críticas (`/contacto`, `/newsletter`, `/api/data-*`):** `0` errores no capturados sin registro; alertas Sentry ruteadas por email/push al owner.
- **Cumplimiento cron GDPR:** 1 ejecución `200 OK` cada 24h (`maxRuntime: 5m`, `checkinMargin: 10m`).
- **Latencia `/api/qa`:** registrada en evento `qa_model_response` con `model`, `duration` (ms) y `totalTokens`.

## 3. Runbooks rápidos ante incidentes

1. **Upstash Redis caído (`503` en formularios / `/api/qa`):**
   - Abrir `/admin` -> revisar tarjeta `Rate Limiting & Tokens (Upstash Redis)`.
   - Validar estado de cuota/region en consola Upstash y rotación de `UPSTASH_REDIS_REST_*` en Vercel Production.
2. **PostgreSQL degradado (`/api/health` en `503`):**
   - Revisar motivo redactado en logs JSON (`Health check: System unhealthy` → campo `reason`) y Sentry.
   - Validar `DATABASE_URL` (pooler) y `DIRECT_URL` si hubo migración pendiente (`prisma migrate deploy`).
3. **Resend rechazando envíos:**
   - Buscar `Failed to send` en Sentry/Vercel Logs para ver `Error.message` exacto (cuota, dominio no verificado o `RESEND_API_KEY`).
4. **Cron GDPR omitido o con `401`/`503`:**
   - Verificar `CRON_SECRET` en Vercel Production y probar manualmente con `Authorization: Bearer $CRON_SECRET`.
5. **Cómo leer logs en producción:**
   - Cada evento `info`/`warn`/`error` sale en `stdout` como JSON de una línea con `level`, `message`, `timestamp`, `environment`, `release` y `requestId` (heredado de `x-vercel-id` o `x-request-id`).
