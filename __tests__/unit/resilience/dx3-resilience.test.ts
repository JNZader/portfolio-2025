import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractFirstImageFromReadme } from '@/lib/github/readme-utils';
import type { Project } from '@/lib/github/types';
import { toProjectSummary } from '@/lib/utils/project';

describe('DX-3 payload pruning & README extraction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('toProjectSummary strips heavy body, bodyEn, and readme fields', () => {
    const full = {
      id: 'apigen',
      title: 'APiGen',
      description: 'Generator',
      url: 'https://github.com/JNZader/apigen',
      tech: ['Java'],
      source: 'sanity',
      body: [{ _type: 'block', children: [{ _type: 'span', text: 'ES body' }] }],
      bodyEn: [{ _type: 'block', children: [{ _type: 'span', text: 'EN body' }] }],
      readme: '# README',
    } as unknown as Project;

    const summary = toProjectSummary(full);
    expect(summary.id).toBe('apigen');
    expect('body' in summary).toBe(false);
    expect('bodyEn' in summary).toBe(false);
    expect('readme' in summary).toBe(false);
  });

  it('extractFirstImageFromReadme extracts HTML <img> without catastrophic backtracking', () => {
    const adversarialPadding = ' data-attr="x"'.repeat(300);
    const md = `<img src="docs/arch.png" alt="Diagrama">${adversarialPadding}`;
    const start = performance.now();
    const img = extractFirstImageFromReadme(md, 'JNZader', 'portfolio', 'main');
    const elapsed = performance.now() - start;

    expect(img).toBe('https://raw.githubusercontent.com/JNZader/portfolio/main/docs/arch.png');
    expect(elapsed).toBeLessThan(50);

    const imgWithAltFirst = extractFirstImageFromReadme(
      '<img alt="Preview" src="./preview.webp" width="800" />',
      'JNZader',
      'portfolio',
      'main'
    );
    expect(imgWithAltFirst).toBe(
      'https://raw.githubusercontent.com/JNZader/portfolio/main/preview.webp'
    );
  });

  it('sanityFetch configures bounded client timeout, maxRetries=1, and custom revalidate', async () => {
    const createClientMock = vi.fn(() => ({
      fetch: vi.fn().mockResolvedValue([]),
    }));
    vi.doMock('@sanity/client', () => ({ createClient: createClientMock }));
    vi.doMock('@/sanity/env', () => ({
      apiVersion: '2024-01-01',
      dataset: 'production',
      isSanityConfigured: true,
      projectId: 'proj',
      readToken: '',
    }));

    const { client, sanityFetch } = await import('@/sanity/lib/client');
    expect(createClientMock).toHaveBeenCalledWith(
      expect.objectContaining({
        timeout: 4500,
        maxRetries: 1,
      })
    );

    await sanityFetch({ query: '*[_type=="project"]', revalidate: 3600, tags: ['project'] });
    const fetchMock = (client as unknown as { fetch: ReturnType<typeof vi.fn> }).fetch;
    expect(fetchMock).toHaveBeenCalledWith('*[_type=="project"]', {}, {
      next: { revalidate: 3600, tags: ['project'] },
    });
  });

  it('getFeaturedRepos passes an AbortSignal timeout to fetch', async () => {
    let seenSignal: AbortSignal | undefined;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      seenSignal = init?.signal ?? undefined;
      return new Response(JSON.stringify({ total_count: 0, incomplete_results: false, items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const { getFeaturedRepos } = await import('@/lib/github/client');
    const repos = await getFeaturedRepos('JNZader');

    expect(repos).toEqual([]);
    expect(fetchSpy).toHaveBeenCalled();
    expect(seenSignal).toBeInstanceOf(AbortSignal);
  });
});
