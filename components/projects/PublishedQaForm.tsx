'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { MessageCircle, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import {
  assistantCopy,
  messageText,
  SourcesFooter,
  sourcesFromParts,
} from '@/components/projects/qa-markdown';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mergeQaLog, type QaLogRef } from '@/lib/qa/local/log';
import { priorQueryFromHistory } from '@/lib/qa/local/prepare';
import type { LocalSession } from '@/lib/qa/local/session';
import { type LocalTurn, useLocalQa } from '@/lib/qa/local/use-local-qa';

const SUGGESTION_KEYS = ['suggestionConsorcio', 'suggestionEducation', 'suggestionBiogas'] as const;

interface RemoteMessageProps {
  message: {
    id: string;
    role: string;
    parts: Array<{ type: string; text?: string; data?: unknown }>;
  };
  refusedLabel: string;
  helloLabel: string;
  unavailableLabel: string;
  sourcesLabel: string;
}

function RemoteMessage({
  message,
  refusedLabel,
  helloLabel,
  unavailableLabel,
  sourcesLabel,
}: Readonly<RemoteMessageProps>) {
  const cited = message.role === 'assistant' ? sourcesFromParts(message.parts) : [];
  const bubbleClass =
    message.role === 'user'
      ? 'ml-8 rounded-md bg-primary/10 px-3 py-2 text-sm leading-relaxed text-foreground'
      : 'mr-8 rounded-md bg-muted px-3 py-2 text-sm leading-relaxed text-foreground';

  return (
    <div className={bubbleClass}>
      {message.role === 'assistant' ? (
        <p className="text-display text-xs text-primary">JZ</p>
      ) : null}
      {message.parts.map((part) => {
        if (part.type !== 'text' || typeof part.text !== 'string') return null;
        if (message.role === 'assistant') {
          return (
            <div key={`${message.id}-assistant-${part.text}`}>
              {assistantCopy(part.text, refusedLabel, helloLabel, unavailableLabel)}
            </div>
          );
        }
        return (
          <p
            key={`${message.id}-user-${part.text}`}
            className="whitespace-pre-wrap leading-relaxed"
          >
            {part.text}
          </p>
        );
      })}
      <SourcesFooter sources={cited} label={sourcesLabel} />
    </div>
  );
}

interface LocalTurnBubbleProps {
  turn: LocalTurn;
  refusedLabel: string;
  helloLabel: string;
  unavailableLabel: string;
  sourcesLabel: string;
}

function LocalTurnBubble({
  turn,
  refusedLabel,
  helloLabel,
  unavailableLabel,
  sourcesLabel,
}: Readonly<LocalTurnBubbleProps>) {
  if (turn.role === 'assistant' && turn.text.length === 0) return null;

  const bubbleClass =
    turn.role === 'user'
      ? 'ml-8 rounded-md bg-primary/10 px-3 py-2 text-sm leading-relaxed text-foreground'
      : 'mr-8 rounded-md bg-muted px-3 py-2 text-sm leading-relaxed text-foreground';

  return (
    <div className={bubbleClass}>
      {turn.role === 'assistant' ? <p className="text-display text-xs text-primary">JZ</p> : null}
      {turn.role === 'assistant' ? (
        <div>{assistantCopy(turn.text, refusedLabel, helloLabel, unavailableLabel)}</div>
      ) : (
        <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
      )}
      <SourcesFooter sources={turn.sources} label={sourcesLabel} />
    </div>
  );
}

interface LocalModeControlsProps {
  session: LocalSession;
  switchOn: boolean;
  notice: 'fallback' | 'unsupported' | null;
  onToggle: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  labels: {
    toggle: string;
    checking: string;
    confirmTitle: string;
    confirmBody: string;
    confirmAction: string;
    cancelAction: string;
    loadingStatus: string;
    ready: string;
    noticeText: string | null;
  };
}

