'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { cn } from '@/lib/utils';

/**
 * ES/EN language switcher. Uses the i18n-aware pathname (locale-stripped) so
 * switching preserves the current route. Renders a link per locale; the active
 * one is marked and non-interactive.
 */
export function LanguageSwitcher({ className }: Readonly<{ className?: string }>) {
  const pathname = usePathname();
  const active = useLocale();
  const t = useTranslations('LanguageSwitcher');

  return (
    <fieldset
      className={cn('flex items-center border-0 p-0 m-0', className)}
      aria-label={t('label')}
    >
      <legend className="sr-only">{t('label')}</legend>
      {routing.locales.map((locale, i) => {
        const isActive = locale === active;
        const switchLabel = locale === 'en' ? t('toEn') : t('toEs');
        return (
          <span key={locale} className="flex items-center">
            {i > 0 && (
              <span className="-mx-1 text-muted-foreground/40" aria-hidden="true">
                /
              </span>
            )}
            {isActive ? (
              <span
                aria-current="true"
                className="inline-flex size-11 items-center justify-center rounded-md text-xs font-semibold uppercase text-primary"
              >
                <span>{locale}</span>
                <span className="sr-only"> — {switchLabel}</span>
              </span>
            ) : (
              <Link
                href={pathname}
                locale={locale}
                className="inline-flex size-11 items-center justify-center rounded-md text-xs font-semibold uppercase text-muted-foreground transition-colors hover:text-foreground"
              >
                <span>{locale}</span>
                <span className="sr-only"> — {switchLabel}</span>
              </Link>
            )}
          </span>
        );
      })}
    </fieldset>
  );
}
