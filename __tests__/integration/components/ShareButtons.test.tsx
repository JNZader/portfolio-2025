import { act, fireEvent, render, screen } from '@/__tests__/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShareButtons } from '@/components/blog/ShareButtons';

describe('ShareButtons', () => {
  const url = 'https://www.javierzader.com/blog/test-post';

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    vi.spyOn(globalThis, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders X, LinkedIn, Facebook, and Copy link buttons', () => {
    render(<ShareButtons url={url} />);

    expect(screen.getByRole('button', { name: 'Compartir en X' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Compartir en LinkedIn' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Compartir en Facebook' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copiar enlace' })).toBeInTheDocument();
  });

  it('opens X share intent on click', () => {
    render(<ShareButtons url={url} />);

    fireEvent.click(screen.getByRole('button', { name: 'Compartir en X' }));

    expect(globalThis.open).toHaveBeenCalledWith(
      `https://x.com/intent/tweet?url=${encodeURIComponent(url)}`,
      '_blank',
      'width=600,height=400,resizable=yes'
    );
  });

  it('copies the URL and shows confirmation feedback', async () => {
    render(<ShareButtons url={url} />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }));
    });

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(url);
    expect(screen.getByRole('button', { name: 'Enlace copiado' })).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByRole('button', { name: 'Copiar enlace' })).toBeInTheDocument();
  });
});
