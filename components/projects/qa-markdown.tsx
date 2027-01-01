import type { ReactNode } from 'react';
import { QA_GREETING, QA_NO_EVIDENCE, QA_UNAVAILABLE } from '@/lib/qa/retrieve';

export interface QaSource {
  title: string;
  href: string;
  citation: string;
}

export function safeHref(href: string): string | null {
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  try {
    const url = new URL(href);
    if (url.protocol === 'http:' || url.protocol === 'https:') return href;
  } catch {
    return null;
  }
  return null;
}

function isQaSource(value: unknown): value is QaSource {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.title === 'string' &&
    typeof record.href === 'string' &&
    typeof record.citation === 'string'
  );
}

export function sourcesFromParts(parts: readonly { type: string; data?: unknown }[]): QaSource[] {
  const sources: QaSource[] = [];
  for (const part of parts) {
    if (part.type !== 'data-qa-sources' || !part.data || typeof part.data !== 'object') continue;
    const raw = (part.data as { sources?: unknown }).sources;
    if (!Array.isArray(raw)) continue;
    for (const entry of raw) {
      if (isQaSource(entry)) sources.push(entry);
    }
  }
  return sources;
}

export function messageText(parts: readonly { type: string; text?: string }[]): string {
  return parts
    .filter((part) => part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text ?? '')
    .join('');
}

function bareHrefLabel(href: string): string {
  return href.split('/').findLast(Boolean) ?? href;
}

interface InlineMatch {
  node: ReactNode;
  nextIndex: number;
}

function matchLinkOrBareBracket(text: string, at: number, key: number): InlineMatch | null {
  const closeBracket = text.indexOf(']', at + 1);
  if (closeBracket <= at + 1) return null;

  const inside = text.slice(at + 1, closeBracket);

  if (text.charAt(closeBracket + 1) === '(') {
    const closeParen = text.indexOf(')', closeBracket + 2);
    if (closeParen > closeBracket + 2) {
      const target = text.slice(closeBracket + 2, closeParen);
      if (!/\s/.test(target)) {
        const href = safeHref(target);
        const raw = text.slice(at, closeParen + 1);
        return {
          node: href ? (
            <a key={key} href={href} className="text-primary underline underline-offset-2">
              {inside}
            </a>
          ) : (
            raw
          ),
          nextIndex: closeParen + 1,
        };
      }
    }
  }

  if (inside.startsWith('/') && !/\s/.test(inside)) {
    const href = safeHref(inside);
    return {
      node: href ? (
        <a key={key} href={href} className="text-primary underline underline-offset-2">
          {bareHrefLabel(inside)}
        </a>
      ) : (
        text.slice(at, closeBracket + 1)
      ),
      nextIndex: closeBracket + 1,
    };
  }

  return null;
}

function matchAsteriskEmphasis(text: string, at: number, key: number): InlineMatch | null {
  if (text.charAt(at + 1) === '*') {
    const close = text.indexOf('**', at + 2);
    if (close > at + 2) {
      return { node: <strong key={key}>{text.slice(at + 2, close)}</strong>, nextIndex: close + 2 };
    }
    return null;
  }

  const nextChar = text.charAt(at + 1);
  if (!nextChar || /\s/.test(nextChar)) return null;
  const close = text.indexOf('*', at + 1);
  if (close > at + 1) {
    return { node: <em key={key}>{text.slice(at + 1, close)}</em>, nextIndex: close + 1 };
  }
  return null;
}

function matchInlineCode(text: string, at: number, key: number): InlineMatch | null {
  const close = text.indexOf('`', at + 1);
  if (close <= at + 1) return null;
  return {
    node: (
      <code key={key} className="font-mono text-[0.9em]">
        {text.slice(at + 1, close)}
      </code>
    ),
    nextIndex: close + 1,
  };
}

function findNextMarker(text: string, from: number): number {
  let nearest = text.length;
  for (const ch of ['[', '*', '`']) {
    const idx = text.indexOf(ch, from);
    if (idx !== -1 && idx < nearest) nearest = idx;
  }
  return nearest;
}

