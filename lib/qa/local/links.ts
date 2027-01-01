export interface GroundedSource {
  href: string;
  text: string;
  citation: string;
  title: string;
  heading: string | null;
}

const TRAILING_PUNCTUATION = new Set(['.', ',', ';', ':', '!', '?']);
const BARE_BRACKET = /\[(\/[^\]\s]+)\]/g;
const BARE_URL = /\bhttps?:\/\/[^\s<>)\]]+/g;
const KEPT_LINK = /⟦L(\d+)⟧/g;

function trimTrailingPunctuation(value: string): string {
  let end = value.length;
  while (end > 0 && TRAILING_PUNCTUATION.has(value.charAt(end - 1))) {
    end -= 1;
  }
  return value.slice(0, end);
}

function normalizeRef(value: string): string {
  const trimmed = trimTrailingPunctuation(value.trim());
  if (trimmed.length > 1 && trimmed.endsWith('/')) return trimmed.slice(0, -1);
  return trimmed;
}

/** Schemes that must never survive, including ones a partial denylist would miss. */
const BLOCKED_SCHEME = /^(?:javascript|data|vbscript):/i;

function compactHref(href: string): string {
  let compact = '';
  for (const char of href) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 31 || code === 127 || /\s/u.test(char)) continue;
    compact += char;
  }
  return compact;
}

function isNavigableHref(href: string): boolean {
  const compact = compactHref(href);
  if (!compact || BLOCKED_SCHEME.test(compact)) return false;
  if (compact.startsWith('/') && !compact.startsWith('//')) return true;
  return /^https?:\/\//i.test(compact);
}

function boundedIncludes(blob: string, needle: string): boolean {
  if (!needle) return false;
  let from = 0;
  while (from < blob.length) {
    const at = blob.indexOf(needle, from);
    if (at < 0) return false;
    const next = blob.charAt(at + needle.length);
    if (!next || !/[A-Za-z0-9/_#?=&.-]/.test(next)) return true;
    from = at + 1;
  }
  return false;
}

export function isGroundedHref(href: string, chunks: readonly GroundedSource[]): boolean {
  const norm = normalizeRef(href);
  if (!isNavigableHref(norm)) return false;
  for (const chunk of chunks) {
    if (normalizeRef(chunk.href) === norm) return true;
    const blob = [chunk.text, chunk.citation, chunk.title, chunk.heading ?? ''].join('\n');
    if (boundedIncludes(blob, href) || boundedIncludes(blob, norm)) return true;
  }
  return false;
}

function tidy(text: string): string {
  const lines = text.split('\n').map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd());
  const collapsed: string[] = [];
  let emptyRun = 0;
  for (const line of lines) {
    if (line === '') {
      emptyRun += 1;
      if (emptyRun <= 1) collapsed.push(line);
    } else {
      emptyRun = 0;
      collapsed.push(line);
    }
  }
  return collapsed.join('\n').trim();
}

export function parseMarkdownLinkAt(
  text: string,
  openBracket: number
): { label: string; href: string; endIndex: number } | null {
  const closeBracket = text.indexOf(']', openBracket + 1);
  if (closeBracket <= openBracket + 1 || text.charAt(closeBracket + 1) !== '(') {
    return null;
  }

  let index = closeBracket + 2;
  let depth = 1;
  while (index < text.length && depth > 0) {
    const ch = text.charAt(index);
    if (ch === ')') {
      depth -= 1;
      if (depth === 0) break;
    } else if (ch === '(') {
      depth += 1;
    } else if (/\s/.test(ch)) {
      return null;
    }
    index += 1;
  }

  if (depth !== 0) return null;
  const label = text.slice(openBracket + 1, closeBracket);
  const href = text.slice(closeBracket + 2, index);
  if (!href) return null;
  return { label, href, endIndex: index + 1 };
}

function replaceMarkdownLinksLinearly(
  answer: string,
  chunks: readonly GroundedSource[],
  kept: string[]
): string {
  let out = '';
  let cursor = 0;

  while (cursor < answer.length) {
    const open = answer.indexOf('[', cursor);
    if (open < 0) {
      out += answer.slice(cursor);
      break;
    }
    out += answer.slice(cursor, open);
    const parsed = parseMarkdownLinkAt(answer, open);
    if (!parsed) {
      out += '[';
      cursor = open + 1;
      continue;
    }
    if (isGroundedHref(parsed.href, chunks)) {
      const token = `⟦L${kept.length}⟧`;
      kept.push(answer.slice(open, parsed.endIndex));
      out += token;
    } else {
      out += parsed.label;
    }
    cursor = parsed.endIndex;
  }

  return out;
}

/**
 * Keep markdown links, bare URLs and [/path] citations only when that target
 * is a retrieved href or appears in the chunk text. Invented targets lose
 * the link and keep the label, if any.
 */
export function filterUngroundedLinks(answer: string, chunks: readonly GroundedSource[]): string {
  const kept: string[] = [];
  const withoutMarkdown = replaceMarkdownLinksLinearly(answer, chunks, kept);
  const withoutBarePaths = withoutMarkdown.replace(BARE_BRACKET, (full, href: string) =>
    isGroundedHref(href, chunks) ? full : ''
  );
  const withoutUrls = withoutBarePaths.replace(BARE_URL, (url) => {
    const cleaned = trimTrailingPunctuation(url);
    return isGroundedHref(cleaned, chunks) ? url : '';
  });
  const restored = withoutUrls.replace(
    KEPT_LINK,
    (_token, index: string) => kept[Number(index)] ?? ''
  );
  return tidy(restored);
}
