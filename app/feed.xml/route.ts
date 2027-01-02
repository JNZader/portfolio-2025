import { SITE_URL } from '@/lib/config/site-config';
import { logger } from '@/lib/monitoring/logger';
import { sanityFetch } from '@/sanity/lib/client';
import { urlForImage } from '@/sanity/lib/image';
import { postsQuery } from '@/sanity/lib/queries';
import type { Post } from '@/types/sanity';

const AUTHOR_NAME = 'Javier Zader';

/**
 * RSS Feed para el blog
 * Endpoint: /feed.xml
 */
export async function GET() {
  try {
    // Obtener todos los posts publicados
    const posts = await sanityFetch<Post[]>({
      query: postsQuery,
      tags: ['post'],
      revalidate: 3600,
    });

    // Generar RSS XML
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
     xmlns:atom="http://www.w3.org/2005/Atom"
     xmlns:content="http://purl.org/rss/1.0/modules/content/"
     xmlns:dc="http://purl.org/dc/elements/1.1/"
     xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${AUTHOR_NAME} - Blog de Desarrollo Web</title>
    <link>${SITE_URL}/blog</link>
    <description>Artículos sobre desarrollo web, Java, Spring Boot, React, Next.js y arquitecturas modernas</description>
    <language>es-AR</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>
    <image>
      <url>${SITE_URL}/apple-icon.png</url>
      <title>${AUTHOR_NAME} - Blog</title>
      <link>${SITE_URL}</link>
    </image>
${posts
  .map((post) => {
    const postUrl = `${SITE_URL}/blog/${post.slug.current}`;
    const imageUrl = post.mainImage ? (urlForImage(post.mainImage)?.width(1200).url() ?? '') : '';

    return `    <item>
      <title><![CDATA[${escapeCdata(post.title)}]]></title>
      <link>${escapeXml(postUrl)}</link>
      <guid isPermaLink="true">${escapeXml(postUrl)}</guid>
      <description><![CDATA[${escapeCdata(post.excerpt)}]]></description>
      <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>
      <dc:creator><![CDATA[${escapeCdata(post.author?.name ?? AUTHOR_NAME)}]]></dc:creator>
${post.categories?.map((cat) => `      <category>${escapeXml(cat.title)}</category>`).join('\n') ?? ''}
${imageUrl ? `      <media:content url="${escapeXml(imageUrl)}" medium="image"/>` : ''}
${post.readingTime ? `      <content:encoded><![CDATA[<p>Tiempo de lectura: ${post.readingTime} min</p><p>${escapeCdata(post.excerpt)}</p>]]></content:encoded>` : ''}
    </item>`;
  })
  .join('\n')}
  </channel>
</rss>`;

    return new Response(rss, {
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=7200, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    logger.error('Error generating RSS feed', error as Error, {
      path: '/feed.xml',
    });
    return new Response('RSS feed temporalmente no disponible', {
      status: 503,
      headers: { 'Retry-After': '300' },
    });
  }
}

/**
 * Escapa caracteres especiales para XML (uso en contenido de texto plano,
 * FUERA de bloques CDATA — p. ej. <category>).
 */
function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Prepara texto para insertarlo DENTRO de un bloque `<![CDATA[...]]>`. El
 * contenido de un CDATA es texto crudo — no se escapan entidades HTML (eso
 * sería doble-encoding, ya que el parser XML no vuelve a interpretar
 * entidades dentro de CDATA). Lo único que hay que neutralizar es una
 * secuencia literal `]]>`, que cerraría el bloque antes de tiempo.
 */
function escapeCdata(text: string): string {
  return text.replaceAll(']]>', ']]]]><![CDATA[>');
}
