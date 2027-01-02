import { act, render, waitFor } from '@/__tests__/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MermaidDiagram } from '@/components/markdown/MermaidDiagram';

const initializeMock = vi.fn();
const renderMock = vi.fn();

vi.mock('mermaid', () => ({
  default: {
    initialize: initializeMock,
    render: renderMock,
  },
}));

describe('MermaidDiagram theme reactivity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.classList.remove('dark');
    renderMock.mockImplementation(async (id: string) => ({
      svg: `<svg id="${id}"><text>Diagram</text></svg>`,
    }));
  });

  afterEach(() => {
    document.documentElement.classList.remove('dark');
  });

  it('uses default theme in light mode even when OS prefers dark, and re-renders on .dark class toggle', async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const { container } = render(<MermaidDiagram chart="flowchart LR\n  A --> B" />);

    await waitFor(() => {
      expect(initializeMock).toHaveBeenCalledWith(
        expect.objectContaining({ theme: 'default' })
      );
    });
    expect(container.querySelector('svg')?.getAttribute('id')).toContain('-light');

    await act(async () => {
      document.documentElement.classList.add('dark');
    });

    await waitFor(() => {
      expect(initializeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          theme: 'base',
          themeVariables: expect.objectContaining({ darkMode: true }),
        })
      );
    });
    expect(container.querySelector('svg')?.getAttribute('id')).toContain('-dark');
  });
});