function LocalModeControls({
  session,
  switchOn,
  notice,
  onToggle,
  onConfirm,
  onCancel,
  labels,
}: Readonly<LocalModeControlsProps>) {
  const switchDisabled = session.phase === 'probing' || session.phase === 'loading';

  return (
    <div className="border-t border-border px-3 py-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="published-qa-local" className="text-sm text-foreground">
          {labels.toggle}
        </label>
        <input
          id="published-qa-local"
          type="checkbox"
          role="switch"
          aria-checked={switchOn}
          checked={switchOn}
          disabled={switchDisabled}
          onChange={onToggle}
          className="size-6 cursor-pointer accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      {session.phase === 'probing' ? (
        <p className="mt-2 text-sm text-muted-foreground">{labels.checking}</p>
      ) : null}
      {session.phase === 'confirm' ? (
        <fieldset className="mt-2 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend id="published-qa-local-confirm" className="text-sm font-medium text-foreground">
            {labels.confirmTitle}
          </legend>
          <p className="text-sm leading-relaxed text-muted-foreground">{labels.confirmBody}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onConfirm}>
              {labels.confirmAction}
            </Button>
            <Button type="button" variant="outline" onClick={onCancel}>
              {labels.cancelAction}
            </Button>
          </div>
        </fieldset>
      ) : null}
      {session.phase === 'loading' ? (
        <div className="mt-2 flex flex-col gap-2">
          <output className="block text-sm text-muted-foreground">{labels.loadingStatus}</output>
          <progress
            className="w-full"
            max={100}
            value={session.progress}
            aria-label={labels.loadingStatus}
          />
          <Button type="button" variant="outline" onClick={onCancel}>
            {labels.cancelAction}
          </Button>
        </div>
      ) : null}
      {session.phase === 'ready' ? (
        <p className="mt-2 text-sm text-muted-foreground">{labels.ready}</p>
      ) : null}
      {notice && labels.noticeText ? (
        <output className="mt-2 block text-sm text-muted-foreground">{labels.noticeText}</output>
      ) : null}
    </div>
  );
}

function buildOrderedHistory(
  order: readonly QaLogRef[],
  messages: ReadonlyArray<{
    id: string;
    role: string;
    parts: Array<{ type: string; text?: string }>;
  }>,
  localTurns: readonly LocalTurn[]
) {
  return order.flatMap((item) => {
    if (item.origin === 'local') {
      const turn = localTurns.find((entry) => entry.id === item.id);
      return turn ? [{ role: turn.role, text: turn.text }] : [];
    }
    const message = messages.find((entry) => entry.id === item.id);
    return message ? [{ role: message.role, text: messageText(message.parts) }] : [];
  });
}

function resolveLocalNotice(
  notice: 'fallback' | 'unsupported' | null,
  t: ReturnType<typeof useTranslations<'PublishedQa'>>
): string | null {
  if (notice === 'unsupported') return t('localUnsupported');
  if (notice === 'fallback') return t('localFallback');
  return null;
}

interface QaTranscriptListProps {
  logRef: React.RefObject<HTMLDivElement | null>;
  order: readonly QaLogRef[];
  pending: boolean;
  showWriting: boolean;
  localTurns: readonly LocalTurn[];
  messages: ReadonlyArray<RemoteMessageProps['message']>;
  onSuggest: (text: string) => void;
  t: ReturnType<typeof useTranslations<'PublishedQa'>>;
}

function QaTranscriptList({
  logRef,
  order,
  pending,
  showWriting,
  localTurns,
  messages,
  onSuggest,
  t,
}: Readonly<QaTranscriptListProps>) {
  return (
    <div
      ref={logRef}
      className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
      role="log"
      aria-label={t('transcriptAria')}
      aria-live="polite"
      aria-relevant="additions"
    >
      {order.length === 0 && !pending ? (
        <div className="flex flex-col gap-2">
          {SUGGESTION_KEYS.map((key) => (
            <Button
              key={key}
              type="button"
              variant="outline"
              className="h-11 justify-start whitespace-normal text-left"
              onClick={() => onSuggest(t(key))}
            >
              {t(key)}
            </Button>
          ))}
        </div>
      ) : null}
      {order.map((item) => {
        if (item.origin === 'local') {
          const turn = localTurns.find((entry) => entry.id === item.id);
          return turn ? (
            <LocalTurnBubble
              key={`local-${turn.id}`}
              turn={turn}
              refusedLabel={t('refused')}
              helloLabel={t('hello')}
              unavailableLabel={t('unavailable')}
              sourcesLabel={t('sources')}
            />
          ) : null;
        }
        const message = messages.find((entry) => entry.id === item.id);
        return message ? (
          <RemoteMessage
            key={`remote-${message.id}`}
            message={message}
            refusedLabel={t('refused')}
            helloLabel={t('hello')}
            unavailableLabel={t('unavailable')}
            sourcesLabel={t('sources')}
          />
        ) : null;
      })}
      {showWriting ? (
        <p className="text-sm leading-relaxed text-muted-foreground">{t('writing')}</p>
      ) : null}
    </div>
  );
}

