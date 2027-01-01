import { fireEvent, waitFor } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@/__tests__/test-utils';
import { PostCard } from '@/components/blog/PostCard';
import { FeaturedProjectCard } from '@/components/projects/FeaturedProjectCard';
import ProjectCard from '@/components/projects/ProjectCard';
import type { Project } from '@/lib/github/types';
import type { Post } from '@/types/sanity';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    children: ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const PROJECT: Project = {
  id: 'api-platform',
  title: 'API Platform',
  description: 'Backend platform with a documented delivery pipeline.',
  url: '/proyectos/api-platform',
  github: 'https://github.com/example/api-platform',
  demo: 'https://example.com/api-platform',
  tech: ['TypeScript', 'PostgreSQL', 'Docker'],
  source: 'sanity',
};

describe('project card visual UX', () => {
  it('renders a deterministic project visual with real project data when no image exists', () => {
    const { container } = render(<ProjectCard project={PROJECT} />);

    expect(screen.queryByText('Sin imagen')).not.toBeInTheDocument();
    expect(container.querySelector('[data-project-visual]')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /repositorio de API Platform/i })).toHaveClass('size-11');
    expect(screen.getByRole('link', { name: /demo de API Platform/i })).toHaveClass('size-11');
  });

  it('preserves the localized detail action and separate action layer', () => {
    const { container } = render(<ProjectCard project={PROJECT} />);

    const detail = screen.getByRole('link', { name: /ver detalles/i });
    expect(detail).toHaveAttribute('href', '/proyectos/api-platform');
    expect(detail.closest('h3')).toBeNull();
    expect(container.querySelectorAll('h3 a')).toHaveLength(1);
  });

  it('renders the translated private case study badge when flagged', () => {
    render(<ProjectCard project={{ ...PROJECT, privateCaseStudy: true }} />);

    expect(screen.getByText('Caso de Estudio Privado')).toBeInTheDocument();
    expect(screen.queryByText('Private Case Study')).not.toBeInTheDocument();
  });

  it('removes Card vertical padding and renders display headings across cards', () => {
    const { container } = render(
      <>
        <ProjectCard project={{ ...PROJECT, image: '/images/logo.svg' }} />
        <FeaturedProjectCard
          project={{ ...PROJECT, image: '/images/logo.svg' }}
          badgeCuratedLabel="Curado"
          sourceGithubLabel="GitHub"
          viewDetailsLabel="Ver detalles"
        />
      </>
    );

    const cards = container.querySelectorAll('[data-slot="card"]');
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card).toHaveClass('py-0', 'gap-0');
    }

    const headings = screen.getAllByRole('heading', { level: 3 });
    for (const heading of headings) {
      expect(heading).toHaveClass('text-display');
    }

    const images = container.querySelectorAll('img');
    for (const img of images) {
      expect(img).toHaveClass('object-contain', 'p-6');
    }
  });

  it('falls back to ProjectVisual when a project image fails to load', () => {
    const { container } = render(
      <ProjectCard project={{ ...PROJECT, image: 'https://broken.example/cover.png' }} />
    );

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    if (img) fireEvent.error(img);

    expect(screen.getByTestId('project-visual-fallback')).toBeInTheDocument();
  });

  it('keeps line-clamp paragraphs separate from flex-1 so multi-line text is never half-clipped', () => {
    render(
      <>
        <ProjectCard project={PROJECT} />
        <FeaturedProjectCard
          project={{ ...PROJECT, id: 'featured-demo', title: 'Featured Demo' }}
          badgeCuratedLabel="Curado"
          sourceGithubLabel="GitHub"
          viewDetailsLabel="Ver detalles"
        />
      </>
    );

    const descriptions = screen.getAllByText(PROJECT.description);
    expect(descriptions).toHaveLength(2);
    for (const p of descriptions) {
      expect(p).not.toHaveClass('flex-1');
      expect(p.parentElement).toHaveClass('flex-1');
    }
  });

  it('switches portrait screenshots to object-contain on load', async () => {
    const { container } = render(
      <ProjectCard project={{ ...PROJECT, image: 'https://img.example/mobile.png' }} />
    );

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    if (img) {
      Object.defineProperty(img, 'naturalWidth', { value: 380, configurable: true });
      Object.defineProperty(img, 'naturalHeight', { value: 918, configurable: true });
      Object.defineProperty(img, 'decode', {
        value: vi.fn().mockResolvedValue(undefined),
        configurable: true,
      });
      fireEvent.load(img);
    }

    await waitFor(() => {
      expect(img).toHaveClass('object-contain', 'p-3');
    });
  });

  it('uses high-contrast foreground text on PostCard category badges', () => {
    const post = {
      _id: 'post-1',
      title: 'Post de prueba',
      slug: { current: 'post-de-prueba' },
      excerpt: 'Extracto de prueba',
      mainImage: undefined,
      categories: [
        { _id: 'cat-1', title: 'Portfolio', slug: { current: 'portfolio' }, color: '#6366f1' },
      ],
      publishedAt: '2026-01-15T00:00:00Z',
      featured: false,
    } as unknown as Post;

    render(<PostCard post={post} />);

    const badge = screen.getByText('Portfolio').closest('[data-slot="badge"]');
    expect(badge).not.toBeNull();
    expect(badge).toHaveClass('text-foreground', 'bg-secondary');
    expect(badge).not.toHaveStyle({ color: '#6366f1' });
  });
});
