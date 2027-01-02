# Bienvenido a mi Portfolio: Un Tour por Todas sus Features

> Este es el artículo que se publicará en el blog. Tono conversacional y ameno.

---

**Meta para Sanity:**
- **Title:** Bienvenido a mi Portfolio: Un Tour por Todas sus Features
- **Excerpt:** Un recorrido por todas las funcionalidades de este portfolio: desde el blog con comentarios hasta los easter eggs escondidos. Te cuento qué puedes hacer aquí y cómo funciona todo.
- **Categories:** Portfolio, Full Stack
- **Reading Time:** 10 minutos

---

## El Contenido del Artículo

Hola, bienvenido a mi rincón en internet.

Este portfolio no es solo una página con mi CV y algunos links. A lo largo del tiempo le fui agregando features que me parecían útiles (o simplemente divertidas). En este post te cuento todo lo que puedes encontrar aquí y cómo sacarle el máximo provecho.

Vamos por partes.

---

## El Blog: Más que Solo Texto

### Escribo sobre lo que aprendo

El blog es donde documento mis experiencias, errores y aprendizajes. No vas a encontrar tutoriales genéricos copiados de la documentación oficial. Acá escribo sobre problemas reales que enfrenté y cómo los resolví.

Cada post tiene:
- **Tiempo de lectura estimado** - Para que sepas si tienes 5 minutos o necesitas un café
- **Categorías** - Para filtrar por tema (React, Next.js, DevOps, etc.)
- **Tabla de contenidos** - En posts largos, para saltar a la sección que te interesa
- **Fecha de publicación** - Porque el contexto importa en tecnología

### Búsqueda y Filtros

En la página del blog puedes:
- **Buscar por texto** - Encuentra posts por título o contenido
- **Filtrar por categoría** - Click en cualquier categoría para ver solo esos posts
- **Paginación** - Los posts se cargan de a 6 para no saturarte

### Comentarios con GitHub

Al final de cada post hay una sección de comentarios. Funciona con **Giscus**, que usa GitHub Discussions por detrás.

¿Qué significa esto?
- **Inicias sesión con tu cuenta de GitHub** - No necesitas crear otra cuenta
- **Puedes usar Markdown** - Formatear código, agregar links, etc.
- **Las discusiones quedan en GitHub** - Transparentes y accesibles

Si tienes una pregunta o quieres agregar algo al post, los comentarios están ahí para eso.

### Compartir es Fácil

Cada post tiene botones para compartir o copiar la URL:
- X (Twitter)
- LinkedIn
- Facebook
- Copiar enlace

Un click y listo.

---

## Proyectos: Lo que Construí

### Tres Fuentes de Proyectos

Los proyectos que ves en `/proyectos` vienen de tres lugares:

**1. Sanity CMS** - Proyectos editados desde el CMS.

**2. Case studies locales** - Documentación técnica detallada con diagramas de arquitectura en Mermaid, tradeoffs y decisiones clave versionada en el repositorio.

**3. GitHub** - El portfolio se conecta a la API de GitHub y trae repositorios públicos automáticamente (si tienen el topic `portfolio` o `featured`, o los primeros 3 repos públicos si ninguno coincide). Cuando coincide en título con un case study o entrada de Sanity, se combinan los campos.

### Qué Ves en Cada Proyecto

- **Descripción** - De qué se trata
- **Tecnologías usadas** - El stack completo
- **Link al repositorio** - Para ver el código
- **Demo en vivo** - Si está deployado, puedes probarlo
- **Estrellas de GitHub** - Para los proyectos que vienen de GitHub

---

## Newsletter: Mantente al Día

### Suscripción con Doble Opt-in

Si te interesa recibir updates cuando publico algo nuevo, puedes suscribirte a la newsletter en `/newsletter`.

El proceso es simple:
1. Dejas tu email
2. Te llega un email de confirmación
3. Haces click en el link para confirmar
4. Listo, estás dentro

¿Por qué doble opt-in? Porque me importa que realmente quieras estar en la lista, no que alguien haya puesto tu email por error (o por maldad).

### Emails que Envío

No te voy a llenar la casilla de spam. Los envíos son manuales y ocasionales:
- **Bienvenida** - Cuando confirmas tu suscripción
- **Nuevos posts** - Cuando publico algo que creo que te puede interesar
- **Updates importantes** - Muy ocasionalmente

### Darte de Baja es Fácil

Cada email tiene un link de "cancelar suscripción" que abre una página de confirmación segura (en 2 pasos para evitar que los escáneres de correo disparen la baja solos). Un click ahí y no recibes más emails.

---

## Privacidad: Tus Datos, Tu Control

### GDPR Compliant

