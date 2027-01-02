'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const skipLinks = [
  { href: '#main-content', key: 'mainContent' },
  { href: '#main-navigation', key: 'mainNavigation' },
  { href: '#footer', key: 'footer' },
] as const;

export function SkipLinks() {
  const t = useTranslations('SkipLinks');

  return (
    <nav className="skip-links" aria-label={t('navAria')}>
      {skipLinks.map((link) => (
        <a
          key={link.href}
          href={link.href}
          className={cn(
            'skip-link',
            'fixed top-4 left-4 z-[9999] max-w-[calc(100vw-2rem)]',
            '-translate-y-[calc(100%+2rem)] focus:translate-y-0',
            'bg-primary text-primary-foreground',
            'min-h-11 px-4 py-2 rounded-lg inline-flex items-center',
            'font-medium text-sm',
            'transition-transform duration-150 motion-reduce:transition-none',
            'focus:outline-none focus:ring-2 focus:ring-offset-2',
            'focus:ring-primary'
          )}
        >
          {t(link.key)}
        </a>
      ))}
    </nav>
  );
}
