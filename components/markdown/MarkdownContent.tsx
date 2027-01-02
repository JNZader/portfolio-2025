// Server component: react-markdown corre perfecto en RSC, así el parser y sus
// plugins (~50-70 KB gz) quedan fuera del bundle cliente y el artículo llega
// como HTML del servidor. Las hojas interactivas (SyntaxHighlighter,
// MermaidDiagram) son client components propios.
import { CheckSquare, Code, ExternalLink, Info, List, Square, Table, Terminal } from 'lucide-react';
import React from 'react';
import type { Components } from 'react-markdown';
import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { SyntaxHighlighter } from '@/components/blog/SyntaxHighlighter';
import { MermaidDiagram } from '@/components/markdown/MermaidDiagram';

interface RepoInfo {
  owner: string;
  repo: string;
  branch?: string;
}

interface MarkdownLabels {
  list: string;
  table: string;
  taskCompleted?: string;
  taskPending?: string;
}

// Defaults keep this component's public API backward-compatible for callers
// (and tests) that don't pass `labels` — same Spanish text as before.
const DEFAULT_LABELS: MarkdownLabels = {
  list: 'Lista',
  table: 'Tabla',
  taskCompleted: 'Completada: ',
  taskPending: 'Pendiente: ',
};

interface MarkdownContentProps {
  content: string;
  className?: string;
  repoInfo?: RepoInfo;
  /**
   * Shift markdown headings down (e.g. `1` renders markdown `#` as `<h2>`)
   * when embedded inside a page that already renders a page-level `<h1>`.
   */
  headingLevelOffset?: 0 | 1;
  /**
   * Locale-aware labels for the small "Lista"/"Tabla" badges above rendered
   * lists/tables. This is a Server Component with no next-intl provider
   * context of its own, so the caller (which has `locale`/`getTranslations`)
   * passes these in rather than this component calling useTranslations.
   */
  labels?: MarkdownLabels;
}

/**
 * Transform GitHub image URLs to raw.githubusercontent.com URLs
 * Handles:
 * - Relative paths: ./docs/image.png, docs/image.png, /assets/img.png
 * - GitHub blob URLs: https://github.com/user/repo/blob/main/image.png
 * - GitHub raw URLs: already correct, pass through
 */
function transformGitHubImageUrl(src: string, repoInfo?: RepoInfo): string {
  if (!src) return src;

  const branch = repoInfo?.branch ?? 'main';

  // If repoInfo is provided, handle relative URLs
  if (repoInfo) {
    // Check if it's a relative URL (doesn't start with http:// or https://)
    if (!src.startsWith('http://') && !src.startsWith('https://')) {
      // Remove leading ./ or /
      const cleanPath = src.replace(/^\.?\//, '');
      return `https://raw.githubusercontent.com/${repoInfo.owner}/${repoInfo.repo}/${branch}/${cleanPath}`;
    }
  }

  // Transform GitHub blob URLs to raw URLs
  // https://github.com/user/repo/blob/main/path/to/image.png
  // -> https://raw.githubusercontent.com/user/repo/main/path/to/image.png
  const blobMatch = /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/.exec(src);
  if (blobMatch) {
    const [, owner, repo, branch, path] = blobMatch;
    return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  }

  // Also handle user-content URLs (GitHub's CDN for uploaded images)
  // These typically work as-is, so pass through

  return src;
}

// Helper to safely extract text content from React nodes
function getTextContent(node: React.ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return node.toString();
  if (Array.isArray(node)) return node.map(getTextContent).join('');
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return getTextContent(props.children);
  }
  return '';
}