Este portfolio cumple con GDPR (el reglamento europeo de protección de datos). En la práctica, esto significa:

**Puedes pedir tus datos** - En `/data-request` hay un formulario donde puedes solicitar una copia de todos los datos que tengo sobre ti. Te llega un email con todo.

**Puedes pedir que los borre** - Si quieres que elimine tus datos, también puedes solicitarlo. Borrado permanente, sin backups escondidos.

### Cookies Transparentes

La primera vez que visitas el sitio, aparece un banner de cookies. No es de esos molestos que ocupan media pantalla. Te da tres opciones:

- **Aceptar todas** - Esenciales + Analytics opcional (GA4 si está habilitado)
- **Solo necesarias** - Las mínimas para que funcione el sitio
- **Personalizar** - Eliges si habilitas Analytics opcional

Y si cambias de opinión después, puedes modificar tus preferencias en cualquier momento desde el botón **Preferencias de cookies** en el footer.

### Qué Cookies Uso

- **Esenciales** - Para que el sitio funcione y recordar tu preferencia (`cookie-consent`)
- **Analytics** - Google Analytics 4 opcional (solo tras tu consentimiento explícito); además Vercel Web Analytics y Speed Insights miden tráfico y rendimiento sin cookies publicitarias
- **Marketing** - No se usan cookies de marketing

---

## Contacto: Hablemos

### Formulario de Contacto

En `/contacto` hay un formulario con los campos necesarios para responder bien tu consulta:
- Nombre
- Email
- Motivo de contacto (oportunidad laboral full-time, proyecto freelance, consultoría/asesoría, otro)
- Empresa u organización (opcional)
- ¿Para cuándo lo necesitas? (opcional)
- Mensaje

Cuando lo envías, me llega por correo electrónico vía Resend (no se almacena en base de datos).

### Protección Anti-Spam

El formulario tiene rate limiting en producción (3 solicitudes cada 10 minutos por IP), verificación DNS/MX de dominio y bloqueo de correos desechables. Esto protege contra bots y spam sin necesidad de CAPTCHAs molestos. Los datos se validan con Zod al enviar el formulario.

### Protección contra Web Scraping

Mi email no está visible en texto plano en el código fuente. Está ofuscado para que los bots que rastrean sitios buscando emails no puedan recolectarlo fácilmente. Si ves mi email en la página, es porque se renderiza de forma segura en el navegador, pero los scrapers automáticos solo ven caracteres sin sentido.

---

## Modo Oscuro: Cuida tus Ojos

### Automático por Defecto

El portfolio detecta la preferencia de tu sistema operativo. Si tienes el modo oscuro activado en Windows/Mac/Linux, el sitio se ve en modo oscuro automáticamente.

### Toggle Manual

Si prefieres elegir manualmente, hay un botoncito en el header (el icono de sol/luna). Click y cambia. Tu preferencia se guarda para la próxima visita.

---

## Accesibilidad: Para Todos

### Navegación por Teclado

Todo el sitio es navegable con teclado. Tab para moverte entre elementos, Enter para activar, Escape para cerrar modales.

### Skip Links

Si presionas Tab al cargar cualquier página, aparece un link de "Saltar al contenido". Útil si usas lector de pantalla o simplemente no quieres tabear por todo el menú.

### Lectores de Pantalla

El sitio usa HTML semántico y ARIA labels donde corresponde. Los lectores de pantalla pueden navegar el contenido correctamente.

### Contraste de Colores

Todos los textos tienen suficiente contraste con el fondo. Tanto en modo claro como oscuro.

---

## Descargar mi CV

### PDF Generado al Momento

En el Hero, en "Sobre mí" y en `/cv` hay un botón para ver o descargar mi CV. El PDF se genera dinámicamente en `/api/resume` con la información más actualizada.

No es un archivo estático que tengo que acordarme de actualizar. Siempre está al día.

### Cómo Funciona

- **Generación dinámica en servidor** - Los datos estructurados se compilan al vuelo en PDF en español o inglés con `jsPDF`
- **Email protegido en HTML** - Los componentes de la UI ofuscan mi dirección en el SSR (`ObfuscatedEmail`) para dificultar el scraping automático
- **Rate limiting** - Límite de 10 descargas por hora por IP para evitar abuso automatizado

Así que puedes ver el CV en `/cv` o bajar el PDF directo, pero el endpoint está acotado contra scraping masivo.

---

## Easter Eggs: Sorpresas Escondidas

Ok, no voy a spoilear todo, pero hay algunas sorpresas escondidas en el portfolio. Pistas:

- **Escribe `matrix`** mientras navegas por el sitio
- **El código Konami** desbloquea un logro en `/secret-achievements`

