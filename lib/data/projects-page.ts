import { mergeLocalAndSanityProjects } from '@/lib/data/projects';
import type { ProjectSummary } from '@/lib/github/types';
import { logger } from '@/lib/monitoring/logger';
import { convertSanityProject, toProjectSummary } from '@/lib/utils/project';
import type { Project as SanityProject } from '@/types/sanity';

/**
 * Proyectos curados (Sanity) con fallback a los case studies locales.
 * Proyecta resúmenes sin `body` y revalida cada 1h para alinear con /proyectos.
 */
export async function getSanityProjects(locale: string): Promise<ProjectSummary[]> {
  try {
    const [{ sanityFetch }, { projectSummariesQuery }] = await Promise.all([
      import('@/sanity/lib/client'),
      import('@/sanity/lib/queries'),
    ]);
    const remoteProjects = await sanityFetch<SanityProject[]>({
      query: projectSummariesQuery,
      tags: ['project'],
      revalidate: 3600,
    });
    return mergeLocalAndSanityProjects(remoteProjects).map((p) =>
      toProjectSummary(convertSanityProject(p, locale))
    );
  } catch (error) {
    logger.error('Failed to fetch Sanity projects', error as Error, {
      service: 'projects',
      path: '/proyectos',
    });
    return mergeLocalAndSanityProjects([]).map((p) =>
      toProjectSummary(convertSanityProject(p, locale))
    );
  }
}
