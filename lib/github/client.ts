import { Octokit } from 'octokit';
import { logger } from '@/lib/monitoring/logger';
import { extractFirstImageFromReadme } from './readme-utils';
import type { GitHubRateLimit, GitHubRepo, Project } from './types';

function githubTimedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(4_000);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal;
  return fetch(input, { ...init, signal });
}

// Singleton pattern para reutilizar instancia
let octokitInstance: Octokit | null = null;

function getOctokit(): Octokit {
  octokitInstance ??= new Octokit({
    auth: process.env.GITHUB_TOKEN,
    userAgent: 'portfolio-next-app/1.0.0',
    timeZone: 'America/New_York',
    baseUrl: 'https://api.github.com',
    request: {
      fetch: githubTimedFetch,
    },
    retry: {
      retries: 1,
    },
    throttle: {
      onRateLimit: () => false,
      onSecondaryRateLimit: () => false,
    },
  });
  return octokitInstance;
}

/**
 * Obtener repos del usuario filtrados por topic
 */
export async function getReposByTopic(topic: string, username?: string): Promise<GitHubRepo[]> {
  const octokit = getOctokit();
  const user = username ?? process.env.NEXT_PUBLIC_GITHUB_USERNAME;

  if (!user) {
    logger.warn('GitHub username not configured', {
      service: 'github',
      action: 'getReposByTopic',
      fallback: 'empty_array',
    });
    return [];
  }

  try {
    const { data } = await octokit.rest.search.repos({
      q: `user:${user} topic:${topic}`,
      sort: 'updated',
      order: 'desc',
      per_page: 12,
    });

    return data.items as GitHubRepo[];
  } catch (error) {
    logger.error('Error fetching GitHub repos', error as Error, {
      service: 'github',
      action: 'getReposByTopic',
      topic,
    });
    return [];
  }
}

/**
 * Obtener repos destacados o propagar error de red/cuota (para cache ISR/unstable_cache
 * sin cachear un [] vacío durante errores transitorios).
 */
export async function fetchFeaturedReposOrThrow(username?: string): Promise<GitHubRepo[]> {
  const octokit = getOctokit();
  const user = username ?? process.env.NEXT_PUBLIC_GITHUB_USERNAME;

  if (!user) {
    logger.warn('GitHub username not configured', {
      service: 'github',
      action: 'getFeaturedRepos',
      fallback: 'empty_array',
    });
    return [];
  }

  const query = `user:${user}`;
  logger.debug('GitHub Search Query', { service: 'github', query });

  const { data } = await octokit.rest.search.repos({
    q: query,
    sort: 'updated',
    order: 'desc',
    // Use the API maximum so the topic filter below operates on the full
    // result set; with ~15 repos in the user's account the previous value
    // of 6 silently dropped projects (ghagga, repoforge) that did have the
    // "portfolio" topic but lived outside the most-recently-updated window.
    per_page: 100,
  });

  logger.info('GitHub repos fetched', {
    service: 'github',
    totalCount: data.total_count,
    returned: data.items.length,
  });

  // Excluir repos privados: un portfolio público no debe listar repos que el
  // visitante no puede abrir (enlaces rotos / 404 al clickear). El token del
  // sitio puede tener acceso a privados, así que este guard es defensivo.
  const publicRepos = data.items.filter((repo) => !repo.private);

  // Filtrar localmente por topics (más confiable que Search API)
  const filtered = publicRepos.filter(
    (repo) => repo.topics?.includes('portfolio') || repo.topics?.includes('featured')
  );

  logger.debug('Filtered repos by topics', {
    service: 'github',
    filteredCount: filtered.length,
  });

  return filtered.length > 0
    ? (filtered as GitHubRepo[])
    : (publicRepos.slice(0, 3) as GitHubRepo[]);
}

/**
 * Obtener repos destacados (con topic "portfolio" o "featured")
 */