Si encontrás alguno, no lo cuentes. Dejá que otros los descubran.

---

## Performance: Rápido de Verdad

### Carga Instantánea

El portfolio está optimizado para cargar rápido:
- Las imágenes se cargan de forma lazy (solo cuando las necesitas)
- El código JavaScript se divide en chunks pequeños
- El contenido estático se cachea agresivamente

### Sin Spinners Infinitos

Nada de pantallas de carga eternas. El contenido principal aparece de inmediato, y los elementos secundarios se van cargando progresivamente.

---

## Responsive: Se Ve Bien en Todo

### Mobile First

El diseño está pensado primero para móviles y después se adapta a pantallas más grandes. No es un sitio de escritorio "achicado" para celular.

### Menú Mobile

En pantallas chicas, el menú se convierte en un hamburger menu con animación suave. Accesible y fácil de usar.

---

## Seguridad: Tranquilo, Estás Seguro

### Formularios Protegidos

Todos los formularios (contacto, newsletter, data requests) tienen:
- **Rate limiting** - No puedes abusar enviando requests
- **Validación** - Los datos se verifican antes de procesarse
- **Sanitización** - Se limpian para evitar inyecciones

### HTTPS Everywhere

Todo el tráfico va por HTTPS. Tus datos viajan encriptados.

### Headers de Seguridad

El sitio tiene configurados headers de seguridad modernos que previenen ataques comunes como XSS, clickjacking, etc.

---

## El Stack Completo

Estas son todas las tecnologías que hacen funcionar este portfolio:

### Core

- **Next.js 16** - El framework principal, con App Router y React Server Components
- **React 19** - Con el nuevo compilador que reduce re-renders innecesarios
- **TypeScript 6** - Tipado estricto para evitar bugs en runtime
- **Tailwind CSS 4** - Estilos con la nueva sintaxis basada en CSS

### CMS y Base de Datos

- **Sanity CMS** - Donde vive el contenido del blog y proyectos
- **PostgreSQL** - Base de datos para suscriptores e historial de consentimientos de newsletter
- **Prisma** - ORM para interactuar con la base de datos de forma segura
- **Upstash Redis** - Rate limiting distribuido y tokens temporales GDPR

### Autenticación y APIs

- **NextAuth v5** - Autenticación (para el admin y futuras features)
- **Octokit** - Cliente de GitHub para traer repos automáticamente
- **Resend** - Envío de emails transaccionales (confirmaciones, newsletter)
- **Zod** - Validación de datos en formularios y APIs

### UI y Animaciones

- **Animaciones CSS nativas** - CSS transitions y scroll-driven animations sin librería extra de cliente
- **Lucide React** - Iconos consistentes
- **Radix UI** - Primitivas accesibles
- **React Hot Toast** - Notificaciones elegantes
- **Syntax highlighting (Prism vía `react-syntax-highlighter`)** - Resaltado en bloques de código y diagramas Mermaid

### Comentarios y Analytics

- **Giscus** - Sistema de comentarios basado en GitHub Discussions
- **Vercel Analytics** - Métricas de uso
- **Google Analytics 4** - Analytics más detallado
- **Sentry** - Monitoreo de errores en producción

### Testing

- **Vitest** - Tests unitarios e integración
- **Playwright** - Tests end-to-end en múltiples navegadores
- **Testing Library** - Tests de componentes
- **axe-core** - Tests automáticos de accesibilidad

### Calidad de Código

- **Biome** - Linting y formateo ultrarrápido (reemplaza ESLint + Prettier)
- **Husky** - Git hooks para validar commits
- **Commitlint** - Commits con formato convencional
- **GitHub Actions** - CI/CD automatizado

### Hosting e Infraestructura

- **Vercel** - Hosting con edge functions y preview deployments
- **Cloudflare** - CDN y protección DDoS (a través de Vercel)

### Otras Utilidades

- **Sharp** - Optimización de imágenes
- **jsPDF** - Generación del CV en PDF
- **nanoid** - Generación de IDs únicos para tokens

---

En algún momento escribiré un post más detallado sobre la arquitectura y las decisiones técnicas detrás de cada elección. Por ahora, esto te da una idea de todo lo que hay bajo el capó.

---

## Feedback Bienvenido

Si encontrás un bug, tenés una sugerencia, o simplemente querés decir hola:
- **Comentarios** en cualquier post
- **Formulario de contacto** en `/contacto`
- **GitHub Issues** si es algo técnico

Este portfolio es un proyecto vivo. Lo sigo mejorando y agregando cosas. Tu feedback ayuda a decidir qué priorizar.

---

Espero que encuentres algo útil por aquí.

Nos vemos en el próximo post.
