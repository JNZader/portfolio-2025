'use client';

import { ArrowUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';

export function BackToTop() {
  const t = useTranslations('Common');
  const [isVisible, setIsVisible] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);

  useEffect(() => {
    const toggleVisibility = () => {
      setIsVisible(globalThis.scrollY > 400);
    };

    toggleVisibility();
    globalThis.addEventListener('scroll', toggleVisibility, { passive: true });
    return () => globalThis.removeEventListener('scroll', toggleVisibility);
  }, []);

  useEffect(() => {
    const footer = document.getElementById('footer');
    if (!footer || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setFooterVisible(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.05 }
    );

    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  const scrollToTop = useCallback(() => {
    const reduced = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    globalThis.scrollTo({
      top: 0,
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, []);

  if (!isVisible || footerVisible) return null;

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label={t('backToTopAria')}
      className="fixed right-6 bottom-20 z-30 flex size-11 items-center justify-center rounded-full border border-border/70 bg-background/90 text-foreground shadow-md backdrop-blur-sm transition-all duration-200 hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
    >
      <ArrowUp className="size-4" aria-hidden="true" />
    </button>
  );
}
