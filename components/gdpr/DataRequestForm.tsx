'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useGdprRequest } from '@/hooks/useGdprRequest';
import { type DataExportInput, dataExportSchema } from '@/lib/validations/gdpr';

export function DataRequestForm() {
  const t = useTranslations('Gdpr');
  const locale = useLocale();
  const fe = (msg?: string) => (msg && t.has(msg) ? t(msg) : msg);
  const { isLoading, submit } = useGdprRequest(
    '/api/data-export',
    t('exportErrorFallback'),
    t('exportSuccessFallback')
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<DataExportInput>({
    resolver: zodResolver(dataExportSchema),
  });

  const onSubmit = async (data: DataExportInput) => {
    await submit({ ...data, locale }, reset);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div>
        <label htmlFor="email" className="block text-sm font-medium mb-2">
          {t('emailLabel')}
        </label>
        <Input
          id="email"
          type="email"
          placeholder={t('emailPlaceholder')}
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'data-export-email-error' : undefined}
          {...register('email')}
        />
        {errors.email && (
          <p id="data-export-email-error" role="alert" className="mt-1 text-sm text-destructive">
            {fe(errors.email.message)}
          </p>
        )}
      </div>

      <Button type="submit" disabled={isLoading}>
        {isLoading ? t('submitting') : t('exportSubmit')}
      </Button>

      <p className="text-sm text-foreground/60">{t('exportHelper')}</p>
    </form>
  );
}
