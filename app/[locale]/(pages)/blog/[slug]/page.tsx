import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache, Suspense } from 'react';
import { BlogPostTracker } from '@/components/blog/BlogPostTracker';
import { Comments } from '@/components/blog/Comments';
import { MarkdownRenderer } from '@/components/blog/MarkdownRenderer';
import { PortableTextRenderer } from '@/components/blog/PortableTextRenderer';
import { PostHeader } from '@/components/blog/PostHeader';
import { RelatedPosts } from '@/components/blog/RelatedPosts';
import { ShareButtons } from '@/components/blog/ShareButtons';
import { TableOfContents } from '@/components/blog/TableOfContents';
import { PageTransition } from '@/components/page-transition';
import { Breadcrumbs } from '@/components/seo/Breadcrumbs';
import { JsonLd } from '@/components/seo/JsonLd';
import Container from '@/components/ui/Container';
import { logger } from '@/lib/monitoring/logger';
import { localizedPath, localizedUrl } from '@/lib/seo/locale-url';
import { ogLocaleFields } from '@/lib/seo/metadata';
import { generateBlogPostingSchema, generateBreadcrumbSchema } from '@/lib/seo/schema';
import { generateTableOfContents, generateTableOfContentsFromMarkdown } from '@/lib/utils/toc';
import { sanityFetch } from '@/sanity/lib/client';
import { getImageUrl } from '@/sanity/lib/image';
import { allPostSlugsQuery, postBySlugQuery, relatedPostsQuery } from '@/sanity/lib/queries';
import type { Post } from '@/types/sanity';

/**
 * Renders the post content based on available format
 */
function PostContent({ post, emptyLabel }: Readonly<{ post: Post; emptyLabel: string }>) {
  if (post.markdownBody) {
    return <MarkdownRenderer content={post.markdownBody} />;
  }
  if (post.body) {
    /* biome-ignore lint/suspicious/noExplicitAny: Type incompatibility between Sanity and Portable Text library */
    return <PortableTextRenderer value={post.body as any} />;
  }
  return <p className="text-muted-foreground">{emptyLabel}</p>;
}

interface PostPageProps {
  params: Promise<{
    locale: string;
    slug: string;
  }>;
}

/**
 * Related posts, como componente async propio: el fetch corre dentro del
 * Suspense y se streamea, así el TTFB del artículo no paga este query.
 */
async function RelatedPostsSection({
  slug,
  categories,
}: Readonly<{ slug: string; categories: Post['categories'] }>) {
  try {
    const relatedPosts = await sanityFetch<Post[]>({
      query: relatedPostsQuery,
      params: {
        slug,
        categories: categories.map((cat) => cat.slug.current),
      },
      tags: ['post'],
    });

    if (relatedPosts.length === 0) return null;
    return <RelatedPosts posts={relatedPosts} />;
  } catch (error) {
    logger.warn('Failed to load related posts', {
      service: 'blog',
      slug,
      error: (error as Error).message,
    });
    return null;
  }
}

const getCachedPost = cache(async (slug: string): Promise<Post | null> => {
  return sanityFetch<Post | null>({
    query: postBySlugQuery,
    params: { slug },
    tags: [`post:${slug}`],
    revalidate: 3600,
  });
});

/**
 * Generate metadata for SEO
 */
export async function generateMetadata({ params }: PostPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'Blog' });

  let post: Post | null = null;
  try {
    post = await getCachedPost(slug);
  } catch (error) {
    logger.warn('Failed to fetch post metadata', {
      service: 'blog',
      slug,
      error: (error as Error).message,
    });
  }

  if (!post) {
    return {
      title: t('notFound'),
    };
  }

  const ogImage = getImageUrl(post.mainImage, 1200, 630);

  return {
    title: post.seo?.metaTitle ?? post.title,
    description: post.seo?.metaDescription ?? post.excerpt,
    keywords: post.seo?.keywords,
    authors: post.author ? [{ name: post.author.name }] : undefined,
    // Sanity blog posts are monolingual Spanish; consolidate canonical to ES and
    // keep the `/en/blog/[slug]` wrapper out of the index until posts are translated.
    alternates: {
      canonical: localizedPath(`/blog/${slug}`, 'es'),
      types: {
        'application/rss+xml': [{ url: '/feed.xml', title: 'RSS Feed - Javier Zader Blog' }],
      },
    },
    ...(locale === 'en' && {
      robots: { index: false, follow: true },
    }),
    openGraph: {
      title: post.seo?.metaTitle ?? post.title,
      description: post.seo?.metaDescription ?? post.excerpt,
      url: localizedPath(`/blog/${slug}`, 'es'),
      type: 'article',
      ...ogLocaleFields('es'),
      ...(ogImage && {
        images: [
          {
            url: ogImage,
            width: 1200,
            height: 630,
            alt: post.mainImage.alt || post.title,
          },
        ],
      }),
      publishedTime: post.publishedAt,
      authors: post.author ? [post.author.name] : undefined,
    },
  };
}

