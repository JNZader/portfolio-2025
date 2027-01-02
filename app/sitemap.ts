import type { MetadataRoute } from 'next';
import { mergeLocalAndSanityProjects } from '@/lib/data/projects';
import { logger } from '@/lib/monitoring/logger';
import { localizedUrl } from '@/lib/seo/locale-url';
import { convertSanityProject } from '@/lib/utils/project';
import { sanityFetch } from '@/sanity/lib/client';
import { postSitemapQuery, projectSummariesQuery } from '@/sanity/lib/queries';
import type { Post, Project } from '@/types/sanity';

const bilingualAlternates = (path: string) => {
  const es = localizedUrl(path, 'es');
  const en = localizedUrl(path, 'en');
  return {
    languages: {
      es,
      en,
      'x-default': es,
    },
  };
};

function toBilingualEntries(
  path: string,
  options: Pick<MetadataRoute.Sitemap[number], 'changeFrequency' | 'priority' | 'lastModified'>
): MetadataRoute.Sitemap {
  const alternates = bilingualAlternates(path);
  return [
    { url: localizedUrl(path, 'es'), ...options, alternates },
    { url: localizedUrl(path, 'en'), ...options, alternates },
  ];
}

function toProjectEntries(projects: Project[]): MetadataRoute.Sitemap {
  return mergeLocalAndSanityProjects(projects).flatMap((project) => {
    const id = convertSanityProject(project).id;
    return toBilingualEntries(`/proyectos/${id}`, {
      lastModified: new Date(project._updatedAt ?? project.publishedAt),
      changeFrequency: 'monthly',
      priority: 0.6,
    });
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Static pages: emit explicit `<url>` entries for both `es` and `en`
  // with reciprocal `hreflang` + `x-default` alternates.
  const staticPages: MetadataRoute.Sitemap = [
    ...toBilingualEntries('/', { changeFrequency: 'daily', priority: 1 }),
    ...toBilingualEntries('/proyectos', { changeFrequency: 'weekly', priority: 0.9 }),
    ...toBilingualEntries('/blog', { changeFrequency: 'daily', priority: 0.9 }),
    ...toBilingualEntries('/contacto', { changeFrequency: 'yearly', priority: 0.7 }),
    ...toBilingualEntries('/cv', { changeFrequency: 'monthly', priority: 0.8 }),
    ...toBilingualEntries('/privacy', { changeFrequency: 'yearly', priority: 0.3 }),
    ...toBilingualEntries('/data-request', { changeFrequency: 'yearly', priority: 0.3 }),
    ...toBilingualEntries('/newsletter', { changeFrequency: 'monthly', priority: 0.5 }),
  ];

  // Dynamic blog posts are currently monolingual Spanish in Sanity; emit their
  // canonical ES entry without advertising duplicate `/en/blog/[slug]` hreflang.
  const fetchBlogPages = async (): Promise<MetadataRoute.Sitemap> => {
    try {
      const posts = await sanityFetch<Pick<Post, 'slug' | '_updatedAt' | 'publishedAt'>[]>({
        query: postSitemapQuery,
        tags: ['post'],
        revalidate: 3600,
      });
      return posts.map((post) => ({
        url: localizedUrl(`/blog/${post.slug.current}`, 'es'),
        lastModified: new Date(post._updatedAt ?? post.publishedAt),
        changeFrequency: 'monthly',
        priority: 0.7,
      }));
    } catch (error) {
      logger.warn('Failed to fetch blog posts for sitemap', {
        service: 'sitemap',
        error: (error as Error).message,
      });
      return [];
    }
  };

  // Dynamic projects. Fall back to curated local case studies if Sanity fails.
  const fetchProjectPages = async (): Promise<MetadataRoute.Sitemap> => {
    try {
      const projects = await sanityFetch<Project[]>({
        query: projectSummariesQuery,
        tags: ['project'],
        revalidate: 3600,
      });
      return toProjectEntries(projects);
    } catch (error) {
      logger.warn('Failed to fetch projects for sitemap', {
        service: 'sitemap',
        error: (error as Error).message,
      });
      return toProjectEntries([]);
    }
  };

  const [blogResult, projectResult] = await Promise.allSettled([
    fetchBlogPages(),
    fetchProjectPages(),
  ]);

  const blogPages: MetadataRoute.Sitemap =
    blogResult.status === 'fulfilled' ? blogResult.value : [];
  const projectPages: MetadataRoute.Sitemap =
    projectResult.status === 'fulfilled' ? projectResult.value : [];

  return [...staticPages, ...blogPages, ...projectPages];
}
