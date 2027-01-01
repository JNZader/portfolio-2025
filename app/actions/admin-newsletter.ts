'use server';

import { createHash } from 'node:crypto';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { getSiteUrl } from '@/lib/config/site-url';
import { prisma } from '@/lib/db/prisma';
import { RESEND_TIMEOUT_MS } from '@/lib/email/constants';
import { emailConfig, resend } from '@/lib/email/resend';
import NewsletterTemplate from '@/lib/email/templates/NewsletterTemplate';
import { logger } from '@/lib/monitoring/logger';
import { buildUnsubscribeToken } from '@/lib/security/tokens';

const newsletterSchema = z.object({
  subject: z
    .string()
    .min(5, 'El asunto debe tener al menos 5 caracteres')
    .max(200, 'El asunto no puede exceder 200 caracteres'),
  content: z
    .string()
    .min(10, 'El contenido debe tener al menos 10 caracteres')
    .max(50000, 'El contenido no puede exceder 50,000 caracteres'),
});

export type BroadcastResult = {
  success: boolean;
  partial?: boolean;
  message?: string;
  count?: number;
  total?: number;
  failedCount?: number;
  failedEmails?: string[];
  error?: string;
};

class AdminAuthError extends Error {
  constructor() {
    super('Unauthorized');
    this.name = 'AdminAuthError';
  }
}

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.isAdmin) {
    throw new AdminAuthError();
  }
  return session.user;
}

function buildCampaignKey(formData: FormData, subject: string, content: string): string {
  const explicit = formData.get('campaignId');
  if (typeof explicit === 'string' && explicit.trim().length > 0) {
    return createHash('sha256').update(explicit.trim(), 'utf8').digest('hex').slice(0, 16);
  }
  const utcDay = new Date().toISOString().slice(0, 10);
  return createHash('sha256')
    .update(`${subject}\0${content}\0${utcDay}`, 'utf8')
    .digest('hex')
    .slice(0, 16);
}

/**
 * Enviar email de prueba al admin actual
 */
export async function sendTestNewsletter(formData: FormData): Promise<BroadcastResult> {
  try {
    const user = await requireAdmin();

    const adminEmail = user.email;
    if (!adminEmail) {
      return { success: false, error: 'Admin email not found' };
    }

    const validation = newsletterSchema.safeParse({
      subject: formData.get('subject'),
      content: formData.get('content'),
    });

    if (!validation.success) {
      return { success: false, error: validation.error.issues[0].message };
    }

    const { subject, content } = validation.data;

    const { error } = await resend.emails.send(
      {
        from: emailConfig.from,
        to: adminEmail,
        subject: `[TEST] ${subject}`,
        react: NewsletterTemplate({
          subject,
          content,
          unsubscribeUrl: `${getSiteUrl()}/api/newsletter/unsubscribe?token=test-token`,
        }),
      },
      { signal: AbortSignal.timeout(RESEND_TIMEOUT_MS) }
    );

    if (error) {
      logger.error('Failed to send test email', error);
      return { success: false, error: 'Error sending test email' };
    }

    return { success: true, message: `Test email sent to ${adminEmail}` };
  } catch (error) {
    logger.error('Error in sendTestNewsletter', error as Error);
    if (error instanceof AdminAuthError) {
      return { success: false, error: 'Unauthorized' };
    }
    return { success: false, error: 'Unexpected error sending test email' };
  }
}

const PAGE_SIZE = 100;
const BATCH_SIZE = 5;

interface BroadcastSubscriber {
  id: string;
  email: string;
  unsubToken: string;
}

