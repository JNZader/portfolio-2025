import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/sanity/lib/client', () => ({ sanityFetch: vi.fn() }));
vi.mock('@/lib/data/projects', () => ({ mergeLocalAndSanityProjects: (projects: unknown[]) => projects }));
vi.mock('@/lib/utils/project', () => ({ convertSanityProject: (project: { _id: string }) => ({ id: project._id }) }));

import { sanityFetch } from '@/sanity/lib/client';

const sanityFetchMock = vi.mocked(sanityFetch);

beforeEach(() => {
  sanityFetchMock.mockResolvedValue([]);
});

describe('sitemap profile surface', () => {
  it('keeps Home and Projects while excluding legacy About URLs and fragments', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain('https://javierzader.com/');
    expect(urls).toContain('https://javierzader.com/proyectos');
    expect(urls.some((url) => url.includes('sobre-mi'))).toBe(false);
    expect(urls.some((url) => url.includes('#'))).toBe(false);
  });

  it('declares reciprocal Spanish/English entries with x-default, no /en/ trailing slash, and canonical ES blog posts', async () => {
    sanityFetchMock
      .mockResolvedValueOnce([
        {
          slug: { current: 'typed-metadata' },
          publishedAt: '2026-01-01T00:00:00.000Z',
        },
      ])
      .mockResolvedValueOnce([]);

    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    const homeEn = entries.find((entry) => entry.url === 'https://javierzader.com/en');
    const blogListing = entries.find((entry) => entry.url === 'https://javierzader.com/blog');
    const blogListingEn = entries.find((entry) => entry.url === 'https://javierzader.com/en/blog');
    const blogPost = entries.find(
      (entry) => entry.url === 'https://javierzader.com/blog/typed-metadata'
    );

    expect(homeEn).toBeDefined();
    expect(entries.some((entry) => entry.url.endsWith('/en/'))).toBe(false);
    expect(blogListingEn).toBeDefined();
    expect(blogListing?.alternates).toEqual({
      languages: {
        es: 'https://javierzader.com/blog',
        en: 'https://javierzader.com/en/blog',
        'x-default': 'https://javierzader.com/blog',
      },
    });
    expect(blogPost?.alternates).toBeUndefined();
  });
});
