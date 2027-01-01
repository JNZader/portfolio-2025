import { unstable_cache } from 'next/cache';
import {
  fetchFeaturedReposOrThrow,
  getRepoReadme,
  getReposByTopic,
  normalizeGitHubRepo,
} from './client';
import type { GitHubRepo, Project } from './types';

const README_CONCURRENCY = 4;

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

async function hydrateReposWithReadmes(repos: GitHubRepo[]): Promise<Project[]> {
  // Locale 'en' -> use README.md directly and skip the README.es.md 404 probe.
  const readmes = await mapWithConcurrency(repos, README_CONCURRENCY, (repo) =>
    getRepoReadme(repo.owner.login, repo.name, 'en').catch(() => null)
  );
  return repos.map((repo, index) => normalizeGitHubRepo(repo, readmes[index] ?? undefined));
}

const fetchCachedFeaturedProjects = unstable_cache(
  async (): Promise<Project[]> => {
    const repos = await fetchFeaturedReposOrThrow();
    return hydrateReposWithReadmes(repos);
  },
  ['github-featured-projects'],
  { revalidate: 3600, tags: ['github-projects'] }
);

/**
 * Featured projects from GitHub, cached for 1h without poisoning cache on
 * upstream errors (calls throw inside unstable_cache so stale entries survive).
 */
export async function getCachedFeaturedProjects(): Promise<Project[]> {
  return fetchCachedFeaturedProjects();
}

/**
 * Projects by GitHub topic, cached for 1h with bounded concurrent README fetches.
 */
export async function getCachedProjectsByTopic(topic: string): Promise<Project[]> {
  return unstable_cache(
    async () => {
      const repos = await getReposByTopic(topic);
      return hydrateReposWithReadmes(repos);
    },
    ['github-topic-projects', topic],
    { revalidate: 3600, tags: ['github-projects'] }
  )();
}

/**
 * Single repository README cached for 1h so project detail SSR/ISR doesn't
 * re-probe GitHub on unrelated re-renders.
 */
export async function getCachedRepoReadme(
  owner: string,
  repo: string,
  locale = 'es'
): Promise<string | null> {
  return unstable_cache(
    async () => getRepoReadme(owner, repo, locale),
    ['github-repo-readme', owner, repo, locale],
    { revalidate: 3600, tags: ['github-readme'] }
  )();
}