export function PublishedQaForm({ initialOpen = false }: Readonly<{ initialOpen?: boolean }> = {}) {
  const t = useTranslations('PublishedQa');
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(initialOpen);
  const [input, setInput] = useState('');
  const requestRef = useRef({ locale, path: pathname });
  const logRef = useRef<HTMLDivElement>(null);
  const queryInputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(open);
  const orderRef = useRef<QaLogRef[]>([]);
  const local = useLocalQa();
  requestRef.current = { locale, path: pathname };

  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: '/api/qa',
        prepareSendMessagesRequest: ({ body, messages, id, trigger, messageId }) => ({
          body: {
            ...body,
            id,
            messages,
            trigger,
            messageId,
            locale: requestRef.current.locale,
            path: requestRef.current.path,
          },
        }),
      })
  );
  const { messages, sendMessage, status, error, stop } = useChat({ transport }) as ReturnType<
    typeof useChat
  > & { stop?: () => void };

  const remotePending = status === 'submitted' || status === 'streaming';
  const pending = remotePending || local.pending;
  const order = mergeQaLog(
    orderRef.current,
    messages.map((message) => message.id),
    local.turns.map((turn) => turn.id)
  );
  orderRef.current = order;

  const history = buildOrderedHistory(order, messages, local.turns);
  const latest = order.at(-1);
  const latestLocal =
    latest?.origin === 'local' ? local.turns.find((turn) => turn.id === latest.id) : undefined;
  const waitingForLocalTokens =
    local.pending && (latestLocal?.role !== 'assistant' || latestLocal.text.length === 0);
  const showWriting = remotePending || waitingForLocalTokens;
  const transcriptSize =
    messages.reduce((total, message) => total + messageText(message.parts).length, 0) +
    local.turns.reduce((total, turn) => total + turn.text.length, 0);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      queryInputRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    if (transcriptSize === 0 && !pending) return;
    log.scrollTop = log.scrollHeight;
  }, [transcriptSize, pending]);

  async function submitText(text: string) {
    const trimmed = text.trim();
    if (!trimmed || pending) return;
    setInput('');
    if (local.session.phase !== 'ready') {
      sendMessage({ text: trimmed });
      return;
    }
    const outcome = await local.ask(trimmed, {
      locale,
      path: pathname,
      priorQuery: priorQueryFromHistory(history),
    });
    if (outcome === 'fallback') sendMessage({ text: trimmed });
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitText(input);
  }

  const loadingStatus = t(local.session.cached ? 'localCached' : 'localProgress', {
    percent: local.session.progress,
  });
  const noticeText = resolveLocalNotice(local.notice, t);

  return (
    <div className="fixed right-6 bottom-6 z-40 flex flex-col items-end gap-3 print:hidden">
      {open ? (
        <div
          id="published-qa-panel"
          role="dialog"
          aria-labelledby="published-qa-heading"
          aria-busy={pending}
          className="flex h-[min(28rem,70vh)] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-xl border border-border bg-background text-foreground"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 id="published-qa-heading" className="text-display text-lg text-foreground">
              {t('heading')}
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t('close')}
              className="inline-flex size-11 items-center justify-center rounded-md text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <QaTranscriptList
            logRef={logRef}
            order={order}
            pending={pending}
            showWriting={showWriting}
            localTurns={local.turns}
            messages={messages}
            onSuggest={(suggested) => void submitText(suggested)}
            t={t}
          />
          <LocalModeControls
            session={local.session}
            switchOn={local.switchOn}
            notice={local.notice}
            onToggle={local.toggle}
            onConfirm={local.confirm}
            onCancel={local.cancel}
            labels={{
              toggle: t('localToggle'),
              checking: t('localChecking'),
              confirmTitle: t('localConfirmTitle'),
              confirmBody: t('localConfirmBody', { size: local.session.downloadLabel ?? '~1 GB' }),
              confirmAction: t('localConfirm'),
              cancelAction: t('localCancel'),
              loadingStatus,
              ready: t('localReady'),
              noticeText,
            }}
          />
          <form onSubmit={onSubmit} className="border-t border-border p-3">
            <div className="flex flex-col gap-2">
              <label htmlFor="published-qa-query" className="text-sm font-medium text-foreground">
                {t('label')}
              </label>
              <div className="flex gap-2">
                <Input
                  ref={queryInputRef}
                  id="published-qa-query"
                  name="query"
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  required
                  autoComplete="off"
                  maxLength={500}
                  disabled={pending}
                  className="border-border bg-background text-foreground"
                />
                <Button type="submit" disabled={pending}>
                  {t('submit')}
                </Button>
                {remotePending && typeof stop === 'function' ? (
                  <Button type="button" variant="outline" onClick={() => stop()}>
                    {locale === 'es' ? 'Detener' : 'Stop'}
                  </Button>
                ) : null}
              </div>
            </div>
            {error ? (
              <p role="alert" className="mt-2 text-sm text-error">
                {t('error')}
              </p>
            ) : null}
          </form>
        </div>
      ) : null}
      <Button
        ref={launcherRef}
        type="button"
        aria-label={t('heading')}
        aria-expanded={open}
        aria-controls={open ? 'published-qa-panel' : undefined}
        onClick={() => setOpen((current) => !current)}
        className="min-h-11 rounded-full px-4 shadow-lg"
      >
        <MessageCircle className="size-4" aria-hidden="true" />
        <span>{t('heading')}</span>
      </Button>
    </div>
  );
}
