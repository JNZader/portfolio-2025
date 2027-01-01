'use client';

import dynamic from 'next/dynamic';
import { Suspense } from 'react';
import { EasterEggs } from '@/components/features/EasterEggs';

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

/**
 * Client Components Wrapper
 * Contains all lazy-loaded client-only components
 * Extracted from layout.tsx to allow Server Component optimization
 */
export function ClientComponents() {
  return (
    <>
      <Suspense fallback={null}>
        <PublishedQaForm />
      </Suspense>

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
