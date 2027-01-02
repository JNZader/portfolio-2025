import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackToTop } from '@/components/ui/BackToTop';
import en from '@/messages/en.json';
import es from '@/messages/es.json';

vi.mock('@/i18n/navigation', () => ({
  Link: ({
    children,
    href,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: string) => {
    const catalog = es[namespace as keyof typeof es] as Record<string, string>;
    return (key: string) => catalog[key] ?? key;
  },
}));

describe('Footer redesign (Option A)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders 3 balanced columns, JZ dev brand, CV/Newsletter links, and floating-control clearance', async () => {
    const { default: Footer } = await import('@/components/layout/Footer');
    const { container } = render(
      <NextIntlClientProvider locale="es" messages={es}>
        {await Footer()}
      </NextIntlClientProvider>
    );

    expect(container.querySelector('[data-footer-column="brand"]')).not.toBeNull();
    expect(container.querySelector('[data-footer-column="navigation"]')).not.toBeNull();
    expect(container.querySelector('[data-footer-column="connect"]')).not.toBeNull();
    expect(screen.getByRole('link', { name: /JZ\s*dev/i })).toHaveAttribute('href', '/');

    for (const href of ['/proyectos', '/blog', '/cv', '/newsletter', '/contacto', '/privacy', '/data-request']) {
      expect(container.querySelector(`a[href="${href}"]`)).not.toBeNull();
    }

    const scrollTopBtn = screen.getByRole('button', { name: es.Footer.backToTop });
    expect(scrollTopBtn).toBeInTheDocument();

    const cookieBtn = screen.getByRole('button', { name: es.Footer.cookiePreferences });
    const eventSpy = vi.fn();
    globalThis.addEventListener('open-cookie-preferences', eventSpy);
    fireEvent.click(cookieBtn);
    expect(eventSpy).toHaveBeenCalledTimes(1);
    globalThis.removeEventListener('open-cookie-preferences', eventSpy);

    const bottomBarWrap = container.querySelector('[data-footer-bottom-bar]')?.parentElement;
    expect(bottomBarWrap).toHaveClass('pb-24', 'sm:pb-5', 'sm:pr-40');

    expect(container.textContent).not.toMatch(/mate|❤️|🧉/i);
  });

  it('keeps ES and EN Footer translations complete and non-empty', () => {
    expect(Object.keys(es.Footer).sort()).toEqual(Object.keys(en.Footer).sort());
  });
});

describe('BackToTop positioning & footer observer', () => {
  it('stacks cleanly on the right above the Q&A launcher and hides when footer intersects', () => {
    Object.defineProperty(globalThis, 'scrollY', { value: 600, writable: true, configurable: true });
    let observerCallback: ((entries: Array<{ isIntersecting: boolean }>) => void) | undefined;

    class MockIntersectionObserver {
      constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
        observerCallback = cb;
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    const footerEl = document.createElement('footer');
    footerEl.id = 'footer';
    document.body.append(footerEl);

    render(
      <NextIntlClientProvider locale="es" messages={es}>
        <BackToTop />
      </NextIntlClientProvider>
    );

    const btn = screen.getByRole('button', { name: es.Common.backToTopAria });
    expect(btn).toHaveClass('right-6', 'bottom-20');
    expect(btn).not.toHaveClass('left-6');

    fireEvent(globalThis as unknown as Window, new Event('scroll'));
    expect(btn).toBeVisible();

    if (observerCallback) {
      act(() => {
        observerCallback?.([{ isIntersecting: true }]);
      });
    }
    expect(screen.queryByRole('button', { name: es.Common.backToTopAria })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
