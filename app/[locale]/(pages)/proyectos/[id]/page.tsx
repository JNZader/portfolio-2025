import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import type { CreativeWork, SoftwareSourceCode, WithContext } from 'schema-dts';
import { PageTransition } from '@/components/page-transition';
import { ProjectDetail } from '@/components/projects/ProjectDetail';
import { SITE_URL } from '@/lib/config/site-config';
import { mergeLocalAndSanityProjects } from '@/lib/data/projects';
import { getCachedFeaturedProjects, getCachedRepoReadme } from '@/lib/github/queries';
import type { Project } from '@/lib/github/types';
import { logger } from '@/lib/monitoring/logger';
import { localeAlternates } from '@/lib/seo/alternates';
import { localizedPath, localizedUrl } from '@/lib/seo/locale-url';
import { ogLocaleFields } from '@/lib/seo/metadata';
import { generateBreadcrumbSchema } from '@/lib/seo/schema';
import { convertSanityProject } from '@/lib/utils/project';
import { sanityFetch } from '@/sanity/lib/client';
import { projectSummariesQuery, projectsQuery } from '@/sanity/lib/queries';
import type { Project as SanityProject } from '@/types/sanity';

interface ProjectPageProps {
  params: Promise<{
    locale: string;
    id: string;
  }>;
}

// ISR: Revalidar cada 1 hora
export const revalidate = 3600;

const getCuratedProjects = cache(async (locale = 'es'): Promise<Project[]> => {
  try {
    const remoteProjects = await sanityFetch<SanityProject[]>({
      query: projectsQuery,
      tags: ['project'],
      revalidate: 3600,
    });
    return mergeLocalAndSanityProjects(remoteProjects).map((p) => convertSanityProject(p, locale));
  } catch (error) {
    logger.error('Failed to fetch Sanity projects', error as Error, {
      service: 'projects',
      path: '/proyectos/[id]',
    });
    return mergeLocalAndSanityProjects([]).map((p) => convertSanityProject(p, locale));
  }
});

const getProjectById = cache(async (id: string, locale = 'es'): Promise<Project | undefined> => {
  const curated = await getCuratedProjects(locale);
  const curatedMatch = curated.find((p) => p.id === id);
  if (curatedMatch) {
    return curatedMatch;
  }

  try {
    const githubProjects = await getCachedFeaturedProjects();
    return githubProjects.find((p) => p.id === id);
  } catch (error) {
    logger.error('Failed to fetch GitHub projects', error as Error, {
      service: 'projects',
      path: '/proyectos/[id]',
    });
    return undefined;
  }
});

/**
 * Pre-render the curated/Sanity project detail pages at build time (SSG),
 * mirroring the blog. Eliminates the serverless cold start on a cold first
 * visit. GitHub-only projects aren't pre-rendered here (avoids hitting the
 * GitHub API on every build); they fall back to on-demand ISR via the default
 * dynamicParams behaviour and the `revalidate` above.
 */
export async function generateStaticParams() {
  // Skip static generation in CI with dummy credentials
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  if (!projectId || projectId === 'dummy-project-id') {
    return [];
  }

  try {
    const projects = await sanityFetch<SanityProject[]>({
      query: projectSummariesQuery,
      tags: ['project'],
      revalidate: 3600,
    });

    return mergeLocalAndSanityProjects(projects)
      .map((p) => convertSanityProject(p))
      .map((project) => ({ id: project.id }));
  } catch (error) {
    logger.warn('Failed to fetch project ids for static generation', {
      service: 'projects',
      path: '/proyectos/[id]',
      error: (error as Error).message,
    });
    return [];
  }
}

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: 'ProjectDetail' });
  const project = await getProjectById(id, locale);

  if (!project) {
    return {
      title: t('notFound'),
    };
  }

  return {
    title: project.title,
    description: project.description,
    alternates: await localeAlternates(`/proyectos/${id}`),
    openGraph: {
      title: project.title,
      description: project.description,
      url: localizedPath(`/proyectos/${id}`, locale),
      type: 'article',
      ...ogLocaleFields(locale),
      ...(project.image && {
        images: [
          {
            url: project.image,
            width: 1200,
            height: 630,
            alt: project.title,
          },
        ],
      }),
    },
  };
}

export default async function ProjectPage({ params }: Readonly<ProjectPageProps>) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ProjectDetail');
  const tMarkdown = await getTranslations('MarkdownContent');
  const project = await getProjectById(id, locale);

  if (!project) {
    notFound();
  }

  const body = locale === 'en' ? (project.bodyEn ?? project.body) : project.body;

  // Obtener README si es un proyecto de GitHub
  let readme: string | null = null;
  let repoInfo: { owner: string; repo: string } | undefined;
  if (project.source === 'github' && project.github) {
    // Extraer owner y repo de la URL de GitHub usando RegExp.exec()
    const githubUrlRegex = /github\.com\/([^/]+)\/([^/]+)/;
    const match = githubUrlRegex.exec(project.github);
    if (match) {
      const [, owner, repo] = match;
      repoInfo = { owner, repo };
      readme = await getCachedRepoReadme(owner, repo, locale);
    }
  }

  const hasLinks = Boolean(project.demo || project.github);

  // Structured data: SoftwareSourceCode when a repo exists, CreativeWork otherwise.
  const projectUrl = localizedUrl(`/proyectos/${project.id}`, locale);
  const author = {
    '@type': 'Person' as const,
    name: 'Javier Zader',
    url: SITE_URL,
  };
  const projectSchema: WithContext<SoftwareSourceCode | CreativeWork> = project.github
    ? {
        '@context': 'https://schema.org',
        '@type': 'SoftwareSourceCode',
        name: project.title,
        description: project.description,
        url: projectUrl,
        codeRepository: project.github,
        ...(project.demo ? { sameAs: project.demo } : {}),
        programmingLanguage: project.tech,
        keywords: project.tech.join(', '),
        author,
        ...(project.publishedAt ? { datePublished: project.publishedAt } : {}),
        image: project.image,
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'CreativeWork',
        name: project.title,
        description: project.description,
        url: projectUrl,
        ...(project.demo ? { sameAs: project.demo } : {}),
        keywords: project.tech.join(', '),
        author,
        ...(project.publishedAt ? { datePublished: project.publishedAt } : {}),
        image: project.image,
      };

  const breadcrumbSchema = generateBreadcrumbSchema(
    [
      { name: t('breadcrumbHome'), url: '/' },
      { name: t('breadcrumbProjects'), url: '/proyectos' },
      { name: project.title, url: `/proyectos/${project.id}` },
    ],
    locale
  );

  return (
    <PageTransition>
      <ProjectDetail
        project={project}
        locale={locale}
        t={t}
        tMarkdown={tMarkdown}
        body={body}
        readme={readme}
        repoInfo={repoInfo}
        hasLinks={hasLinks}
        projectSchema={projectSchema}
        breadcrumbSchema={breadcrumbSchema}
      />
    </PageTransition>
  );
}
