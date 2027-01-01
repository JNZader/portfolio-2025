'use client';

import { type ComponentType, type CSSProperties, useEffect, useState } from 'react';
import type { SyntaxHighlighterProps as PrismSyntaxHighlighterProps } from 'react-syntax-highlighter';

type PrismLightComponent = ComponentType<PrismSyntaxHighlighterProps> & {
  registerLanguage: (name: string, syntax: unknown) => void;
};

type SyntaxTheme = Record<string, CSSProperties>;

const LANGUAGE_ALIASES: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  sh: 'bash',
  shell: 'bash',
  md: 'markdown',
  py: 'python',
  yml: 'yaml',
  rs: 'rust',
};

const LANGUAGE_LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  javascript: () => import('react-syntax-highlighter/dist/esm/languages/prism/javascript'),
  typescript: () => import('react-syntax-highlighter/dist/esm/languages/prism/typescript'),
  jsx: () => import('react-syntax-highlighter/dist/esm/languages/prism/jsx'),
  tsx: () => import('react-syntax-highlighter/dist/esm/languages/prism/tsx'),
  css: () => import('react-syntax-highlighter/dist/esm/languages/prism/css'),
  json: () => import('react-syntax-highlighter/dist/esm/languages/prism/json'),
  bash: () => import('react-syntax-highlighter/dist/esm/languages/prism/bash'),
  markdown: () => import('react-syntax-highlighter/dist/esm/languages/prism/markdown'),
  python: () => import('react-syntax-highlighter/dist/esm/languages/prism/python'),
  sql: () => import('react-syntax-highlighter/dist/esm/languages/prism/sql'),
  yaml: () => import('react-syntax-highlighter/dist/esm/languages/prism/yaml'),
  go: () => import('react-syntax-highlighter/dist/esm/languages/prism/go'),
  rust: () => import('react-syntax-highlighter/dist/esm/languages/prism/rust'),
};

function CodeSkeleton() {
  return (
    <div className="animate-pulse bg-gray-900 rounded-lg p-4">
      <div className="space-y-2">
        <div className="h-4 bg-gray-800 rounded w-3/4" />
        <div className="h-4 bg-gray-800 rounded w-1/2" />
        <div className="h-4 bg-gray-800 rounded w-5/6" />
        <div className="h-4 bg-gray-800 rounded w-2/3" />
      </div>
    </div>
  );
}

function resolveCanonicalLanguage(language: string): string {
  const lower = language.toLowerCase();
  return LANGUAGE_ALIASES[lower] ?? lower;
}

interface HighlighterBundle {
  Component: PrismLightComponent;
  theme: SyntaxTheme;
  canonicalLanguage: string;
}

interface SyntaxHighlighterProps {
  code: string;
  language: string;
  showLineNumbers?: boolean;
  wrapLines?: boolean;
  customStyle?: CSSProperties;
  className?: string;
}

export function SyntaxHighlighter({
  code,
  language,
  showLineNumbers = true,
  wrapLines = true,
  customStyle,
  className,
}: Readonly<SyntaxHighlighterProps>) {
  const [bundle, setBundle] = useState<HighlighterBundle | null>(null);
  const rawLang = language.toLowerCase();
  const canonical = resolveCanonicalLanguage(rawLang);

  useEffect(() => {
    let cancelled = false;
    const loader = LANGUAGE_LOADERS[canonical];

    Promise.all([
      import('react-syntax-highlighter/dist/esm/prism-light'),
      import('react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus'),
      loader ? loader() : Promise.resolve(null),
    ])
      .then(([prismMod, themeMod, langMod]) => {
        if (cancelled) return;
        const Component = prismMod.default as unknown as PrismLightComponent;
        if (langMod) {
          Component.registerLanguage(canonical, langMod.default);
          if (rawLang !== canonical) {
            Component.registerLanguage(rawLang, langMod.default);
          }
        }
        setBundle({
          Component,
          theme: themeMod.default as SyntaxTheme,
          canonicalLanguage: rawLang,
        });
      })
      .catch(() => {
        // Fallback leaves CodeSkeleton visible cleanly on chunk load failure
      });

    return () => {
      cancelled = true;
    };
  }, [canonical, rawLang]);

  if (!bundle) {
    return <CodeSkeleton />;
  }

  const Highlighter = bundle.Component;

  return (
    <Highlighter
      language={rawLang}
      style={bundle.theme}
      showLineNumbers={showLineNumbers}
      wrapLines={wrapLines}
      customStyle={{
        margin: 0,
        padding: '1rem',
        background: 'transparent',
        fontSize: '0.875rem',
        ...customStyle,
      }}
      className={className}
    >
      {code}
    </Highlighter>
  );
}

export { CodeSkeleton };
