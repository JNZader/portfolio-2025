import { Link } from '@/i18n/navigation';
import { email } from './email';

export function PrivacyEs() {
  return (
    <>
      <p className="lead">
        Última actualización: <time dateTime="2027-01-02">Enero de 2027</time>
      </p>
      <hr />

      <h2>1. Introducción</h2>
      <p>
        Esta política de privacidad explica cómo Javier Norberto Zader ("yo", "mi", "este sitio")
        recopila, usa y protege tu información personal cuando usas este sitio web.
      </p>
      <p>
        Me comprometo a proteger tu privacidad y cumplir con la Ley 25.326 de Protección de Datos
        Personales de Argentina, así como con el Reglamento General de Protección de Datos (GDPR) de
        la Unión Europea para visitantes de la UE.
      </p>

      <h2>2. Información que Recopilo</h2>
      <h3>2.1 Información que Proporcionas Directamente</h3>
      <ul>
        <li>
          <strong>Newsletter:</strong> Email, estado de confirmación, historial de consentimientos y
          preferencias de suscripción
        </li>
        <li>
          <strong>Formulario de Contacto:</strong> Nombre, email y mensaje (enviado por correo
          electrónico; no se almacena en base de datos propia)
        </li>
        <li>
          <strong>Chat Q&amp;A (modo servidor):</strong> La pregunta enviada para responder sobre
          proyectos y formación publicados (el modo local opt-in procesa la consulta en tu navegador
          sin enviarla al servidor)
        </li>
      </ul>
      <h3>2.2 Información Recopilada Automáticamente</h3>
      <ul>
        <li>
          <strong>Cookies:</strong> Preferencias de consentimiento (cookie{' '}
          <code>cookie-consent</code>) y cookies de sesión administrativa solo si inicias sesión en{' '}
          <code>/admin</code>
        </li>
        <li>
          <strong>Metadata:</strong> Dirección IP (usada para rate limiting y seguridad),
          User-Agent, navegador y dispositivo
        </li>
        <li>
          <strong>Telemetría y Analytics:</strong> Vercel Web Analytics y Speed Insights recopilan
          métricas agregadas de tráfico y rendimiento sin cookies publicitarias; Google Analytics 4
          (GA4) solo se carga si está habilitado en el entorno y lo autorizas explícitamente en las
          preferencias de cookies
        </li>
      </ul>

      <h2>3. Cómo Uso tu Información</h2>
      <p>Uso tu información personal para:</p>
      <ul>
        <li>
          <strong>Newsletter:</strong> Enviarte emails con contenido y actualizaciones (solo con tu
          consentimiento explícito mediante doble opt-in)
        </li>
        <li>
          <strong>Responder consultas:</strong> Procesar y responder tus mensajes de contacto o
          consultas del chat publicado
        </li>
        <li>
          <strong>Mejorar y proteger el sitio:</strong> Monitorear errores, aplicar rate limiting y
          analizar métricas de rendimiento y uso
        </li>
        <li>
          <strong>Cumplimiento legal:</strong> Cumplir con obligaciones legales y atender
          solicitudes de acceso o eliminación de datos
        </li>
      </ul>

      <h2>4. Base Legal para el Procesamiento</h2>
      <p>Proceso tu información bajo las siguientes bases legales:</p>
      <h3>4.1 Ley Argentina 25.326</h3>
      <ul>
        <li>
          <strong>Consentimiento (Art. 5):</strong> Para newsletter y cookies opcionales de
          analytics (GA4)
        </li>
        <li>
          <strong>Interés legítimo:</strong> Para seguridad, rate limiting, telemetría agregada sin
          cookies publicitarias y estabilidad del sitio
        </li>
      </ul>
      <h3>4.2 GDPR (para visitantes de la UE)</h3>
      <ul>
        <li>
          <strong>Consentimiento (Art. 6.1.a):</strong> Para newsletter y cookies opcionales de
          analytics (GA4)
        </li>
        <li>
          <strong>Interés legítimo (Art. 6.1.f):</strong> Para seguridad, prevención de abuso,
          monitoreo de errores y métricas técnicas agregadas
        </li>
      </ul>

      <h2>5. Compartir Información</h2>
      <p>
        <strong>NO vendo ni alquilo tu información personal.</strong>
      </p>
      <p>
        Los datos pueden ser procesados por los siguientes proveedores según el flujo utilizado:
      </p>
      <ul>
        <li>
          <strong>Vercel:</strong> Hosting, red edge, Web Analytics y Speed Insights
        </li>
        <li>
          <strong>PostgreSQL:</strong> Almacenamiento de suscriptores de newsletter y su historial
          de consentimientos
        </li>
        <li>
          <strong>Upstash Redis:</strong> Rate limiting distribuido y tokens temporales (15 min) de
          confirmación GDPR
        </li>
        <li>
          <strong>Resend:</strong> Envío de emails transaccionales (contacto, confirmación de
          newsletter y verificación GDPR)
        </li>
        <li>
          <strong>Sanity CMS:</strong> Entrega de contenido público editorial y proyectos
        </li>
        <li>
          <strong>Google Gemini:</strong> Procesamiento de consultas cuando usas el chat Q&amp;A en
          modo servidor (en modo local opt-in los pesos se descargan desde{' '}
          <strong>Hugging Face</strong> y la inferencia corre en tu navegador)
        </li>
        <li>
          <strong>Sentry:</strong> Monitoreo técnico de errores y trazas (con sanitización previa)
        </li>
        <li>
          <strong>GitHub / Giscus:</strong> Solo si inicias sesión para comentar en el blog o para
          autenticación OAuth en el panel administrativo
        </li>
        <li>
          <strong>Google Analytics 4:</strong> Solo cuando está habilitado en el sitio y otorgas
          consentimiento explícito en el banner de cookies
        </li>
        <li>
          <strong>Obligaciones legales:</strong> Si lo requiere la ley o una orden judicial
        </li>
      </ul>

      <h2>6. Cookies</h2>
      <p>Uso los siguientes tipos de cookies:</p>
      <h3>6.1 Cookies Esenciales (Requeridas)</h3>
      <ul>
        <li>
          <strong>cookie-consent:</strong> Almacena tus preferencias de cookies en el navegador (365
          días)
        </li>
      </ul>
      <h3>6.2 Cookies de Analytics (Opcionales)</h3>
      <ul>
        <li>
          <strong>Google Analytics 4 (GA4):</strong> Opcional y desactivado por defecto. Solo se
          carga y activa si está habilitado en el entorno y lo aceptas explícitamente en las
          preferencias de cookies
        </li>
        <li>
          <strong>Vercel Web Analytics / Speed Insights:</strong> Telemetría técnica y de
          rendimiento sin cookies publicitarias
        </li>
      </ul>
      <h3>6.3 Cookies de Marketing</h3>
      <ul>
        <li>Actualmente no uso cookies de marketing ni de publicidad</li>
      </ul>
      <p>
        Puedes modificar tus preferencias de cookies en cualquier momento mediante el botón{' '}
        <strong>Preferencias de cookies</strong> ubicado en el pie de página.
      </p>

      <h2>7. Tus Derechos</h2>
      <div className="bg-primary/10 border border-primary rounded-lg p-6 my-6">
        <h3 className="mt-0">Derechos del Usuario (Ley 25.326 y GDPR)</h3>
        <ul className="mb-0">
          <li>
            <strong>Derecho de Acceso:</strong> Solicitar una copia de tus datos
          </li>
          <li>
            <strong>Derecho de Rectificación:</strong> Corregir datos incorrectos
          </li>
          <li>
            <strong>Derecho de Supresión:</strong> Solicitar eliminación de tus datos
          </li>
          <li>
            <strong>Derecho a la Portabilidad:</strong> Recibir tus datos en formato JSON
          </li>
          <li>
            <strong>Derecho de Oposición:</strong> Oponerte al procesamiento de tus datos
          </li>
          <li>
            <strong>Derecho a Retirar Consentimiento:</strong> En cualquier momento sin afectar la
            legalidad del procesamiento previo
          </li>
        </ul>
      </div>
      <div className="mb-4">
        Para ejercer estos derechos, visita la{' '}
        <Link href="/data-request">página de solicitud de datos</Link> o contacta a {email}
      </div>

      <h2>8. Retención de Datos</h2>
      <ul>
        <li>
          <strong>Newsletter:</strong> Mientras permanezcas suscripto y hasta 30 días después de
          cancelar la suscripción (eliminación automática mediante cron diario cuando está
          configurado <code>CRON_SECRET</code>, o inmediata mediante solicitud GDPR)
        </li>
        <li>
          <strong>Formulario de contacto:</strong> Los mensajes se entregan por correo electrónico
          vía Resend y no se almacenan en la base de datos de la aplicación
        </li>
        <li>
          <strong>Registros de consentimiento:</strong> El historial de consentimientos de
          newsletter (<code>ConsentLog</code>) se conserva mientras dure la suscripción y se purga a
          los 30 días de la baja o de inmediato al confirmar una eliminación GDPR. Las preferencias
          del banner de cookies viven solo en tu navegador (<code>cookie-consent</code>, 365 días) y
          no se registran en PostgreSQL
        </li>
      </ul>

      <h2>9. Seguridad</h2>
      <p>Implemento las siguientes medidas de seguridad:</p>
      <ul>
        <li>
          <strong>Encriptación:</strong> Todas las comunicaciones usan HTTPS/TLS
        </li>
        <li>
          <strong>Tokens seguros:</strong> Generados con <code>nanoid</code> (32 caracteres,
          almacenados con hash SHA-256 en base de datos para newsletter y tokens efímeros de 15 min
          de un solo uso en Redis para GDPR)
        </li>
        <li>
          <strong>Rate limiting:</strong> Protección contra abuso (límites por IP y email)
        </li>
        <li>
          <strong>Verificación por email:</strong> Para operaciones sensibles como suscripción,
          exportación y eliminación de datos
        </li>
        <li>
          <strong>Sanitización:</strong> Los inputs de contacto, newsletter y markdown se sanitizan
          contra XSS
        </li>
      </ul>

      <h2>10. Transferencias Internacionales</h2>
      <p>
        Tus datos pueden ser procesados en servidores fuera de Argentina a través de los proveedores
        mencionados en la sección 5 (Vercel, PostgreSQL, Upstash, Resend, Sanity, Google y Sentry),
        los cuales cuentan con marcos y estándares internacionales de protección de datos.
      </p>
      <p>
        Argentina tiene estatus de "adecuación" reconocido por la Unión Europea, lo que permite
        transferencias de datos desde la UE.
      </p>

      <h2>11. Menores de Edad</h2>
      <p>
        Este sitio no está dirigido a menores de 13 años. No recopilo intencionalmente información
        de menores. Si descubro que he recopilado datos de un menor, los eliminaré inmediatamente.
      </p>

      <h2>12. Cambios en esta Política</h2>
      <p>
        Puedo actualizar esta política ocasionalmente. Te notificaré de cambios importantes por
        email (si estás suscrito) o mediante un aviso en el sitio. La versión actual siempre estará
        disponible en esta página con la fecha de última actualización.
      </p>

      <h2>13. Contacto</h2>
      <p>
        Para cualquier pregunta sobre esta política o para ejercer tus derechos de protección de
        datos, contacta a:
      </p>
      <div className="bg-muted rounded-lg p-4 my-4">
        <p className="mb-2">
          <strong>Responsable del Tratamiento:</strong>
        </p>
        <p className="mb-1">Javier Norberto Zader</p>
        <p className="mb-1">Email: {email}</p>
        <p className="mb-1">Ubicación: Córdoba, Argentina</p>
        <p className="mb-0">Tiempo de respuesta: 10 días hábiles (según Ley 25.326 Art. 14)</p>
      </div>

      <h2>14. Autoridad de Supervisión</h2>
      <p>
        Tienes derecho a presentar una queja ante la autoridad de protección de datos
        correspondiente:
      </p>
      <ul>
        <li>
          <strong>Argentina:</strong>{' '}
          <a href="https://www.argentina.gob.ar/aaip" target="_blank" rel="noopener noreferrer">
            Agencia de Acceso a la Información Pública (AAIP)
          </a>
        </li>
        <li>
          <strong>Unión Europea:</strong> Encuentra tu autoridad local en{' '}
          <a
            href="https://edpb.europa.eu/about-edpb/board/members_en"
            target="_blank"
            rel="noopener noreferrer"
          >
            EDPB
          </a>
        </li>
      </ul>

      <hr />
      <p className="text-sm text-foreground/60">
        <strong>Versión:</strong> 1.1 | <strong>Fecha efectiva:</strong> Enero de 2027
      </p>
    </>
  );
}
