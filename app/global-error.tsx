'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

export default function GlobalError({ error }: Readonly<{ error: Error & { digest?: string } }>) {
  useEffect(() => {
    Sentry.captureException(error, {
      tags: {
        errorBoundary: 'global',
      },
      extra: {
        digest: error.digest,
        path: globalThis.location?.pathname,
      },
    });
  }, [error]);

  const isEn =
    typeof globalThis !== 'undefined' && globalThis.location?.pathname?.startsWith('/en') === true;

  return (
    <html lang={isEn ? 'en' : 'es'}>
      <body>
        <div style={{ padding: '2rem', textAlign: 'center' }}>
          <h1>{isEn ? 'Something went very wrong!' : '¡Algo salió muy mal!'}</h1>
          <p>
            {isEn
              ? 'We have been notified and are working on a fix.'
              : 'Hemos sido notificados y estamos trabajando en una solución.'}
          </p>
          <button
            onClick={() => {
              globalThis.location.href = isEn ? '/en' : '/';
            }}
            style={{
              marginTop: '1rem',
              padding: '0.5rem 1rem',
              backgroundColor: '#0070f3',
              color: 'white',
              border: 'none',
              borderRadius: '0.25rem',
              cursor: 'pointer',
            }}
            type="button"
          >
            {isEn ? 'Back to home' : 'Ir al inicio'}
          </button>
        </div>
      </body>
    </html>
  );
}
