import { google } from '@ai-sdk/google';
import { createUIMessageStream, createUIMessageStreamResponse, generateText } from 'ai';
import { type NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/monitoring/logger';
import {
  buildPublishedSnapshot,
  isGreeting,
  parsePublishedQaPath,
  QA_GREETING,
  QA_NO_EVIDENCE,
  QA_UNAVAILABLE,
  type QaChunk,
  type QaLocale,
  retrievePublishedChunks,
} from '@/lib/qa';
import { filterUngroundedLinks } from '@/lib/qa/local/links';
import {
  publishedPreferSlug,
  publishedQuestion,
  publishedSourceList,
  publishedSystemPrompt,
} from '@/lib/qa/prompt';
import { getClientIdentifier, qaRateLimiter } from '@/lib/rate-limit/redis';
import { safeRateLimit } from '@/lib/rate-limit/safe-limit';
import { CSRF_ERROR_RESPONSE, verifyCsrf } from '@/lib/security/security-config';
import {
  latestUserText,
  previousUserText,
  QA_QUERY_MAX_LENGTH,
  qaChatSchema,
} from '@/lib/validations/qa';

const INVALID_REQUEST = {
  message: 'Invalid request',
  status: 400,
} as const;

const METHOD_NOT_ALLOWED = {
  message: 'Method not allowed',
  status: 405,
} as const;

const SERVICE_UNAVAILABLE = {
  message: 'The published Q&A service is unavailable.',
  status: 503,
} as const;

const TOO_MANY_REQUESTS = {
  message: 'Too many requests',
  status: 429,
  fallbackRetryAfterSeconds: 600,
} as const;

const DEFAULT_QA_MODELS = ['gemini-3.5-flash', 'gemini-2.5-flash'] as const;
const MODEL_TIMEOUT_MS = 25_000;
const QA_MAX_OUTPUT_TOKENS = 512;

export const maxDuration = 60;

function qaModels(): readonly string[] {
  const raw = process.env.QA_MODELS;
  if (!raw) return DEFAULT_QA_MODELS;
  const models = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return models.length > 0 ? models : DEFAULT_QA_MODELS;
}

function invalidRequest() {
  return NextResponse.json(
    { message: INVALID_REQUEST.message },
    { status: INVALID_REQUEST.status }
  );
}

function cannedAssistantResponse(delta: string) {
  const id = crypto.randomUUID();
  const stream = createUIMessageStream({
    execute({ writer }) {
      writer.write({ type: 'text-start', id });
      writer.write({ type: 'text-delta', id, delta });
      writer.write({ type: 'text-end', id });
    },
  });
  return createUIMessageStreamResponse({ stream });
}

function refusedAssistantResponse() {
  return cannedAssistantResponse(QA_NO_EVIDENCE);
}

function greetingAssistantResponse() {
  return cannedAssistantResponse(QA_GREETING);
}

function unavailableAssistantResponse() {
  return cannedAssistantResponse(QA_UNAVAILABLE);
}

type ModelChainOutcome =
  | { status: 'ok'; text: string; model: string; durationMs: number; totalTokens?: number }
  | { status: 'aborted' }
  | { status: 'exhausted' };

async function answerFromFirstHealthyModel(
  locale: QaLocale,
  chunks: readonly QaChunk[],
  preferSlug: string | null,
  query: string,
  requestSignal?: AbortSignal
): Promise<ModelChainOutcome> {
  const models = qaModels();
  for (const model of models) {
    if (requestSignal?.aborted) {
      return { status: 'aborted' };
    }

    const startedAt = performance.now();
    const timeoutSignal = AbortSignal.timeout(MODEL_TIMEOUT_MS);
    const abortSignal = requestSignal
      ? AbortSignal.any([requestSignal, timeoutSignal])
      : timeoutSignal;

    try {
      const { text, usage } = await generateText({
        model: google(model),
        system: publishedSystemPrompt(locale, chunks, preferSlug),
        messages: [
          {
            role: 'user',
            content: publishedQuestion(query),
          },
        ],
        maxOutputTokens: QA_MAX_OUTPUT_TOKENS,
        providerOptions: {
          google: {
            thinkingConfig: {
              thinkingBudget: 0,
              includeThoughts: false,
            },
          },
        },
        maxRetries: 0,
        abortSignal,
      });
      const durationMs = Math.round(performance.now() - startedAt);
      if (text.trim().length > 0) {
        return { status: 'ok', text, model, durationMs, totalTokens: usage?.totalTokens };
      }
      logger.warn(`QA model ${model} returned an empty answer, trying next in chain`, {
        service: 'qa',
        model,
        duration: durationMs,
      });
    } catch (error) {
      if (requestSignal?.aborted) {
        return { status: 'aborted' };
      }
      logger.warn(`QA model ${model} failed, trying next in chain`, {
        service: 'qa',
        model,
        duration: Math.round(performance.now() - startedAt),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { status: 'exhausted' };
}

function answeredAssistantResponse(answer: string, chunks: readonly QaChunk[]) {
  const id = crypto.randomUUID();
  const stream = createUIMessageStream({
    execute({ writer }) {
      writer.write({ type: 'data-qa-sources', data: { sources: publishedSourceList(chunks) } });
      writer.write({ type: 'text-start', id });
      writer.write({ type: 'text-delta', id, delta: answer });
      writer.write({ type: 'text-end', id });
    },
  });
  return createUIMessageStreamResponse({ stream });
}

export function GET(_request: NextRequest) {
  return NextResponse.json(
    { message: METHOD_NOT_ALLOWED.message },
    { status: METHOD_NOT_ALLOWED.status, headers: { Allow: 'POST' } }
  );
}

async function enforceQaRateLimit(request: NextRequest): Promise<NextResponse | null> {
  const clientId = getClientIdentifier(request);
  const { success, reset, unavailable } = await safeRateLimit(qaRateLimiter, clientId, {
    mode: 'fail-closed',
    context: 'api/qa',
  });
  if (unavailable) {
    return NextResponse.json(
      { message: SERVICE_UNAVAILABLE.message },
      { status: SERVICE_UNAVAILABLE.status, headers: { 'Retry-After': '30' } }
    );
  }
  if (!success) {
    const retryAfter =
      typeof reset === 'number' && Number.isFinite(reset)
        ? Math.max(1, Math.ceil((reset - Date.now()) / 1000))
        : TOO_MANY_REQUESTS.fallbackRetryAfterSeconds;
    return NextResponse.json(
      { message: TOO_MANY_REQUESTS.message },
      { status: TOO_MANY_REQUESTS.status, headers: { 'Retry-After': String(retryAfter) } }
    );
  }
  return null;
}

export async function POST(request: NextRequest) {
  if (!verifyCsrf(request)) {
    return NextResponse.json(
      { message: CSRF_ERROR_RESPONSE.message },
      { status: CSRF_ERROR_RESPONSE.status }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidRequest();
  }

  const parsed = qaChatSchema.safeParse(body);
  if (!parsed.success) {
    return invalidRequest();
  }

  const { messages, locale, path } = parsed.data;
  const query = latestUserText(messages);
  if (!query || query.length > QA_QUERY_MAX_LENGTH) {
    return invalidRequest();
  }

  const rateLimitResponse = await enforceQaRateLimit(request);
  if (rateLimitResponse) return rateLimitResponse;

  if (isGreeting(query)) {
    return greetingAssistantResponse();
  }

  const preferSlug = publishedPreferSlug(path ? parsePublishedQaPath(path).preferSlug : null);
  const priorQuery = previousUserText(messages);
  const snapshot = buildPublishedSnapshot();
  const chunks = retrievePublishedChunks(query, snapshot[locale], locale, {
    preferSlug,
    priorQuery: priorQuery || null,
  });
  if (chunks.length === 0) {
    return refusedAssistantResponse();
  }

  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) {
    logger.error('GOOGLE_GENERATIVE_AI_API_KEY not configured for /api/qa', undefined, {
      service: 'qa',
      path: '/api/qa',
    });
    return NextResponse.json(
      { message: SERVICE_UNAVAILABLE.message },
      { status: SERVICE_UNAVAILABLE.status }
    );
  }

  const outcome = await answerFromFirstHealthyModel(
    locale,
    chunks,
    preferSlug,
    query,
    request.signal
  );
  if (outcome.status === 'aborted') {
    logger.info('QA request aborted by client', { service: 'qa', path: '/api/qa', locale });
    return unavailableAssistantResponse();
  }
  if (outcome.status === 'exhausted') {
    logger.error('QA model chain exhausted; streaming the unavailable sentinel', undefined, {
      service: 'qa',
      path: '/api/qa',
      locale,
    });
    return unavailableAssistantResponse();
  }

  logger.performance('qa_model_response', outcome.durationMs, {
    service: 'qa',
    model: outcome.model,
    locale,
    ...(outcome.totalTokens !== undefined && { totalTokens: outcome.totalTokens }),
  });

  const groundedAnswer = filterUngroundedLinks(outcome.text, chunks);
  if (!groundedAnswer.trim()) {
    return refusedAssistantResponse();
  }

  return answeredAssistantResponse(groundedAnswer, chunks);
}
