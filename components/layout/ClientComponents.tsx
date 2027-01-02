'use client';

import { MessageCircle } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { Suspense, useState } from 'react';
import { EasterEggs } from '@/components/features/EasterEggs';
import { Button } from '@/components/ui/button';

const PublishedQaForm = dynamic(
  () => import('@/components/projects/PublishedQaForm').then((m) => m.PublishedQaForm),
  { ssr: false }
);

const MatrixRain = dynamic(
  () => import('@/components/features/MatrixRain').then((m) => m.MatrixRain),
  { ssr: false }
);

// Analytics Debug Panel - Only in development
const AnalyticsDebugPanel =
  process.env.NODE_ENV === 'development'
    ? dynamic(() => import('@/lib/analytics/debug').then((m) => m.AnalyticsDebugPanel), {
        ssr: false,
      })
    : () => null;

function LazyPublishedQa() {
  const t = useTranslations('PublishedQa');
  const [mounted, setMounted] = useState(false);

  const launcher = (
    <div className="fixed right-6 bottom-6 z-40 flex flex-col items-end gap-3 print:hidden">
      <Button
        type="button"
        aria-label={t('heading')}
        aria-expanded={false}
        onClick={() => setMounted(true)}
        className="min-h-11 rounded-full px-4 shadow-lg"
      >
        <MessageCircle className="size-4" aria-hidden="true" />
        <span>{t('heading')}</span>
      </Button>
    </div>
  );

  if (mounted) {
    return (
      <Suspense fallback={launcher}>
        <PublishedQaForm initialOpen />
      </Suspense>
    );
  }

  return launcher;
}

/**
 * Client Components Wrapper
 * Contains all lazy-loaded client-only components
 * Extracted from layout.tsx to allow Server Component optimization
 */
export function ClientComponents() {
  return (
    <>
      <LazyPublishedQa />

      {/* Easter Eggs */}
      <EasterEggs />
      <Suspense fallback={null}>
        <MatrixRain />
      </Suspense>

      {/* Debug Panel - Dev only */}
      <AnalyticsDebugPanel />
    </>
  );
}