export function inlineCopy(text: string): ReactNode {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  while (cursor < text.length) {
    const marker = findNextMarker(text, cursor);
    if (marker > cursor) {
      nodes.push(text.slice(cursor, marker));
      cursor = marker;
    }
    if (cursor >= text.length) break;

    const ch = text.charAt(cursor);
    let matched: InlineMatch | null = null;
    if (ch === '[') matched = matchLinkOrBareBracket(text, cursor, key);
    else if (ch === '*') matched = matchAsteriskEmphasis(text, cursor, key);
    else if (ch === '`') matched = matchInlineCode(text, cursor, key);

    if (matched) {
      nodes.push(matched.node);
      key += 1;
      cursor = matched.nextIndex;
    } else {
      nodes.push(ch);
      cursor += 1;
    }
  }

  return nodes;
}

function isOrderedListLine(line: string): boolean {
  let digits = 0;
  while (digits < line.length && line.charAt(digits) >= '0' && line.charAt(digits) <= '9') {
    digits += 1;
  }
  return digits > 0 && line.charAt(digits) === '.' && line.charAt(digits + 1) === ' ';
}

function stripOrderedPrefix(line: string): string {
  const dot = line.indexOf('.');
  return dot >= 0 ? line.slice(dot + 2) : line;
}

function isBulletLine(line: string): boolean {
  return line.startsWith('*') || line.startsWith('-');
}

function collectWhile(
  lines: readonly string[],
  start: number,
  predicate: (line: string) => boolean
): { items: string[]; nextIndex: number } {
  const items: string[] = [];
  let index = start;
  while (index < lines.length && predicate(lines[index] ?? '')) {
    items.push(lines[index] ?? '');
    index += 1;
  }
  return { items, nextIndex: index };
}

export function assistantCopy(
  text: string,
  refusedLabel: string,
  helloLabel: string,
  unavailableLabel: string
): ReactNode {
  if (text === QA_NO_EVIDENCE) return refusedLabel;
  if (text === QA_GREETING) return helloLabel;
  if (text === QA_UNAVAILABLE) return unavailableLabel;

  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  let blockKey = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (isBulletLine(line)) {
      const { items, nextIndex } = collectWhile(lines, index, isBulletLine);
      blocks.push(
        <ul key={blockKey} className="list-disc space-y-1 pl-5">
          {items.map((item) => {
            const content = item.slice(1).trimStart();
            return <li key={`${blockKey}-${content}`}>{inlineCopy(content)}</li>;
          })}
        </ul>
      );
      index = nextIndex;
    } else if (isOrderedListLine(line)) {
      const { items, nextIndex } = collectWhile(lines, index, isOrderedListLine);
      blocks.push(
        <ol key={blockKey} className="list-decimal space-y-1 pl-5">
          {items.map((item) => {
            const content = stripOrderedPrefix(item);
            return <li key={`${blockKey}-${content}`}>{inlineCopy(content)}</li>;
          })}
        </ol>
      );
      index = nextIndex;
    } else {
      const { items, nextIndex } = collectWhile(
        lines,
        index,
        (candidate) => !isBulletLine(candidate) && !isOrderedListLine(candidate)
      );
      index = nextIndex;
      const joined = items.join('\n');
      if (joined.length > 0) {
        blocks.push(
          <p key={blockKey} className="whitespace-pre-wrap leading-relaxed">
            {inlineCopy(joined)}
          </p>
        );
      }
    }
    blockKey += 1;
  }

  return blocks;
}

export function SourcesFooter({
  sources,
  label,
}: Readonly<{ sources: readonly QaSource[]; label: string }>) {
  if (sources.length === 0) return null;

  return (
    <div className="mt-2 border-t border-border pt-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {sources.map((source) => {
          const href = safeHref(source.href);
          return (
            <li key={`${source.href}:${source.citation}`}>
              {href ? (
                <a href={href} className="text-primary underline underline-offset-2">
                  {source.citation}
                </a>
              ) : (
                source.citation
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