// Factory function to create markdown components with repoInfo context
function createMarkdownComponents(
  repoInfo: RepoInfo | undefined,
  labels: MarkdownLabels,
  headingLevelOffset: 0 | 1
): Components {
  const H1Tag = headingLevelOffset === 1 ? 'h2' : 'h1';
  const H2Tag = headingLevelOffset === 1 ? 'h3' : 'h2';
  const H3Tag = headingLevelOffset === 1 ? 'h4' : 'h3';
  const H4Tag = headingLevelOffset === 1 ? 'h5' : 'h4';

  return {
    // Headings — decorative bar uses inline <span> (never <div> inside heading)
    h1: ({ children }) => (
      <H1Tag className="text-display text-3xl mb-6 mt-8 pb-2 border-b-2 border-primary/20 flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block w-1 h-8 bg-gradient-to-b from-primary to-primary-600 rounded-full shrink-0"
        />
        {children}
      </H1Tag>
    ),
    h2: ({ children }) => (
      <H2Tag className="text-display text-2xl mb-4 mt-8 flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block w-1 h-6 bg-gradient-to-b from-primary to-tertiary rounded-full shrink-0"
        />
        {children}
      </H2Tag>
    ),
    h3: ({ children }) => (
      <H3Tag className="text-display text-xl mb-3 mt-6 text-primary">{children}</H3Tag>
    ),
    h4: ({ children }) => <H4Tag className="text-display text-lg mb-2 mt-4">{children}</H4Tag>,

    // Paragraphs
    p: ({ children }) => <p className="mb-4 leading-relaxed text-muted-foreground">{children}</p>,

    // Lists — decorative label sits outside <ul> so <ul> contains only <li>
    ul: ({ children }) => (
      <div className="mb-4">
        <div
          aria-hidden="true"
          className="flex items-center gap-2 text-xs text-muted-foreground mb-2 ml-6"
        >
          <List className="w-3 h-3" aria-hidden="true" />
          <span>{labels.list}</span>
        </div>
        <ul className="space-y-2 ml-6 list-none">{children}</ul>
      </div>
    ),
    ol: ({ children }) => (
      <ol className="mb-4 space-y-2 ml-6 list-decimal list-inside">{children}</ol>
    ),
    li: ({ children, ...props }) => {
      // Check if it's a task list item
      const childString = getTextContent(children);
      if (childString.includes('[ ]') || childString.includes('[x]')) {
        const isChecked = childString.includes('[x]');
        const text = childString.replace(/\[[x ]]\s*/, '');
        const statusLabel = isChecked
          ? (labels.taskCompleted ?? DEFAULT_LABELS.taskCompleted)
          : (labels.taskPending ?? DEFAULT_LABELS.taskPending);
        return (
          <li className="flex items-start gap-2" {...props}>
            {isChecked ? (
              <CheckSquare className="w-4 h-4 mt-1 text-success flex-shrink-0" aria-hidden="true" />
            ) : (
              <Square
                className="w-4 h-4 mt-1 text-muted-foreground flex-shrink-0"
                aria-hidden="true"
              />
            )}
            <span className="sr-only">{statusLabel}</span>
            <span className={isChecked ? 'line-through text-muted-foreground' : ''}>{text}</span>
          </li>
        );
      }
      return (
        <li
          className="flex items-start gap-2 before:content-['▸'] before:text-primary before:font-bold"
          {...props}
        >
          <span className="flex-1">{children}</span>
        </li>
      );
    },

    // Links
    a: ({ href, children }) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-primary hover:text-primary-700 dark:hover:text-primary-600 underline underline-offset-2 transition-colors"
      >
        {children}
        <ExternalLink className="w-3 h-3" aria-hidden="true" />
      </a>
    ),

    // Code blocks
    code: ({ className, children, ...props }) => {
      const match = /language-(\w+)/.exec(className ?? '');
      const language = match ? match[1] : '';

      // Render Mermaid diagrams as interactive SVG
      if (language === 'mermaid') {
        return <MermaidDiagram chart={getTextContent(children)} />;
      }

      return match ? (
        <div className="relative group my-6">
          <div className="absolute -top-8 left-0 flex items-center gap-2 px-3 py-1 bg-primary/10 text-primary text-xs font-mono rounded-t-md">
            <Terminal className="w-3 h-3" aria-hidden="true" />
            {language}
          </div>
          <div className="rounded-lg bg-gray-950 shadow-lg overflow-hidden">
            <SyntaxHighlighter
              code={getTextContent(children).replace(/\n$/, '')}
              language={language}
              showLineNumbers
              wrapLines
              customStyle={{
                margin: 0,
                padding: '1.5rem',
                fontSize: '0.875rem',
                lineHeight: '1.5',
              }}
            />
          </div>
        </div>
      ) : (
        <code
          className="px-2 py-1 bg-muted text-primary rounded text-sm font-mono inline-flex items-center gap-1"
          {...props}
        >
          <Code className="w-3 h-3" aria-hidden="true" />
          {children}
        </code>
      );
    },

    // Blockquotes
    blockquote: ({ children }) => (
      <blockquote className="my-6 rounded-lg border border-border bg-card/60 px-4 py-3">
        <div className="flex items-start gap-2">
          <Info className="w-4 h-4 text-primary mt-1 flex-shrink-0" aria-hidden="true" />
          <div className="flex-1 text-muted-foreground italic">{children}</div>
        </div>
      </blockquote>
    ),

    // Tables
    table: ({ children }) => (
      <div className="my-6 overflow-hidden rounded-lg border border-border shadow-sm">
        <div
          aria-hidden="true"
          className="flex items-center gap-2 px-4 py-2 bg-muted/50 border-b border-border"
        >
          <Table className="w-4 h-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-medium text-muted-foreground">{labels.table}</span>
        </div>
        <section
          aria-label={labels.table}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: horizontally scrollable table region needs keyboard access
          tabIndex={0}
          className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <table className="w-full">{children}</table>
        </section>
      </div>
    ),
    thead: ({ children }) => (
      <thead className="bg-muted/30 border-b border-border">{children}</thead>
    ),
    tbody: ({ children }) => <tbody className="divide-y divide-border">{children}</tbody>,
    tr: ({ children }) => <tr className="hover:bg-muted/30 transition-colors">{children}</tr>,
    th: ({ children }) => (
      <th scope="col" className="px-4 py-3 text-left text-sm font-semibold text-foreground">
        {children}
      </th>
    ),
    td: ({ children }) => <td className="px-4 py-3 text-sm text-muted-foreground">{children}</td>,

    // Horizontal rule
    hr: () => <hr className="my-8 border-t border-border" />,

    // Images
    img: ({ alt, src, ...props }) => {
      // Detect badges/shields (common patterns)
      const originalSrc = typeof src === 'string' ? src : '';
      const altStr = typeof alt === 'string' ? alt : '';

      // Transform GitHub image URLs to raw.githubusercontent.com
      const srcStr = transformGitHubImageUrl(originalSrc, repoInfo);

      // Safely parse hostname to prevent URL substring manipulation attacks
      let hostname: string | null = null;
      try {
        const url = new URL(srcStr, 'https://example.com');
        hostname = url.hostname.toLowerCase();
      } catch {
        hostname = null;
      }

      // Check against known badge provider hostnames (secure hostname comparison)
      const isBadgeHost =
        hostname === 'shields.io' ||
        hostname === 'img.shields.io' ||
        hostname === 'travis-ci.org' ||
        hostname === 'travis-ci.com' ||
        hostname === 'coveralls.io' ||
        hostname === 'badgen.net' ||
        hostname?.endsWith('.shields.io') ||
        hostname?.endsWith('.travis-ci.org') ||
        hostname?.endsWith('.coveralls.io');

      // Additional heuristics for badge detection (path-based, not host-based)
      const isBadgePattern =
        srcStr.includes('/badge') ||
        srcStr.includes('flat-square') ||
        (srcStr.endsWith('.svg') &&
          (altStr.toLowerCase().includes('license') ||
            altStr.toLowerCase().includes('build') ||
            altStr.toLowerCase().includes('coverage') ||
            altStr.toLowerCase().includes('version')));

      const isBadge = isBadgeHost || isBadgePattern;

      // Render badges inline
      if (isBadge) {
        return (
          // biome-ignore lint/performance/noImgElement: external images from README need native img
          <img
            src={srcStr}
            alt={alt ?? ''}
            className="inline-block h-5 mr-1 align-middle"
            loading="lazy"
            {...props}
          />
        );
      }

      // Render regular images with wrapper
      return (
        <div className="my-6 rounded-lg overflow-hidden border border-border shadow-md">
          {/* biome-ignore lint/performance/noImgElement: external images from README need native img */}
          <img src={srcStr} alt={alt ?? ''} className="w-full h-auto" loading="lazy" {...props} />
          {alt && (
            <div className="px-4 py-2 bg-muted/50 text-xs text-muted-foreground text-center">
              {alt}
            </div>
          )}
        </div>
      );
    },

    // Preformatted text (fallback for non-code blocks)
    pre: ({ children }) => (
      <pre className="p-4 bg-muted rounded-lg overflow-x-auto text-sm my-4">{children}</pre>
    ),

    // Strong/Bold
    strong: ({ children }) => <strong className="font-bold text-foreground">{children}</strong>,

    // Emphasis/Italic
    em: ({ children }) => <em className="italic text-muted-foreground">{children}</em>,

    // Delete/Strikethrough
    del: ({ children }) => <del className="line-through text-muted-foreground">{children}</del>,
  };
}

export function MarkdownContent({
  content,
  className = '',
  repoInfo,
  headingLevelOffset = 0,
  labels = DEFAULT_LABELS,
}: Readonly<MarkdownContentProps>) {
  // Create components with repoInfo context for GitHub image URL transformation
  const components = createMarkdownComponents(repoInfo, labels, headingLevelOffset);

  return (
    <div className={`markdown-content ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
