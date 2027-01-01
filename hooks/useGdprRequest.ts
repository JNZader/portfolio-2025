'use client';

import { useState } from 'react';
import { showError, showSuccess } from '@/lib/utils/toast';

/**
 * POST compartido de los formularios GDPR (export y deletion): mismo flujo
 * fetch → json → toast de error/éxito → loading, con timeout acotado y parseo
 * seguro cuando el edge responde HTML 502/504.
 */
export function useGdprRequest(endpoint: string, errorFallback: string, successFallback: string) {
  const [isLoading, setIsLoading] = useState(false);

  const submit = async (data: unknown, onSuccess?: () => void): Promise<void> => {
    setIsLoading(true);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const contentType = response.headers.get('content-type') ?? '';
      let result: { message?: string } | null = null;
      if (contentType.includes('application/json')) {
        try {
          result = (await response.json()) as { message?: string };
        } catch {
          result = null;
        }
      }

      if (!response.ok) {
        showError(result?.message ?? errorFallback);
        return;
      }

      showSuccess(result?.message ?? successFallback);
      onSuccess?.();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        showError(errorFallback);
      } else {
        showError(error instanceof Error ? error.message : errorFallback);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return { isLoading, submit };
}
