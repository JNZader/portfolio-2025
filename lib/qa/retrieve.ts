import { expandQueryTokens, tokenize } from '@/lib/qa/text';
import { QA_KIND, type QaChunk, type QaLocale } from '@/lib/qa/types';

export const QA_NO_EVIDENCE = 'NO_PUBLISHED_QUOTE';
export const QA_GREETING = 'PUBLISHED_QA_GREETING';
export const QA_UNAVAILABLE = 'PUBLISHED_QA_UNAVAILABLE';

const FORMAL_INTENT = new Set([
  'titulo',
  'title',
  'degree',
  'formacion',
  'capacitacion',
  'training',
  'universidad',
  'university',
  'education',
  'educacion',
  'carrera',
  'estudiaste',
  'estudie',
  'estudias',
  'estudia',
  'estudio',
  'universidade',
  'studied',
  'study',
]);

/** Domain nouns often paired with study verbs ("¿Dónde estudiaste programación?"). */
const FORMAL_CONTEXT_ALLOWLIST = new Set([
  ...FORMAL_INTENT,
  'programacion',
  'programming',
  'software',
  'desarrollo',
  'development',
  'informatica',
  'systems',
  'sistemas',
  'tecnicatura',
  'codigo',
  'code',
]);

const CORE_TOKEN_FLOOR = 0.25;
const TOP_K = 4;
const K1 = 1.2;
const B = 0.75;
const TITLE_MATCH_BONUS = 0.5;
const PREFER_SLUG_BOOST = 1.25;
const PRIOR_QUERY_WEIGHT = 0.7;

interface IndexedDocument {
  chunk: QaChunk;
  terms: Map<string, number>;
  titleTerms: Set<string>;
  length: number;
}

interface IndexedCorpus {
  scoped: QaChunk[];
  documents: IndexedDocument[];
  averageLength: number;
  documentFrequency: Map<string, number>;
}

const corpusCache = new WeakMap<readonly QaChunk[], Map<QaLocale, IndexedCorpus>>();

function termFrequencies(tokens: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

function haystack(chunk: QaChunk): string {
  return `${chunk.title} ${chunk.heading ?? ''} ${chunk.text}`;
}

function buildIndexedCorpus(chunks: readonly QaChunk[], locale: QaLocale): IndexedCorpus {
  const scoped = chunks.filter((chunk) => chunk.locale === locale);
  const documents: IndexedDocument[] = scoped.map((chunk) => {
    const tokens = tokenize(haystack(chunk));
    return {
      chunk,
      terms: termFrequencies(tokens),
      titleTerms: new Set(tokenize(`${chunk.title} ${chunk.heading ?? ''}`)),
      length: tokens.length,
    };
  });

  const totalLength = documents.reduce((total, entry) => total + entry.length, 0);
  const averageLength = documents.length > 0 ? totalLength / documents.length || 1 : 1;

  const documentFrequency = new Map<string, number>();
  for (const entry of documents) {
    for (const token of entry.terms.keys()) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  return { scoped, documents, averageLength, documentFrequency };
}

function getIndexedCorpus(chunks: readonly QaChunk[], locale: QaLocale): IndexedCorpus {
  let byLocale = corpusCache.get(chunks);
  if (!byLocale) {
    byLocale = new Map<QaLocale, IndexedCorpus>();
    corpusCache.set(chunks, byLocale);
  }
  let indexed = byLocale.get(locale);
  if (!indexed) {
    indexed = buildIndexedCorpus(chunks, locale);
    byLocale.set(locale, indexed);
  }
  return indexed;
}

function isFormalDegree(chunk: QaChunk): boolean {
  const heading = `${chunk.title} ${chunk.heading ?? ''}`.toLowerCase();
  return heading.includes('universidad') || heading.includes('university');
}

/**
 * Deterministic lexical retrieval with idf-weighted ranking and per-(chunks, locale) index cache.
 */
export function retrievePublishedChunks(
  query: string,
  chunks: readonly QaChunk[],
  locale: QaLocale,
  options?: { preferSlug?: string | null; priorQuery?: string | null }
): QaChunk[] {
  const { scoped, documents, averageLength, documentFrequency } = getIndexedCorpus(chunks, locale);
  const coreTokens = [...new Set(tokenize(query))];
  if (coreTokens.length === 0 || scoped.length === 0) return [];

  const priorTokens = options?.priorQuery
    ? [...new Set(tokenize(options.priorQuery))].filter((token) => !coreTokens.includes(token))
    : [];
  const scoringTokens = [
    ...expandQueryTokens(coreTokens, 1),
    ...expandQueryTokens(priorTokens, PRIOR_QUERY_WEIGHT),
  ];

  const idf = (token: string): number => {
    const df = documentFrequency.get(token) ?? 0;
    return Math.log(1 + (scoped.length - df + 0.5) / (df + 0.5));
  };

  const preferSlug = options?.preferSlug ?? null;
  const scored = documents.map((entry) => {
    const matchedCore = new Set(
      coreTokens.filter((token) => entry.terms.has(token) || entry.titleTerms.has(token))
    );

    let score = 0;
    for (const { token, weight } of scoringTokens) {
      const tf = entry.terms.get(token);
      if (!tf && !entry.titleTerms.has(token)) continue;
      const frequency = tf ?? 0;
      const saturation =
        (frequency * (K1 + 1)) / (frequency + K1 * (1 - B + (B * entry.length) / averageLength));
      const titleBonus = entry.titleTerms.has(token) ? TITLE_MATCH_BONUS : 0;
      score += weight * idf(token) * (saturation + titleBonus);
    }

    const coreCoverage = matchedCore.size / coreTokens.length;
    const qualified = coreCoverage >= CORE_TOKEN_FLOOR;
    const boosted = preferSlug !== null && entry.chunk.slug === preferSlug ? PREFER_SLUG_BOOST : 1;

    return { chunk: entry.chunk, qualified, score: score * boosted };
  });

  const ranked = scored
    .filter((entry) => entry.qualified && entry.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, TOP_K)
    .map((entry) => entry.chunk);

  const formalIntent = coreTokens.some((token) => FORMAL_INTENT.has(token));
  if (!formalIntent) return ranked;

  const hasEducation = ranked.some((chunk) => chunk.kind === QA_KIND.EDUCATION);
  if (hasEducation) return ranked;
  const purelyEducation = coreTokens.every((token) => FORMAL_CONTEXT_ALLOWLIST.has(token));
  if (!purelyEducation) return ranked;

  const education = scoped.filter((chunk) => chunk.kind === QA_KIND.EDUCATION);
  const formal = education.find(isFormalDegree);
  if (!formal) return ranked;
  return [formal];
}
