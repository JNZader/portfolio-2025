'use client';

import { Star } from 'lucide-react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Link } from '@/i18n/navigation';
import { getPrimaryCategory } from '@/lib/utils/blog';
import { formatDate } from '@/lib/utils/format';
import { highlightSearchTerm } from '@/lib/utils/search';
import { getImageBlurUrl, getImageUrl } from '@/sanity/lib/image';
import type { Post } from '@/types/sanity';

interface PostCardProps {
  post: Post;
  priority?: boolean;
}

/**
 * Fallback visual para posts sin mainImage, análogo a ProjectVisual en
 * proyectos: gradiente temático + inicial del título, manteniendo el
 * aspect ratio 16:9 del contenedor padre.
 */
function PostVisual({ title }: Readonly<{ title: string }>) {
  const initial = title.trim().charAt(0).toUpperCase() || '·';

  return (
    <div
      data-post-visual
      aria-hidden="true"
      className="absolute inset-0 flex items-center justify-center overflow-hidden bg-gradient-to-br from-primary/15 via-background to-tertiary/15"
    >
      <div className="absolute inset-4 rounded-xl border border-primary/10" />
      <span className="text-5xl font-bold text-primary/50">{initial}</span>
    </div>
  );
}

export function PostCard({ post, priority = false }: Readonly<PostCardProps>) {
  const locale = useLocale();
  const t = useTranslations('Blog');
  const searchParams = useSearchParams();
  const searchTerm = searchParams.get('search') ?? '';

  const imageUrl = getImageUrl(post.mainImage, 800, 450);
  const blurUrl = getImageBlurUrl(post.mainImage);
  const primaryCategory = getPrimaryCategory(post);

  // Highlight para título y excerpt
  const titleParts = highlightSearchTerm(post.title, searchTerm);
  const excerptParts = highlightSearchTerm(post.excerpt, searchTerm);

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-lg border bg-background transition-all duration-300 hover:shadow-xl hover:-translate-y-2 hover:border-primary/20">
      {/* Image */}
      <Link
        href={`/blog/${post.slug.current}`}
        transitionTypes={['nav-forward']}
        tabIndex={-1}
        className="relative aspect-[16/9] overflow-hidden bg-muted"
        aria-label={post.title}
      >
        {imageUrl ? (
          <>
            <Image
              src={imageUrl}
              alt={post.mainImage.alt || post.title}
              fill
              className="object-cover transition-all duration-500 group-hover:scale-110 group-hover:brightness-110"
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              preload={priority}
              placeholder={blurUrl ? 'blur' : 'empty'}
              blurDataURL={blurUrl}
            />
            {/* Gradient overlay for better badge contrast */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-transparent" />
          </>
        ) : (
          <PostVisual title={post.title} />
        )}

        {/* Featured badge */}
        {post.featured && (
          <div className="absolute left-4 top-4 animate-scale-in">
            <Badge
              variant="default"
              className="bg-gradient-to-r from-primary to-primary-600 border-0 shadow-lg shadow-primary/30"
            >
              <Star className="mr-1 size-3 fill-current" aria-hidden="true" />
              {t('featured')}
            </Badge>
          </div>
        )}
      </Link>

      {/* Content */}
      <div className="flex flex-1 flex-col p-6">
        {/* Category + Reading time */}
        <div className="mb-3 flex items-center gap-3 text-sm">
          {primaryCategory && (
            <Link
              href={`/blog?category=${primaryCategory.slug.current}`}
              className="hover:underline"
            >
              <Badge
                variant="secondary"
                className="border border-border/60 bg-secondary text-foreground"
              >
                {primaryCategory.color && (
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: primaryCategory.color }}
                    aria-hidden="true"
                  />
                )}
                {primaryCategory.title}
              </Badge>
            </Link>
          )}

          {post.readingTime && (
            <span className="text-muted-foreground">
              {t('readingMinutes', { minutes: post.readingTime })}
            </span>
          )}
        </div>

        {/* Title con highlight */}
        <h2 className="text-display mb-2 line-clamp-2 text-xl">
          <Link
            href={`/blog/${post.slug.current}`}
            transitionTypes={['nav-forward']}
            className="hover:text-primary transition-colors"
          >
            <HighlightedText parts={titleParts} />
          </Link>
        </h2>

        {/* Excerpt con highlight */}
        <p className="mb-4 line-clamp-3 text-muted-foreground">
          <HighlightedText parts={excerptParts} />
        </p>

        {/* Footer */}
        <div className="mt-auto flex items-center gap-3 pt-4 border-t">
          {/* Author avatar */}
          {post.author?.image && (
            <div className="relative h-10 w-10 overflow-hidden rounded-full bg-muted">
              <Image
                src={getImageUrl(post.author.image, 40, 40)}
                alt={post.author.name}
                fill
                className="object-cover"
                sizes="40px"
              />
            </div>
          )}

          {/* Author name + date */}
          <div className="flex flex-col text-sm">
            {post.author && <span className="font-medium">{post.author.name}</span>}
            <time dateTime={post.publishedAt} className="text-muted-foreground">
              {formatDate(post.publishedAt, 'short', locale)}
            </time>
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Componente auxiliar para texto con highlight
 * Genera keys únicas usando index + tipo + longitud del texto para evitar colisiones
 */
function HighlightedText({ parts }: Readonly<{ parts: { text: string; highlight: boolean }[] }>) {
  return (
    <>
      {parts.map((part, index) => {
        // Key única: tipo + índice + longitud + primer código de punto Unicode
        const firstCodePoint = part.text.codePointAt(0) ?? 0;
        const uniqueKey = `${part.highlight ? 'hl' : 'tx'}-${index}-${part.text.length}-${firstCodePoint}`;

        return part.highlight ? (
          <mark
            key={uniqueKey}
            className="bg-warning/30 text-foreground font-semibold rounded px-1"
          >
            {part.text}
          </mark>
        ) : (
          <span key={uniqueKey}>{part.text}</span>
        );
      })}
    </>
  );
}
