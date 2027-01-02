import { render, screen } from '@/__tests__/test-utils';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MarkdownRenderer } from '@/components/blog/MarkdownRenderer';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href, ...props }: { children: ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/components/blog/CodeBlock', () => ({
  CodeBlock: ({ code, language }: { code: string; language: string }) => (
    <pre data-testid="code-block" data-language={language}>
      {code}
    </pre>
  ),
}));

vi.mock('@/components/markdown/MermaidDiagram', () => ({
  MermaidDiagram: ({ chart }: { chart: string }) => (
    <div data-testid="mermaid-diagram">{chart}</div>
  ),
}));

describe('MarkdownRenderer', () => {
  it('renders mermaid code blocks via MermaidDiagram and code blocks via CodeBlock', () => {
    const md = [
      '## Arquitectura del Blog',
      '',
      '```mermaid',
      'flowchart LR',
      '  A --> B',
      '```',
      '',
      '```ts',
      'const x = 1;',
      '```',
    ].join('\n');

    render(<MarkdownRenderer content={md} />);

    const heading = screen.getByRole('heading', { level: 2, name: /Arquitectura del Blog/ });
    expect(heading).toHaveAttribute('id', 'arquitectura-del-blog');
    expect(screen.getByTestId('mermaid-diagram')).toHaveTextContent('flowchart LR A --> B');
    const code = screen.getByTestId('code-block');
    expect(code).toHaveAttribute('data-language', 'ts');
    expect(code).toHaveTextContent('const x = 1;');
  });

  it('sanitizes dangerous raw HTML and javascript URLs', () => {
    const md = [
      'Texto seguro <script>alert(1)</script>',
      '',
      '[bad link](javascript:alert(1))',
    ].join('\n');

    const { container } = render(<MarkdownRenderer content={md} />);

    expect(container.querySelector('script')).toBeNull();
    const link = screen.getByText('bad link').closest('a');
    expect(link?.getAttribute('href') ?? '').not.toContain('javascript:');
  });
});
