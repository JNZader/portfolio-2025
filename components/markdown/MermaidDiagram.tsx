'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';

interface MermaidDiagramProps {
  chart: string;
}

const DARK_THEME_VARIABLES = {
  darkMode: true,
  background: 'transparent',
  primaryColor: '#1f2937',
  primaryTextColor: '#f8fafc',
  primaryBorderColor: '#475569',
  lineColor: '#94a3b8',
  secondaryColor: '#1e293b',
  tertiaryColor: '#0f172a',
  textColor: '#f8fafc',
  actorBkg: '#1e293b',
  actorBorder: '#475569',
  actorTextColor: '#f8fafc',
  actorLineColor: '#64748b',
  signalColor: '#cbd5e1',
  signalTextColor: '#f8fafc',
  labelBoxBkgColor: '#1e293b',
  labelBoxBorderColor: '#475569',
  labelTextColor: '#f8fafc',
  loopTextColor: '#f8fafc',
  noteBkgColor: '#1e293b',
  noteTextColor: '#f8fafc',
  noteBorderColor: '#475569',
  edgeLabelBackground: '#18181b',
} as const;

/**
 * Renders a Mermaid diagram from a text definition.
 * Uses dynamic import to avoid loading mermaid on pages that don't need it.
 * Observes the `.dark` class on `<html>` so theme toggles re-render immediately.
 *
 * Security: mermaid is configured with securityLevel 'strict' which
 * sanitizes the output SVG. The rendered SVG is set via React's
 * dangerouslySetInnerHTML to avoid direct DOM manipulation.
 */
export function MermaidDiagram({ chart }: Readonly<MermaidDiagramProps>) {
  const t = useTranslations('MermaidDiagram');
  const [svgContent, setSvgContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );
  const uniqueId = useId().replaceAll(':', '-');

  useEffect(() => {
    const root = document.documentElement;
    const syncTheme = () => setIsDark(root.classList.contains('dark'));
    syncTheme();

    const observer = new MutationObserver(syncTheme);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function renderDiagram() {
      if (!chart || typeof chart !== 'string') {
        setError('Invalid diagram definition');
        setIsLoading(false);
        return;
      }

      try {
        const mermaid = (await import('mermaid')).default;

        mermaid.initialize({
          startOnLoad: false,
          // Mermaid v13 applies custom themeVariables reliably under 'base' (its 'dark'
          // preset overrides primaryColor/primaryBorderColor with its own indigo palette).
          theme: isDark ? 'base' : 'default',
          themeVariables: isDark
            ? DARK_THEME_VARIABLES
            : { darkMode: false, background: 'transparent' },
          securityLevel: 'strict',
          fontFamily: 'inherit',
        });

        const renderId = `mermaid${uniqueId}-${isDark ? 'dark' : 'light'}`;
        const { svg } = await mermaid.render(renderId, chart.trim());

        if (!cancelled) {
          setSvgContent(svg);
          setError(null);
          setIsLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Error rendering diagram');
          setIsLoading(false);
        }
      }
    }

    renderDiagram();

    return () => {
      cancelled = true;
    };
  }, [chart, uniqueId, isDark]);

  if (error) {
    return (
      <div className="my-6 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
        <p className="text-sm text-destructive font-medium mb-2">Error rendering Mermaid diagram</p>
        <pre className="text-xs text-muted-foreground overflow-x-auto whitespace-pre-wrap">
          {chart}
        </pre>
      </div>
    );
  }

  return (
    <section
      aria-label={t('diagramAria')}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable diagram container needs keyboard scrolling
      tabIndex={0}
      className="my-6 rounded-lg border border-border bg-card p-4 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {isLoading && (
        <div className="flex items-center justify-center py-8 text-muted-foreground text-sm">
          <div
            aria-hidden="true"
            className="animate-spin w-4 h-4 border-2 border-primary border-t-transparent rounded-full mr-2"
          />
          Loading diagram...
        </div>
      )}
      {svgContent && (
        <div
          role="img"
          aria-label={t('diagramAria')}
          className="flex justify-start sm:justify-center [&>svg]:h-auto [&>svg]:min-w-[420px] sm:[&>svg]:min-w-0 sm:[&>svg]:max-w-full"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG output from mermaid with securityLevel 'strict'
          dangerouslySetInnerHTML={{ __html: svgContent }}
        />
      )}
    </section>
  );
}
