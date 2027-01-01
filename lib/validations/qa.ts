import { z } from 'zod';
import { QA_LOCALE } from '@/lib/qa';

export const QA_QUERY_MAX_LENGTH = 500;

const qaMessagePartSchema = z
  .object({
    type: z.string().max(64),
    text: z.string().max(2000).optional(),
  })
  .loose();

const qaMessageSchema = z
  .object({
    role: z.enum(['user', 'assistant', 'system']),
    parts: z.array(qaMessagePartSchema).max(20).optional(),
  })
  .loose();

export const qaChatSchema = z.object({
  messages: z.array(qaMessageSchema).min(1).max(20),
  locale: z.enum([QA_LOCALE.ES, QA_LOCALE.EN]),
  path: z.string().max(200).optional(),
});

export type QaChatInput = z.infer<typeof qaChatSchema>;

export function latestUserText(messages: QaChatInput['messages']): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== 'user') continue;
    return (message.parts ?? [])
      .filter((part) => part.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('')
      .trim();
  }
  return '';
}

/**
 * User text of the turn before the latest one, if any. Feeds retrieval only
 * (never the model prompt) so pronoun-only follow-ups resolve their entities.
 */
export function previousUserText(messages: QaChatInput['messages']): string {
  let seen = 0;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== 'user') continue;
    seen += 1;
    if (seen < 2) continue;
    return (message.parts ?? [])
      .filter((part) => part.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('')
      .trim()
      .slice(0, 300);
  }
  return '';
}
