# portfolio-2025

Portfolio técnico personal en producción ([javierzader.com](https://www.javierzader.com/)), con blog en Sanity, proyectos combinados desde Sanity, case studies locales y GitHub, y un chat Q&A que responde solo con material publicado. Construido con Next.js 16 (App Router), React 19 y TypeScript.

![Vista previa del sitio](public/images/portfolio-preview.png)

[![CI](https://github.com/JNZader/portfolio-2025/actions/workflows/ci.yml/badge.svg)](https://github.com/JNZader/portfolio-2025/actions/workflows/ci.yml)
[![Tests](https://github.com/JNZader/portfolio-2025/actions/workflows/test.yml/badge.svg)](https://github.com/JNZader/portfolio-2025/actions/workflows/test.yml)
[![E2E Tests](https://github.com/JNZader/portfolio-2025/actions/workflows/e2e.yml/badge.svg)](https://github.com/JNZader/portfolio-2025/actions/workflows/e2e.yml)
[![Lighthouse CI](https://github.com/JNZader/portfolio-2025/actions/workflows/lighthouse.yml/badge.svg)](https://github.com/JNZader/portfolio-2025/actions/workflows/lighthouse.yml)
[![Security](https://github.com/JNZader/portfolio-2025/actions/workflows/security.yml/badge.svg)](https://github.com/JNZader/portfolio-2025/actions/workflows/security.yml)
[![Release](https://github.com/JNZader/portfolio-2025/actions/workflows/release.yml/badge.svg)](https://github.com/JNZader/portfolio-2025/actions/workflows/release.yml)
[![ML Tests](https://github.com/JNZader/portfolio-2025/actions/workflows/ml-tests.yml/badge.svg)](https://github.com/JNZader/portfolio-2025/actions/workflows/ml-tests.yml)
[![Retrain Chat Model](https://github.com/JNZader/portfolio-2025/actions/workflows/retrain-chat-model.yml/badge.svg)](https://github.com/JNZader/portfolio-2025/actions/workflows/retrain-chat-model.yml)
![Version](https://img.shields.io/github/package-json/v/JNZader/portfolio-2025)

[Sitio en producción (ES)](https://www.javierzader.com/) · [Versión EN](https://www.javierzader.com/en) · [Changelog](CHANGELOG.md) · [Pipeline ML](ml/README.md) · [CI/CD](docs/CI_CD_DOCUMENTATION.md) · [Seguridad](SECURITY.md)

## Índice

- [Problema y contexto](#problema-y-contexto)
- [Características](#características)
- [Chat publicado, modo local y pipeline ML](#chat-publicado-modo-local-y-pipeline-ml)
- [Datos](#datos)
- [Cómo funciona](#cómo-funciona)
- [Stack atado a resultados](#stack-atado-a-resultados)
- [Resultados e impacto](#resultados-e-impacto)
- [Límites](#límites)
- [Setup y desarrollo](#setup-y-desarrollo)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Testing y CI/CD](#testing-y-cicd)
- [Deployment](#deployment)
- [Licencia](#licencia)

## Problema y contexto

**Problema:** Un sitio técnico estático suele quedarse corto cuando necesita combinar contenido editorial editable, repositorios sincronizados en vivo, generación de CV, suscripciones con cumplimiento GDPR, operación administrativa y consulta interactiva sobre documentación publicada sin inventar fuentes ni exponer datos personales.

**Contexto:** `portfolio-2025` es una aplicación web en producción desplegada en Vercel. Además de servir el sitio público en español e inglés, funciona como banco de pruebas completo de arquitectura full-stack, seguridad en el borde, inferencia de LLM en navegador y pipelines de CI/CD.

## Características

- **Chat Q&A sobre trabajo publicado (servidor + modo local opt-in):** Recuperación léxica determinista BM25 sobre case studies y CV en ambos idiomas, respuestas con citas verificables en servidor vía Gemini (`POST /api/qa`) y opción beta en navegador con `LFM3-1.7B-ONNX` sin enviar la consulta al servidor. Incluye un pipeline separado de fine-tune LoRA en `ml/` (en staging).
- **Blog y CMS headless (Sanity):** Sanity Studio embebido en `/studio`, 4 schemas (`category`, `post`, `project`, `resume`), soporte de Portable Text y Markdown (`react-markdown`, `remark-gfm`, `rehype-prism-plus`, `rehype-sanitize`, diagramas Mermaid), búsqueda full-text con debounce, filtro por categoría, paginación (vistas filtradas con `noindex, follow`), tabla de contenidos automática, posts relacionados, feed RSS (`/feed.xml`) y comentarios vía Giscus (`@giscus/react`). Si Sanity no está disponible, el listado degrada a un estado vacío sin romper el render.
- **Proyectos híbridos (Sanity + locales + GitHub API):** Combina proyectos editados en Sanity con 3 case studies locales versionados (`lib/data/case-studies/`) y repositorios públicos de GitHub marcados con los topics `portfolio` o `featured` vía Octokit (si ninguno coincide, usa los primeros 3 repositorios públicos), deduplicados por título y cacheados con ISR de 1 hora (`revalidate = 3600`). Incluye filtros por fuente y tecnología, y lee los READMEs de esos repositorios externos (`lib/github/client.ts`, `lib/github/readme-utils.ts`) para mostrar detalle y extraer la primera imagen no-badge como vista previa.
- **Newsletter con double opt-in:** Alta validada con Zod, persistencia en PostgreSQL vía Prisma (`Subscriber`), tokens `nanoid(32)` con vencimiento de 24 horas, endpoints de confirmación y baja (`/api/newsletter/confirm`, `/api/newsletter/unsubscribe`), rate limiting por IP en Upstash Redis (5 suscripciones/h, 20 confirmaciones/h y 10 bajas/h en producción), respuestas genéricas anti-enumeración y plantillas React Email enviadas con Resend.
- **Panel de administración (`/admin`):** Protegido en dos capas (`proxy.ts` exige cookie de sesión y NextAuth v5 beta valida GitHub OAuth contra la allowlist `ADMIN_EMAILS`, con sesión JWT de 24h). Ofrece dashboard de salud del sistema (`/api/admin/health` con auto-refresh cada 30s sobre DB, Resend y variables de entorno), integración opcional con UptimeRobot (`/api/admin/uptime` vía `UPTIME_ROBOT_API_KEY`) y envío de newsletters (`/admin/newsletter`) con prueba al admin y broadcast en lotes de 10 suscriptores activos.
- **Flujos GDPR (`/data-request`, `/privacy`):** Banner de consentimiento de cookies (`CookieConsent`), que guarda la preferencia en una cookie del navegador (`cookie-consent`); solicitud de exportación de datos personales (Art. 15, límite 3 req/h) y eliminación irreversible en transacción atómica de Prisma (límite 2 req/24h). Ambos flujos exigen confirmación por correo con tokens de un solo uso en Upstash Redis (expiración de 15 minutos) y devuelven respuestas idénticas exista o no el email (anti-enumeración). La tabla `ConsentLog` existe en el esquema de Prisma, pero el flujo actual no escribe en ella.
- **Contacto y CV en PDF:** Formulario en `/contacto` (Server Action `sendContactEmail`) con Zod, sanitización `sanitize-html`, rate limiting (3 req/10 min por IP en producción) ejecutado antes de la verificación DNS/MX y el filtro de dominios desechables, más envío dual con Resend. El CV en PDF en ES/EN se genera en `/api/resume` con `jsPDF` y se descarga desde `/cv` (10 req/h por IP, `Cache-Control` 1h).
- **Internacionalización (`next-intl`):** Español como idioma por defecto sin prefijo (`localePrefix: 'as-needed'`) e inglés bajo `/en`, con cambio explícito desde la interfaz (`localeDetection: false`) y 36 namespaces / 495 claves en `messages/es.json` y `messages/en.json`. La ruta `/sobre-mi` redirige de forma permanente a `/#sobre-mi` (o `/en#sobre-mi`).
- **Seguridad, SEO, accesibilidad y monitoreo:** `proxy.ts` aplica 4 buckets de rate limiting configurables por entorno (`page-read` 300/m, `page-mutation` 100/m, `api-read` 120/m, `api-mutation` 60/m), bloquea 14 user-agents de escáneres, valida `Origin` contra CSRF y refuerza headers; CSP estricta (`lib/security/csp.ts`), HSTS en producción, JSON-LD (`schema-dts`), Open Graph dinámico, `sitemap.ts`, `robots.ts`, accesibilidad WCAG 2.2 AA validada con `axe-core`, Sentry (client/server/edge), Vercel Analytics + Speed Insights y GA4 opcional.

## Chat publicado, modo local y pipeline ML

El widget de chat responde únicamente a partir de material publicado en el repositorio y cuenta con dos modos de ejecución más un pipeline de entrenamiento desacoplado:

### 1. Camino servidor (por defecto: `POST /api/qa`)

- Valida CSRF, esquema Zod (`qaChatSchema`) y aplica rate limiting dedicado en Upstash Redis (`10 req / 10 min` por IP en producción).
- Construye el snapshot del corpus en build/runtime sin llamadas HTTP (`buildPublishedSnapshot`: 3 case studies locales + CV ES/EN) y ejecuta recuperación léxica determinista BM25 (`k1 = 1.2`, `b = 0.75`, top-4, piso de `0.25` sobre los tokens de la pregunta actual, boost `1.25×` para el slug que el visitante está viendo, peso `0.7` para el turno previo y atajo para preguntas puras de formación académica).
- Saludos (`PUBLISHED_QA_GREETING`) y consultas sin evidencia (`NO_PUBLISHED_QUOTE`) devuelven sentinels enlatados sin invocar al LLM.
- Genera respuestas con Vercel AI SDK (`ai` + `@ai-sdk/google`) usando una cadena de fallback configurable vía `QA_MODELS` (por defecto `gemini-3.5-flash,gemini-2.5-flash`, timeout de 25 s por modelo, `maxDuration = 60`, `thinkingBudget: 0`).

### 2. Modo local en el navegador (beta, opt-in: `lib/qa/local/`)

- El interruptor **Modo local (beta)** arranca apagado. Al activarlo, `probeLocalBackend()` detecta las capacidades del navegador:
  - **WebGPU + `shader-f16`:** cuantización `q4f16` (`~1 GB`).
  - **WebGPU sin `shader-f16`:** cuantización `q4` (`~1.2 GB`).
  - **Fallback WASM monohilo (`q4`):** solo se intenta si `navigator.deviceMemory` no reporta menos de 8 GB; no se habilitan hilos WASM porque exigirían COOP/COEP globales, incompatibles con Giscus y Vercel Analytics.
- Si los pesos no están en Cache API (`transformers-cache`), pide confirmación explícita antes de descargar [`onnx-community/LFM3-1.7B-ONNX`](https://huggingface.co/onnx-community/LFM3-1.7B-ONNX) desde Hugging Face. Una vez descargados, quedan cacheados y las preguntas no se envían al servidor.
- Carga dinámicamente [Transformers.js](https://huggingface.co/docs/transformers.js) `4.3.2` dentro de un Web Worker clásico (`local-qa.worker.ts`) apuntando a los binarios de ONNX Runtime servidos desde el mismo origen (`/ort/`, copiados en `next.config.ts`). La CSP añade únicamente `wasm-unsafe-eval`, `worker-src 'self' blob:` y los hosts de Hugging Face / Xet (`huggingface.co`, `hf.co`, `*.huggingface.co`, `*.hf.co`).
- Reutiliza el mismo corpus, BM25 y `publishedSystemPrompt` que el servidor (`enable_thinking: false`, `temperature: 0.2`, `top_k: 50`, `repetition_penalty: 1.1`, `max_new_tokens: 320`), emite tokens en streaming, descarta enlaces o URLs que no figuren en los fragmentos recuperados (`filterUngroundedLinks`) y vuelve automáticamente al camino de Gemini si falla la carga o la generación.

### 3. Pipeline de fine-tune (`ml/`, en staging)

- Paquete Python `portfolio-ft` (Python `>= 3.12`, gestionado con [uv](https://docs.astral.sh/uv/), 16 módulos en `ml/portfolio_ft/`) para entrenar un LoRA (`r = 16`, `bf16`, contexto `2048`, 3 épocas, semilla `42`) sobre [`LiquidAI/LFM2.5-350M`](https://huggingface.co/LiquidAI/LFM2.5-350M).
- Reutiliza exactamente el corpus y los prompts de TypeScript a través de un puente Vitest (`npm run qa:bridge`), evitando duplicar lógica de retrieval en Python.
- Evalúa en modo greedy sobre 12 preguntas fijas (`ml/portfolio_ft/fixed_questions.json`) más preguntas generadas sobre chunks modificados y aplica un gate automático (puntaje útil ≥ 8/12, todos los rechazos obligatorios exactos, cero URLs inventadas en las preguntas automáticas sobre contenido nuevo y, en las 12 fijas, respuestas inventadas que no superen las del reporte anterior cuando ese reporte existe).
- Si pasa el gate, exporta ONNX `q4` + `q4f16` con [`Liquid4All/onnx-export`](https://github.com/Liquid4All/onnx-export) (commit pineado), publica la revisión en Hugging Face (`JNZader/portfolio-chat-lfm2.5-350m-ONNX`) y abre un PR actualizando `lib/qa/local/small-model.json`.
- **Estado actual:** en staging (`publishedAt: null` en `lib/qa/local/small-model.json`); el worker del sitio continúa usando `onnx-community/LFM3-1.7B-ONNX`. Ver guía operativa en [`ml/README.md`](ml/README.md).

## Datos

| Fuente / Almacén | Contenido | Uso y fallback |
| --- | --- | --- |
| **Sanity CMS** (`sanity/schemas/`) | 4 schemas: `category`, `post`, `project`, `resume` | Blog, proyectos curados y CV en español. Si falta configuración, `/blog` muestra estado vacío y `/proyectos` / `/cv` degradan a los datos locales. |
| **Case studies locales** (`lib/data/case-studies/`) | 3 proyectos versionados (`apigen`, `apigen-studio`, `biogas-platform`) | Se fusionan por campo con Sanity (prevalece el cuerpo técnico con diagramas) y alimentan el corpus del chat Q&A. |
| **CV estructurado** (`lib/data/`) | `resume.json` (ES) y `resume.en.json` (EN) | Fuente directa para PDF en inglés (`/api/resume?locale=en`), fallback en español y base del corpus Q&A. |
| **GitHub API** (`lib/github/`) | Repositorios públicos con topics `portfolio` o `featured` y sus READMEs | Se combinan con proyectos curados en `/proyectos` (ISR 1 h). Si falla la API, degrada a lista vacía. |
| **PostgreSQL vía Prisma** (`prisma/schema.prisma`) | 2 modelos: `Subscriber` y `ConsentLog` | Estado de suscripciones de newsletter; `ConsentLog` está definido en el esquema, pero hoy ningún flujo lo escribe (el banner guarda la preferencia en una cookie del navegador). |
| **Upstash Redis** (`lib/rate-limit/`, `lib/api/gdpr-utils.ts`) | Ventanas deslizantes y tokens temporales | Rate limiting global y por endpoint, más tokens de un solo uso (15 min) para confirmar exportaciones y eliminaciones GDPR. |
| **Corpus Q&A** (`lib/qa/snapshot.ts`) | Chunks bilingües de case studies y CV | Generado en memoria sin llamadas de red; compartido entre `/api/qa`, el worker local y el puente de entrenamiento `ml/`. |

## Cómo funciona

1. **Entrada y seguridad en el borde (`proxy.ts`):** Cada request pasa por bloqueo de user-agents de escáneres, control de cookie en rutas `/admin`, rate limiting en 4 buckets sobre Upstash Redis, verificación de `Origin` en mutaciones y enrutamiento de idioma con `next-intl` (`es` sin prefijo, `en` bajo `/en`).
2. **Composición híbrida e ISR (`app/[locale]/`):** Las páginas cargan datos en Server Components en paralelo (Sanity, case studies locales, GitHub API con `revalidate = 3600` y PostgreSQL), manteniendo renderizado estable con fallbacks locales cuando un servicio externo no está configurado.
3. **Flujos transaccionales y GDPR (`app/actions/`, `app/api/`):** Contacto, newsletter, panel admin y solicitudes GDPR validan entradas con Zod, sanitizan texto, aplican rate limiters específicos, operan sobre PostgreSQL/Redis y despachan correos con Resend sin filtrar la existencia de direcciones de email.
4. **Chat Q&A dual (`/api/qa` y `lib/qa/local/`):** Tanto el camino servidor como el modo local ejecutan el mismo filtrado BM25 y el mismo prompt restringido a fuentes publicadas. En servidor responde la cadena de modelos Gemini; en modo local, el Web Worker infiere en el navegador con `LFM3-1.7B-ONNX` y filtra enlaces fuera del contexto recuperado.
5. **Calidad y entrega continua (`.github/workflows/`):** 8 workflows automatizan lint/tipos/build, cobertura unitaria, E2E multi-navegador, Lighthouse CI, análisis de seguridad, tests Python de `ml/`, reentrenamiento GPU en `main` y releases semánticos con `CHANGELOG.md`.

```mermaid
flowchart TB
  visitante["Visitante o cliente"]
  proxy["proxy.ts: seguridad en el borde<br/>bloqueo de escáneres · cookie de /admin · rate limiting (4 buckets)<br/>verificación de Origin · idioma con next-intl"]
  paginas["Páginas (Server Components, ISR)<br/>Sanity · case studies locales · GitHub API · PostgreSQL"]
  flujos["Server Actions y API routes<br/>contacto · newsletter · admin · GDPR"]
  chat{"Chat Q&A"}
  servidor["Camino servidor: POST /api/qa<br/>BM25 + prompt restringido<br/>cadena de modelos Gemini"]
  local["Modo local (beta): Web Worker<br/>mismo BM25 y prompt<br/>LFM3-1.7B-ONNX en el navegador"]
  servicios["Servicios<br/>PostgreSQL · Upstash Redis · Resend · Sanity"]

  visitante --> proxy
  proxy --> paginas
  proxy --> flujos
  proxy --> chat
  chat --> servidor
  chat -. "opt-in" .-> local
  local -. "si falla la carga o la generación" .-> servidor
  flujos --> servicios
```

## Stack atado a resultados

| Área | Tecnología | Decisión y resultado verificado |
| --- | --- | --- |
| **Framework y compilación** | Next.js `^16.4.6` (App Router), React `^19.3.1`, React Compiler, TypeScript `^6.0.3` | Renderizado híbrido RSC + ISR 1 h, tipado estricto y memoización automática vía `reactCompiler: true`. |
| **Estilos y animaciones** | Tailwind CSS `^4.3.2` (CSS-first en `app/globals.css`), shadcn/ui, CSS scroll-driven animations | Tokens de color OKLCH y reveals/progreso de lectura sin JavaScript de cliente en el scroll. |
| **Internacionalización** | `next-intl ^4.16.2` | Rutas ES sin prefijo y EN bajo `/en` con 36 namespaces y 495 claves sincronizadas por idioma. |
| **CMS y repositorios** | Sanity `^6.25.0`, `next-sanity`, Octokit `^5.0.5`, Giscus | Edición visual en `/studio`, Markdown + Portable Text + Mermaid y sincronización automática de repos públicos. |
| **Persistencia y correo** | PostgreSQL, Prisma `^7.10.1`, Upstash Redis, Resend, React Email, `jsPDF` | Double opt-in, consentimiento guardado en cookie, tokens GDPR de 15 min, rate limiting distribuido y descarga de CV en PDF. |
| **Chat Q&A y ML local** | Vercel AI SDK (`ai ^7.0.133`, `@ai-sdk/google`), `@huggingface/transformers ^4.3.2`, Python `>=3.12` + `uv` | Respuestas acotadas por BM25 con fallback entre modelos Gemini, inferencia opcional 100% en navegador sin COOP/COEP y pipeline reproducible de LoRA + ONNX. |
| **Auth y seguridad** | NextAuth `5.0.0-beta.31` (GitHub OAuth), Zod `^4.6.7`, `sanitize-html`, CSP dedicada | Panel `/admin` restringido por allowlist `ADMIN_EMAILS`, protección CSRF, validación DNS/MX en contacto y headers estrictos. |
| **Observabilidad y calidad** | Sentry `^11.17.0`, Vercel Analytics + Speed Insights, GA4, Biome `^2.6.9`, Vitest `^5.0.3`, Playwright `^1.65.1`, `axe-core`, `@lhci/cli` | Trazabilidad de errores client/server/edge, formato/lint unificado y pruebas automatizadas de lógica, accesibilidad, rendimiento y seguridad. |

## Resultados e impacto

| Dimensión | Dato |
| --- | --- |
| **Sitio en producción** | HTTP `200` en `/` (`https://www.javierzader.com/`) y `/en` |
| **Versión y cadencia de releases** | `v2.38.1`, **230 tags** publicados |
| **Superficie de aplicación** | **18** páginas (`page.tsx`), **12** API routes (`app/api/**/route.ts`) + `/feed.xml`, **3** archivos de Server Actions, **90** archivos en `components/`, **101** módulos en `lib/` (**25** en `lib/qa/`, **17** en `lib/qa/local/`), **16** módulos Python en `ml/portfolio_ft/` |
| **Cobertura i18n** | **2** idiomas (`es`, `en`), **36** namespaces y **495** claves hoja idénticas en ambos diccionarios |
| **Tests unitarios e integración (Vitest)** | **89** archivos (**45** unit + **44** integration), **666** casos `it()`/`test()` + **10** bloques `.each()`. Pisos enforced en CI: `35%` líneas, `35%` statements, `30%` funciones, `25%` branches |
| **Tests E2E (Playwright + axe-core)** | **13** specs `.spec.ts`, **80** casos `test()` (+ **14** `test.skip()` condicionales) configurados en **5** perfiles de navegador (Chromium, Firefox, WebKit, Mobile Chrome / Pixel 5, Mobile Safari / iPhone 13) |
| **Tests ML (pytest en CPU)** | **4** archivos, **18** funciones `test_*` |
| **CI/CD y budgets de Lighthouse** | **8** workflows en `.github/workflows/`. Assertions bloqueantes en `lighthouserc.js` sobre **5** URLs × **3** corridas: Performance ≥ `0.90`, Accessibility ≥ `0.95`, Best Practices ≥ `0.90`, SEO ≥ `0.90`, CLS ≤ `0.1` |

## Límites

- **Requisitos del modo local del chat (beta, opt-in):** Descargar `onnx-community/LFM3-1.7B-ONNX` consume `~1 GB` (`q4f16`, WebGPU + `shader-f16`) o `~1.2 GB` (`q4`) más RAM libre para pesos y activaciones. Sin WebGPU, WASM corre en un solo hilo (sin COOP/COEP) y se deshabilita si `deviceMemory < 8 GB`.
- **Pipeline `ml/` aún no activo en producción:** `lib/qa/local/small-model.json` mantiene `"publishedAt": null`, el repositorio destino `JNZader/portfolio-chat-lfm2.5-350m-ONNX` no es público y `activeLocalModelId()` sigue sirviendo `LFM3-1.7B-ONNX`. El workflow `retrain-chat-model.yml` requiere un runner `self-hosted, linux, gpu` con PyTorch `cu128` (`sm_120`) y ~30 GB libres en disco.
- **Dependencia beta y memoria de build:** La autenticación del panel `/admin` usa `next-auth@5.0.0-beta.31`. El build de producción ejecuta `next build --webpack` con `NODE_OPTIONS=--max-old-space-size=4096` para compilar el chunk separado del worker local.
- **Dependencias externas para funcionalidad completa:** Aunque proyectos y CV degradan a datos locales y el blog a estado vacío, el funcionamiento completo de newsletter, GDPR, contacto, rate limiting persistente, `/admin` y chat servidor requiere PostgreSQL, Upstash Redis, Resend, Sanity, GitHub OAuth y `GOOGLE_GENERATIVE_AI_API_KEY`.
- **Alcance de E2E en CI:** Los tests de regresión visual (`visual.spec.ts`) se omiten en CI por diferencias de snapshots entre sistemas operativos, y las pruebas dependientes de Sanity se omiten de forma neutral en PRs sin secretos (forks o Dependabot).

## Setup y desarrollo

### 1. Requisitos previos

- **Node.js** `>= 22.21.0` y **npm** `>= 10.0.0` (CI utiliza npm 11 para lockfile v3)
- **PostgreSQL** (Neon, Supabase, Railway o local)
- **Upstash Redis** (requerido en producción para rate limiting y tokens de confirmación GDPR)
- **Sanity** ([sanity.io](https://www.sanity.io/)) para CMS de blog/proyectos
- **Resend** ([resend.com](https://resend.com/)) para emails de contacto, newsletter y GDPR
- **Opcionales según funcionalidad:** `GOOGLE_GENERATIVE_AI_API_KEY` (chat servidor `/api/qa`), `GITHUB_TOKEN` (rate limits de GitHub API), GitHub OAuth App (`/admin`), Giscus ([giscus.app](https://giscus.app/)), Sentry, GA4, `UPTIME_ROBOT_API_KEY` (`/api/admin/uptime`) y **Python `>= 3.12` + `uv`** (solo para `ml/`).

### 2. Instalación

```bash
git clone https://github.com/JNZader/portfolio-2025.git
cd portfolio-2025
npm ci
cp .env.example .env.local
```

### 3. Variables de entorno

Completá `.env.local` a partir de `.env.example`. Ojo: `.env.example` no incluye `GOOGLE_GENERATIVE_AI_API_KEY`, `UPTIME_ROBOT_API_KEY`, `NEXT_PUBLIC_GA_MEASUREMENT_ID` ni las variables `RATE_LIMIT_*` (los buckets usan sus valores por defecto si faltan), así que esas se agregan a mano. Además, `.env.example` trae un `DATABASE_URL` de SQLite para desarrollo, pero Prisma usa PostgreSQL (`provider = "postgresql"`), así que usá una URL de PostgreSQL como la comentada en ese archivo o la del bloque siguiente:

```bash
# Site y feature flags
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SITE_NAME="Portfolio"
NEXT_PUBLIC_ENABLE_ANALYTICS=false

# Sanity CMS
NEXT_PUBLIC_SANITY_PROJECT_ID="tu-project-id"
NEXT_PUBLIC_SANITY_DATASET="production"
NEXT_PUBLIC_SANITY_API_VERSION="2024-01-01"
SANITY_API_READ_TOKEN=""    # Opcional
SANITY_API_WRITE_TOKEN=""   # Solo para scripts de seed/limpieza

# Base de datos (PostgreSQL)
DATABASE_URL="postgresql://user:password@host:5432/database"

# Email (Resend)
RESEND_API_KEY="re_tu_api_key"
RESEND_FROM_EMAIL="onboarding@resend.dev"
RESEND_TO_EMAIL="tu-email@ejemplo.com"

# Rate limiting y tokens GDPR (Upstash Redis)
UPSTASH_REDIS_REST_URL="https://tu-instancia.upstash.io"
UPSTASH_REDIS_REST_TOKEN="tu-token"

# Chat Q&A servidor (opcional si solo probás vistas sin Q&A servidor)
GOOGLE_GENERATIVE_AI_API_KEY="tu-api-key-de-google-ai"
QA_MODELS="gemini-3.5-flash,gemini-2.5-flash"

# GitHub API (opcional — mejora rate limits)
NEXT_PUBLIC_GITHUB_USERNAME="tu-username"
GITHUB_TOKEN=""

# Panel Admin — NextAuth + GitHub OAuth (opcional)
AUTH_SECRET="genera-con-openssl-rand-base64-32"
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
ADMIN_EMAILS="admin@ejemplo.com"
UPTIME_ROBOT_API_KEY=""     # Opcional — widget UptimeStatus en /admin

# Comentarios Giscus (https://giscus.app/)
NEXT_PUBLIC_GISCUS_REPO="usuario/repo"
NEXT_PUBLIC_GISCUS_REPO_ID="R_kgDO..."
NEXT_PUBLIC_GISCUS_CATEGORY="Announcements"
NEXT_PUBLIC_GISCUS_CATEGORY_ID="DIC_kwDO..."

# Observabilidad (opcional)
NEXT_PUBLIC_SENTRY_DSN=""
SENTRY_ORG=""
SENTRY_PROJECT=""
NEXT_PUBLIC_GA_MEASUREMENT_ID=""
```

### 4. Base de datos, Sanity y Giscus

```bash
# Generar Prisma Client y aplicar migraciones
npx prisma generate
npx prisma migrate dev

# (Opcional) Poblar Sanity con datos de ejemplo (ver scripts/README.md)
node scripts/seed-sanity.mjs

# Iniciar servidor de desarrollo (app en localhost:3000 y Sanity Studio en /studio)
npm run dev
```

Para habilitar comentarios en el blog, activá **GitHub Discussions** en el repositorio, instalá la app de [Giscus](https://github.com/apps/giscus), copiá los IDs generados desde [giscus.app](https://giscus.app/) y cargalos en `.env.local`.

### 5. Comandos principales

```bash
# Desarrollo y build
npm run dev                 # Next.js dev server
npm run build               # prisma generate + next build --webpack (4 GB heap)
npm start                   # Servidor de producción

# Calidad (Biome + TypeScript)
npm run verify              # type-check + biome check
npm run type-check          # tsc --noEmit
npm run check               # biome check .
npm run check:write         # Auto-fix de lint y formato

# Testing
npm run test                # Vitest (watch)
npm run test:run            # Vitest (single run)
npm run test:coverage       # Vitest + reporte de cobertura v8
npm run qa:bridge           # Puente TS→Python usado por ml/
npm run e2e                 # Playwright en los 5 navegadores
npm run e2e:chromium        # Playwright solo Chromium
npm run e2e:report          # Reporte HTML de Playwright

# Performance y CI local
npm run analyze             # @next/bundle-analyzer
npm run lighthouse          # Lighthouse CI (requiere npm run build previo)
./ci-local/ci-local.sh      # Simulación local de CI en Docker (ver ci-local/README.md)

# Tests de ML (CPU, sin GPU)
uv sync --directory ml --extra test
uv run --directory ml pytest

# Versionado
npm run release             # commit-and-tag-version (patch por defecto)
npm run release:minor       # commit-and-tag-version --release-as minor
npm run release:major       # commit-and-tag-version --release-as major
```

## Estructura del proyecto

```text
portfolio-2025/
├── app/
│   ├── [locale]/
│   │   ├── (pages)/
│   │   │   ├── admin/                # Dashboard, login, unauthorized, newsletter/
│   │   │   ├── blog/                 # Listado + búsqueda + [slug]/ (+ OG dinámico)
│   │   │   ├── contacto/             # Formulario de contacto
│   │   │   ├── cv/                   # Vista y descarga de CV
│   │   │   ├── data-request/         # Exportación y eliminación GDPR
│   │   │   ├── design-system/        # Catálogo de componentes
│   │   │   ├── newsletter/           # Alta a newsletter
│   │   │   ├── privacy/              # Política de privacidad (ES/EN)
│   │   │   ├── proyectos/            # Catálogo híbrido + [id]/ (+ OG dinámico)
│   │   │   ├── secret-achievements/  # Logros / easter eggs
│   │   │   └── sobre-mi/             # Redirect permanente a /#sobre-mi
│   │   ├── error.tsx · layout.tsx · not-found.tsx · page.tsx
│   ├── actions/                      # contact.ts, newsletter.ts, admin-newsletter.ts
│   ├── api/                          # qa/, resume/, health/, admin/{health,uptime}/,
│   │                                 # auth/[...nextauth]/, newsletter/, data-{export,deletion}/
│   ├── studio/[[...tool]]/           # Sanity Studio embebido
│   └── feed.xml/ · opengraph-image.tsx · robots.ts · sitemap.ts
├── components/                       # 90 archivos (a11y, admin, analytics, animations, blog,
│                                     # error, features, forms, gdpr, layout, markdown,
│                                     # newsletter, projects/PublishedQaForm, sections, seo, ui)
├── lib/
│   ├── qa/                           # Corpus, BM25, prompt y local/ (17 módulos WebGPU/WASM)
│   ├── github/                       # client.ts, queries.ts, readme-utils.ts
│   ├── data/                         # case-studies/ (3), resume.json, resume.en.json
│   ├── security/                     # csp.ts, security-config.ts
│   ├── rate-limit/                   # policy.ts (4 buckets), redis.ts
│   └── auth/ · db/ · email/ · monitoring/ · pdf/ · seo/ · services/ · utils/ · validations/
├── ml/                               # Paquete Python portfolio-ft (LoRA, eval, gate, ONNX, pytest)
├── sanity/                           # Config de Studio, cliente GROQ y 4 schemas
├── prisma/                           # schema.prisma (Subscriber, ConsentLog — PostgreSQL)
├── i18n/ y messages/                 # routing.ts + es.json / en.json (36 namespaces, 495 claves)
├── __tests__/                        # 89 archivos Vitest (45 unit + 44 integration)
├── e2e/                              # 13 specs Playwright + fixtures + reporter de entorno
├── ci-local/                         # Pipeline CI reproducible en Docker
├── scripts/                          # seed/audit/clean de Sanity y helpers
├── docs/                             # 12 documentos de CI/CD, contenido, caché y arquitectura
├── .github/workflows/                # 8 workflows (ci, test, e2e, lighthouse, security,
│                                     # release, ml-tests, retrain-chat-model)
└── proxy.ts · next.config.ts · lighthouserc.js · vitest.config.ts · playwright.config.ts
```

## Testing y CI/CD

| Capa | Herramientas | Alcance |
| --- | --- | --- |
| **Unit + Integration** | Vitest + `happy-dom` + Testing Library + MSW | 89 archivos (`__tests__/unit/` y `__tests__/integration/`), 666 casos `it()`/`test()` + 10 `.each()`. Cobertura v8 con pisos bloqueantes (35% líneas/statements, 30% funciones, 25% branches). |
| **E2E + A11y + Visual** | Playwright + `@axe-core/playwright` | 13 specs en `e2e/tests/` (80 casos `test()` + 14 `test.skip()` condicionales) sobre 5 navegadores: Chromium, Firefox, WebKit, Mobile Chrome y Mobile Safari. |
| **ML (CPU)** | `uv` + `pytest` | 4 archivos en `ml/tests/` (18 funciones `test_*`) para armado de dataset, scoring, gate y conversión `q4f16`. |
| **Calidad local** | Biome, Husky, `lint-staged`, Commitlint, `ci-local/` | Pre-commit con `lint-staged`, Conventional Commits en `commit-msg`, tests + `verify` en `pre-push` y réplica Docker en [`ci-local/README.md`](ci-local/README.md). |

**Workflows de GitHub Actions (8):** `ci.yml` (Biome, TypeScript y build), `test.yml` (Vitest + Codecov), `e2e.yml` (Playwright multi-navegador + verificación de entorno), `lighthouse.yml` (presupuestos de `lighthouserc.js`), `security.yml` (Dependency Review, CodeQL JS y `npm audit --audit-level=critical` en PR y semanal), `release.yml` (quality gate + `commit-and-tag-version` + GitHub Release en `main`), `ml-tests.yml` (`pytest` en CPU para cambios en `ml/**`) y `retrain-chat-model.yml` (fine-tune LoRA en runner GPU self-hosted).

Documentación relacionada: [CI/CD Documentation](docs/CI_CD_DOCUMENTATION.md) · [CI/CD Quick Reference](docs/CI_CD_QUICK_REFERENCE.md) · [Lighthouse CI](docs/LIGHTHOUSE_CI.md) · [Scripts de Sanity](scripts/README.md) · [Guía de contribución](CONTRIBUTING.md)

## Deployment

El proyecto está configurado para desplegarse en [Vercel](https://vercel.com/) (`vercel.json` + `next.config.ts`):

1. Conectá el repositorio en Vercel y definí `NEXT_PUBLIC_SITE_URL` con el dominio final.
2. Cargá las variables de entorno obligatorias (Sanity, PostgreSQL `DATABASE_URL`, Upstash Redis, Resend) y las opcionales que utilices (`GOOGLE_GENERATIVE_AI_API_KEY`, `GITHUB_TOKEN`, NextAuth/GitHub OAuth + `ADMIN_EMAILS`, Giscus, Sentry, `UPTIME_ROBOT_API_KEY`, GA4).
3. Aplicá las migraciones de Prisma sobre la base de producción y verificá `/api/health`, `/studio`, `/contacto`, `/newsletter`, `/data-request` y el chat Q&A tras el deploy.

## Licencia

- El código fuente de este repositorio está bajo licencia **MIT** ([LICENSE](LICENSE)).
- Los pesos del modelo usado en el modo local del chat (`onnx-community/LFM3-1.7B-ONNX`) están publicados por Liquid AI bajo **LFM Open License 1.0**; este repositorio no redistribuye los pesos y el navegador los descarga directamente desde Hugging Face.
