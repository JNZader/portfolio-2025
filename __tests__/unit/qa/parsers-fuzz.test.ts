import { describe, expect, it } from 'vitest';
import { createThinkStreamFilter } from '@/lib/qa/local/assistant-text';
import {
  filterUngroundedLinks,
  type GroundedSource,
  parseMarkdownLinkAt,
} from '@/lib/qa/local/links';
import {
  INITIAL_LOCAL_SESSION,
  type LocalEvent,
  reduceLocalSession,
} from '@/lib/qa/local/session';
import { parseUnsubscribeToken } from '@/lib/security/tokens';

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789[]():/._?=&-#<> \n';

function randomText(rng: () => number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[Math.floor(rng() * ALPHABET.length)];
  }
  return out;
}

const CHUNKS: GroundedSource[] = [
  {
    href: '/proyectos/apigen',
    title: 'APiGen',
    heading: null,
    citation: 'APiGen',
    text: 'Repo https://github.com/JNZader/apigen y ruta /cv.',
  },
];

describe('Deterministic property/fuzz checks for parsers & state machines', () => {
  it('filterUngroundedLinks never retains javascript:/data:/vbscript: schemes across seeded fuzz inputs', () => {
    const rng = createRng(0xdecafbad);
    const hazards = [
      'javascript:alert(1)',
      'data:text/html,<script>',
      'vbscript:msgbox(1)',
      'https://evil.example/phish',
      '//evil.example/rel',
      '[x](/proyectos/apigen)',
    ];

    for (let i = 0; i < 60; i++) {
      const hazard = hazards[i % hazards.length];
      const label = randomText(rng, 30).replaceAll('[', '').replaceAll(']', '') || 'link';
      const noise = `[${label}](${hazard}) ${randomText(rng, 80)}`;
      const started = performance.now();
      const cleaned = filterUngroundedLinks(noise, CHUNKS);
      expect(performance.now() - started).toBeLessThan(25);
      expect(cleaned.toLowerCase()).not.toContain('javascript:');
      expect(cleaned.toLowerCase()).not.toContain('data:');
      expect(cleaned.toLowerCase()).not.toContain('vbscript:');
      expect(cleaned).not.toContain('evil.example');
    }
  });

  it('parseMarkdownLinkAt handles arbitrary offsets without crashing or regressing', () => {
    const rng = createRng(0x12345678);
    for (let i = 0; i < 50; i++) {
      const sample = randomText(rng, 120);
      for (let idx = 0; idx < sample.length; idx += 7) {
        const parsed = parseMarkdownLinkAt(sample, idx);
        if (parsed) {
          expect(parsed.endIndex).toBeGreaterThan(idx);
          expect(parsed.endIndex).toBeLessThanOrEqual(sample.length);
        }
      }
    }
  });

  it('createThinkStreamFilter never leaks closed <think> segments across arbitrary chunk splits', () => {
    const rng = createRng(0x9e3779b9);
    for (let i = 0; i < 40; i++) {
      const secret = `secret_${i}_${randomText(rng, 12).replaceAll('<', '').replaceAll('>', '')}`;
      const visible = `visible_${i}_${randomText(rng, 12).replaceAll('<', '').replaceAll('>', '')}`;
      const full = `<think>${secret}</think>${visible}`;

      const filter = createThinkStreamFilter();
      let output = '';
      let cursor = 0;
      while (cursor < full.length) {
        const step = 1 + Math.floor(rng() * 5);
        output += filter.push(full.slice(cursor, cursor + step));
        cursor += step;
      }
      output += filter.flush();

      expect(output).toBe(visible);
      expect(output).not.toContain(secret);
    }
  });

  it('parseUnsubscribeToken only accepts strictly formed id.64hex pairs', () => {
    const rng = createRng(0xabcdef01);
    for (let i = 0; i < 60; i++) {
      const candidate = randomText(rng, 40);
      expect(parseUnsubscribeToken(candidate)).toBeNull();
    }
    const valid = `sub_1.${'a'.repeat(64)}`;
    expect(parseUnsubscribeToken(valid)).toEqual({ subscriberId: 'sub_1', mac: 'a'.repeat(64) });
  });

  it('reduceLocalSession never crashes under arbitrary event sequences and always has a valid phase', () => {
    const rng = createRng(0x55aa55aa);
    const events: LocalEvent[] = [
      { type: 'toggle-on' },
      { type: 'toggle-off' },
      {
        type: 'probe-ready',
        device: 'webgpu',
        dtype: 'q4f16',
        downloadLabel: '~1 GB',
        cached: false,
      },
      { type: 'probe-ready', device: 'wasm', dtype: 'q4', downloadLabel: '~200 MB', cached: true },
      { type: 'probe-unsupported' },
      { type: 'confirm' },
      { type: 'progress', progress: 42 },
      { type: 'ready' },
      { type: 'load-error' },
      { type: 'generation-error' },
    ];

    const validPhases = new Set(['off', 'probing', 'confirm', 'loading', 'ready']);
    let state = INITIAL_LOCAL_SESSION;
    for (let i = 0; i < 150; i++) {
      const ev = events[Math.floor(rng() * events.length)];
      state = reduceLocalSession(state, ev);
      expect(validPhases.has(state.phase)).toBe(true);
    }
  });
});
