import { z } from 'zod';
import { REGEX_PATTERNS } from '@/lib/constants';

/**
 * Schema para solicitud de exportación de datos (mensajes como keys de `Gdpr`)
 */
export const dataExportSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'errorEmailRequired')
    .max(254, 'errorEmailTooLong')
    .regex(REGEX_PATTERNS.email, 'errorEmailInvalid'),
});

export type DataExportInput = z.infer<typeof dataExportSchema>;

/**
 * Schema para solicitud de eliminación de datos (mensajes como keys de `Gdpr`)
 */
export const dataDeletionSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'errorEmailRequired')
    .max(254, 'errorEmailTooLong')
    .regex(REGEX_PATTERNS.email, 'errorEmailInvalid'),
  confirmation: z.literal(true, {
    error: 'errorConfirmRequired',
  }),
  reason: z.string().max(500, 'errorReasonTooLong').optional(),
});

export type DataDeletionInput = z.infer<typeof dataDeletionSchema>;

/**
 * Schema para consentimiento de cookies
 */
export const cookieConsentSchema = z.object({
  essential: z.literal(true), // Always true
  analytics: z.boolean(),
  marketing: z.boolean(),
});

export type CookieConsentInput = z.infer<typeof cookieConsentSchema>;
