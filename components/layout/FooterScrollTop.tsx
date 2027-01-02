'use client';

import { ArrowUp } from 'lucide-react';
import { useCallback } from 'react';

interface FooterScrollTopProps {
  label: string;
}

export function FooterScrollTop({ label }: Readonly<FooterScrollTopProps>) {
  const handleClick = useCallback(() => {
    const reduced = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    globalThis.scrollTo({
      top: 0,
      behavior: reduced ? 'auto' : 'smooth',
    });
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, []);

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border/70 bg-card/60 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
    >
      <ArrowUp className="size-3.5" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