async function sendBroadcastChunk(
  chunk: readonly BroadcastSubscriber[],
  params: { subject: string; content: string; campaignKey: string; siteUrl: string }
): Promise<{ sentCount: number; failedEmails: string[] }> {
  const results = await Promise.allSettled(
    chunk.map((sub) => {
      const unsubscribeToken = buildUnsubscribeToken(sub.id, sub.unsubToken);
      return resend.emails.send(
        {
          from: emailConfig.from,
          to: sub.email,
          subject: params.subject,
          react: NewsletterTemplate({
            subject: params.subject,
            content: params.content,
            unsubscribeUrl: `${params.siteUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`,
          }),
        },
        {
          idempotencyKey: `broadcast-${params.campaignKey}-${sub.id}`,
          signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
        }
      );
    })
  );

  let sentCount = 0;
  const failedEmails: string[] = [];

  for (let j = 0; j < results.length; j++) {
    const result = results[j];
    const recipient = chunk[j];
    if (result.status === 'fulfilled' && !result.value.error) {
      sentCount += 1;
      continue;
    }
    failedEmails.push(recipient.email);
    const err =
      result.status === 'fulfilled' ? (result.value.error as Error) : (result.reason as Error);
    logger.error('Failed to send newsletter to subscriber', err, { email: recipient.email });
  }

  return { sentCount, failedEmails };
}

function formatBroadcastOutcome(
  totalCount: number,
  sentCount: number,
  failedEmails: string[]
): BroadcastResult {
  if (totalCount === 0) {
    return { success: false, error: 'No active marketing subscribers found' };
  }
  if (sentCount === 0) {
    return {
      success: false,
      count: 0,
      total: totalCount,
      failedCount: failedEmails.length,
      failedEmails,
      error: `No se pudo enviar el broadcast (0/${totalCount} enviados)`,
    };
  }
  if (failedEmails.length > 0) {
    return {
      success: false,
      partial: true,
      count: sentCount,
      total: totalCount,
      failedCount: failedEmails.length,
      failedEmails,
      error: `Envío parcial: ${sentCount}/${totalCount} enviados, ${failedEmails.length} fallaron`,
    };
  }
  return {
    success: true,
    count: sentCount,
    total: totalCount,
    failedCount: 0,
    message: `Newsletter sent successfully to ${sentCount} subscribers`,
  };
}

/**
 * Enviar broadcast paginado por cursor con idempotencyKey a suscriptores activos con allowMarketing
 */
export async function sendNewsletterBroadcast(formData: FormData): Promise<BroadcastResult> {
  try {
    await requireAdmin();

    const validation = newsletterSchema.safeParse({
      subject: formData.get('subject'),
      content: formData.get('content'),
    });

    if (!validation.success) {
      return { success: false, error: validation.error.issues[0].message };
    }

    const { subject, content } = validation.data;
    const campaignKey = buildCampaignKey(formData, subject, content);
    const siteUrl = getSiteUrl();

    let totalCount = 0;
    let sentCount = 0;
    const failedEmails: string[] = [];
    let cursorId: string | undefined;

    while (true) {
      const page = await prisma.subscriber.findMany({
        where: {
          status: 'ACTIVE',
          allowMarketing: true,
          ...(cursorId ? { id: { gt: cursorId } } : {}),
        },
        select: { id: true, email: true, unsubToken: true },
        orderBy: { id: 'asc' },
        take: PAGE_SIZE,
      });

      if (page.length === 0) break;

      totalCount += page.length;
      cursorId = page.at(-1)?.id;

      for (let i = 0; i < page.length; i += BATCH_SIZE) {
        const chunkOutcome = await sendBroadcastChunk(page.slice(i, i + BATCH_SIZE), {
          subject,
          content,
          campaignKey,
          siteUrl,
        });
        sentCount += chunkOutcome.sentCount;
        failedEmails.push(...chunkOutcome.failedEmails);
      }

      if (page.length < PAGE_SIZE) break;
    }

    logger.info(`Newsletter broadcast completed. Sent: ${sentCount}/${totalCount}`, {
      campaignKey,
      failedCount: failedEmails.length,
    });

    return formatBroadcastOutcome(totalCount, sentCount, failedEmails);
  } catch (error) {
    logger.error('Error in sendNewsletterBroadcast', error as Error);
    if (error instanceof AdminAuthError) {
      return { success: false, error: 'Unauthorized' };
    }
    return { success: false, error: 'Unexpected error sending newsletter broadcast' };
  }
}