/**
 * Generate static params (SSG)
 */
export async function generateStaticParams() {
  // Skip static generation in CI with dummy credentials
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  if (!projectId || projectId === 'dummy-project-id') {
    return [];
  }

  try {
    const slugs = await sanityFetch<string[]>({
      query: allPostSlugsQuery,
      tags: ['post'],
    });

    return slugs.map((slug) => ({
      slug,
    }));
  } catch (error) {
    logger.warn('Failed to fetch post slugs for static generation', {
      service: 'blog',
      path: '/blog/[slug]',
      error: (error as Error).message,
    });
    return [];
  }
}

/**
 * Post page
 */
export default async function PostPage({ params }: Readonly<PostPageProps>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Blog');

  // Fetch post
  const post = await getCachedPost(slug);

  if (!post) {
    notFound();
  }

  // Generate TOC (from Markdown if available, otherwise from Portable Text)
  const toc = post.markdownBody
    ? generateTableOfContentsFromMarkdown(post.markdownBody)
    : generateTableOfContents(post.body);

  // Full URL for share buttons — SITE_URL falls back to the real domain,
  // never example.com.
  const fullUrl = localizedUrl(`/blog/${slug}`, locale);

  // Generate schemas (post content is monolingual Spanish matching canonical)
  const blogPostingSchema = generateBlogPostingSchema({
    title: post.title,
    description: post.excerpt,
    slug: post.slug.current,
    publishedAt: post.publishedAt,
    updatedAt: post._updatedAt,
    image: getImageUrl(post.mainImage, 1200, 630),
    keywords: post.categories?.map((cat) => cat.title),
    locale: 'es',
  });

  const breadcrumbSchema = generateBreadcrumbSchema(
    [
      { name: t('breadcrumbHome'), url: '/' },
      { name: 'Blog', url: '/blog' },
      { name: post.title, url: `/blog/${post.slug.current}` },
    ],
    locale
  );

  return (
    <PageTransition>
      {/* Giscus solo carga en posts — el preconnect vive acá, no en el layout
          global (React hoistea el <link> al <head>) */}
      <link rel="preconnect" href="https://giscus.app" crossOrigin="anonymous" />

      {/* Track blog post view */}
      <BlogPostTracker slug={post.slug.current} title={post.title} />

      {/* JSON-LD Structured Data */}
      <JsonLd data={blogPostingSchema} />
      <JsonLd data={breadcrumbSchema} />

      {/* Breadcrumbs */}
      <Container className="pt-8 pb-4">
        <Breadcrumbs
          items={[
            { name: t('breadcrumbHome'), href: '/' },
            { name: 'Blog', href: '/blog' },
            { name: post.title, href: `/blog/${post.slug.current}` },
          ]}
        />
      </Container>

      {/* Header with hero */}
      <PostHeader post={post} />

      {/* Content */}
      <Container className="py-12">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-12 lg:grid-cols-[1fr_300px]">
            {/* Main content */}
            <article className="min-w-0">
              {/* Body - Card estilizado con MEJOR OPACIDAD */}
              <div className="mb-12 bg-card backdrop-blur-sm rounded-xl border-2 border-border p-8 md:p-12 shadow-md">
                {/* Markdown takes priority if available, otherwise use Portable Text */}
                <PostContent post={post} emptyLabel={t('noContent')} />
              </div>

              {/* Share buttons - Card con MEJOR OPACIDAD */}
              <div className="mb-12 bg-card backdrop-blur-sm rounded-xl border-2 border-border p-6 shadow-md">
                <ShareButtons url={fullUrl} />
              </div>

              {/* Related posts */}
              {/* Streaming: los relacionados no bloquean el HTML del artículo */}
              <Suspense fallback={null}>
                <RelatedPostsSection slug={slug} categories={post.categories} />
              </Suspense>

              {/* Comments */}
              <Comments term={`/blog/${slug}`} />
            </article>

            {/* Sidebar (TOC) */}
            {toc.length > 0 && (
              <aside className="hidden lg:block">
                <div className="sticky top-24">
                  <TableOfContents items={toc} />
                </div>
              </aside>
            )}
          </div>
        </div>
      </Container>
    </PageTransition>
  );
}
