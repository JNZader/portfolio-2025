import { PortableText, type PortableTextComponents } from '@portabletext/react';
import type { PortableTextBlock } from '@sanity/types';
import Image from 'next/image';
import { MermaidDiagram } from '@/components/markdown/MermaidDiagram';
import { Link } from '@/i18n/navigation';
import { PROSE_CLASSES } from '@/lib/blog/prose-classes';
import { slugifyHeading } from '@/lib/utils/toc';
import { getImageUrl } from '@/sanity/lib/image';
import { CodeBlock } from './CodeBlock';

interface PortableTextRendererProps {
  value: PortableTextBlock[];
}

const components: PortableTextComponents = {
  block: {
    // Headings con IDs para TOC
    h2: ({ children, value }: { children?: React.ReactNode; value?: unknown }) => {
      const blockValue = value as { children?: Array<{ text?: string }> };
      const text = blockValue?.children?.[0]?.text ?? '';
      const id = slugifyHeading(text);

      return (
        <h2 id={id} className="text-display mt-12 mb-4 scroll-mt-24 text-3xl text-foreground">
          <a href={`#${id}`} className="group flex items-center gap-2 hover:text-primary">
            {children}
            <span className="opacity-0 transition-opacity group-hover:opacity-100">#</span>
          </a>
        </h2>
      );
    },

    h3: ({ children, value }: { children?: React.ReactNode; value?: unknown }) => {
      const blockValue = value as { children?: Array<{ text?: string }> };
      const text = blockValue?.children?.[0]?.text ?? '';
      const id = slugifyHeading(text);

      return (
        <h3 id={id} className="text-display mt-8 mb-3 scroll-mt-24 text-2xl text-foreground">
          <a href={`#${id}`} className="group flex items-center gap-2 hover:text-primary">
            {children}
            <span className="opacity-0 transition-opacity group-hover:opacity-100">#</span>
          </a>
        </h3>
      );
    },

    h4: ({ children }) => (
      <h4 className="text-display mt-6 mb-2 text-xl text-foreground">{children}</h4>
    ),

    // Párrafos
    normal: ({ children }) => (
      <p className="mb-6 max-w-[68ch] leading-relaxed text-foreground">{children}</p>
    ),

    // Blockquotes
    blockquote: ({ children }) => (
      <blockquote className="my-6 max-w-[68ch] rounded-lg border border-border bg-card/60 px-5 py-4 italic text-foreground">
        {children}
      </blockquote>
    ),
  },

  list: {
    // Listas desordenadas
    bullet: ({ children }) => (
      <ul className="mb-6 ml-6 max-w-[68ch] list-disc space-y-2 marker:text-primary">{children}</ul>
    ),

    // Listas ordenadas
    number: ({ children }) => (
      <ol className="mb-6 ml-6 max-w-[68ch] list-decimal space-y-2 marker:text-primary">
        {children}
      </ol>
    ),
  },

  listItem: {
    bullet: ({ children }) => <li className="leading-relaxed text-foreground">{children}</li>,
    number: ({ children }) => <li className="leading-relaxed text-foreground">{children}</li>,
  },

  marks: {
    // Links (protocol allowlist)
    link: ({ children, value }) => {
      const rawHref = value?.href;
      let safeHref = '#';
      if (
        rawHref &&
        ((rawHref.startsWith('/') && !rawHref.startsWith('//')) || rawHref.startsWith('#'))
      ) {
        safeHref = rawHref;
      } else if (rawHref) {
        try {
          const parsed = new URL(rawHref);
          if (
            parsed.protocol === 'http:' ||
            parsed.protocol === 'https:' ||
            parsed.protocol === 'mailto:'
          ) {
            safeHref = rawHref;
          }
        } catch {
          safeHref = '#';
        }
      }
      const rel =
        safeHref.startsWith('/') || safeHref.startsWith('#') ? undefined : 'noopener noreferrer';
      const target = value?.blank && safeHref !== '#' ? '_blank' : undefined;

      return (
        <Link
          href={safeHref}
          rel={rel}
          target={target}
          className="font-medium text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary"
        >
          {children}
        </Link>
      );
    },

    // Code inline
    code: ({ children }) => (
      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-error">
        {children}
      </code>
    ),

    // Strong
    strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,

    // Emphasis
    em: ({ children }) => <em className="italic text-foreground">{children}</em>,

    // Underline
    underline: ({ children }) => <u className="underline text-foreground">{children}</u>,

    // Strike-through
    'strike-through': ({ children }) => <s className="line-through text-foreground">{children}</s>,
  },

  types: {
    // Imágenes inline
    image: ({ value }: { value: unknown }) => {
      const imageValue = value as {
        alt?: string;
        caption?: string;
        asset?: { _ref: string; _type: string };
      };
      const imageUrl = getImageUrl(imageValue, 1200, 800);

      if (!imageUrl) return null;

      return (
        <figure className="my-8">
          <div className="relative aspect-video overflow-hidden rounded-lg border border-border bg-muted">
            <Image
              src={imageUrl}
              alt={imageValue.alt ?? 'Post image'}
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 900px"
            />
          </div>
          {imageValue.caption && (
            <figcaption className="mt-2 text-center text-sm text-muted-foreground">
              {imageValue.caption}
            </figcaption>
          )}
        </figure>
      );
    },

    // Code blocks
    code: ({ value }: { value: unknown }) => {
      const codeValue = value as {
        code: string;
        language?: string;
        filename?: string;
      };
      return (
        <CodeBlock
          code={codeValue.code}
          language={codeValue.language ?? 'typescript'}
          filename={codeValue.filename}
        />
      );
    },

    // Architecture / Mermaid diagrams
    mermaid: ({ value }: { value: unknown }) => {
      const diagram = value as { chart?: string; caption?: string };
      if (!diagram.chart) return null;
      return (
        <figure className="my-8">
          <MermaidDiagram chart={diagram.chart} />
          {diagram.caption && (
            <figcaption className="mt-2 text-center text-sm text-muted-foreground">
              {diagram.caption}
            </figcaption>
          )}
        </figure>
      );
    },
  },
};

export function PortableTextRenderer({ value }: Readonly<PortableTextRendererProps>) {
  return (
    <div className={PROSE_CLASSES}>
      <PortableText value={value} components={components} />
    </div>
  );
}