export async function getFeaturedRepos(username?: string): Promise<GitHubRepo[]> {
  try {
    return await fetchFeaturedReposOrThrow(username);
  } catch (error) {
    logger.error('Error fetching featured repos', error as Error, {
      service: 'github',
      action: 'getFeaturedRepos',
    });
    return [];
  }
}

/**
 * Obtener un repo específico
 */
export async function getRepo(owner: string, repo: string): Promise<GitHubRepo | null> {
  const octokit = getOctokit();

  try {
    const { data } = await octokit.rest.repos.get({
      owner,
      repo,
    });

    return data as GitHubRepo;
  } catch (error) {
    logger.error('Error fetching repo', error as Error, {
      service: 'github',
      action: 'getRepo',
      owner,
      repo,
    });
    return null;
  }
}

/**
 * Obtener el README de un repositorio
 */
export async function getRepoReadme(
  owner: string,
  repo: string,
  locale = 'es'
): Promise<string | null> {
  const octokit = getOctokit();

  // Convención opt-in por repo: `README.md` es el canónico (inglés, el que ve
  // GitHub en la home del repo) y `README.{locale}.md` son las traducciones.
  // Para un locale no-canónico intentamos el archivo localizado; si no existe,
  // caemos al README por defecto (no es un error, el repo simplemente no lo tradujo).
  if (locale && locale !== 'en') {
    try {
      const { data } = await octokit.rest.repos.getContent({
        owner,
        repo,
        path: `README.${locale}.md`,
        mediaType: {
          format: 'raw',
        },
      });

      return data as unknown as string;
    } catch {
      // Sin README localizado → seguimos al README por defecto.
    }
  }

  try {
    const { data } = await octokit.rest.repos.getReadme({
      owner,
      repo,
      mediaType: {
        format: 'raw',
      },
    });

    // El contenido viene como string cuando usamos format: 'raw'
    return data as unknown as string;
  } catch (error) {
    logger.error('Error fetching README', error as Error, {
      service: 'github',
      action: 'getRepoReadme',
      owner,
      repo,
    });
    return null;
  }
}

/**
 * Obtener rate limit actual
 */
export async function getRateLimit(): Promise<GitHubRateLimit> {
  const octokit = getOctokit();

  try {
    const { data } = await octokit.rest.rateLimit.get();
    return data.rate;
  } catch (error) {
    logger.error('Error fetching rate limit', error as Error, {
      service: 'github',
      action: 'getRateLimit',
    });
    throw error;
  }
}

/**
 * Normalizar repo de GitHub a formato Project
 * @param repo - Repositorio de GitHub
 * @param readme - Contenido del README (opcional, para extraer imagen de preview)
 */
export function normalizeGitHubRepo(repo: GitHubRepo, readme?: string): Project {
  // Extract preview image from README if available
  let image: string | undefined;
  if (readme) {
    // Thread the repo's real default branch so relative README image paths
    // resolve on repos whose default branch isn't "main" (master, develop, …).
    image = extractFirstImageFromReadme(
      readme,
      repo.owner.login,
      repo.name,
      repo.default_branch ?? 'main'
    );
  }

  const topics = repo.topics ?? [];

  // Depurar las topics que se muestran como "tech":
  // - markers de curaduría (portfolio/featured) no son tecnología → fuera.
  // - el lenguaje ya se antepone aparte; si además existe como topic
  //   (p.ej. lang "Java" + topic "java") se duplicaría → fuera el topic.
  // Se filtra ANTES del slice para no gastar uno de los 4 slots visibles.
  const lang = repo.language;
  const displayTopics = topics.filter((topic) => {
    const t = topic.toLowerCase();
    return t !== 'portfolio' && t !== 'featured' && t !== lang?.toLowerCase();
  });

  return {
    id: `github-${repo.id}`,
    title: repo.name,
    description: repo.description ?? 'Sin descripción',
    image,
    url: repo.html_url,
    github: repo.html_url,
    demo: repo.homepage ?? undefined,
    tech: lang ? [lang, ...displayTopics.slice(0, 4)] : displayTopics.slice(0, 5),
    stars: repo.stargazers_count,
    source: 'github',
  };
}
