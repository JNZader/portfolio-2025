/**
 * Constantes globales del proyecto
 */

export type { SiteConfig } from '../config/site-config';
export { SITE_CONFIG } from '../config/site-config';
export type { Skill, SkillsData } from './skills';
export { SKILLS_DATA, SKILLS_DATA_HOME } from './skills';

// Regex patterns (designed to prevent ReDoS attacks)
export const REGEX_PATTERNS = {
  // RFC 5321 compliant email regex - use with length check (max 254 chars)
  // Requires TLD (e.g., .com, .org) to be valid
  email:
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9][a-zA-Z0-9-]*(?:\.[a-zA-Z0-9][a-zA-Z0-9-]*)*\.[a-zA-Z]{2,}$/,
  url: /^https?:\/\/.+/,
  slug: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  hexColor: /^#(?:[A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/,
} as const;
