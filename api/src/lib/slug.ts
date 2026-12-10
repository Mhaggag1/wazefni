import { createHash } from 'node:crypto';
import { normalizeText } from './text';

export function slugify(input: string): string {
  return input
    .toString()
    .trim()
    .toLowerCase()
    .replace(/['"’‘]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
    .replace(/-+$/g, '');
}

export function shortHash(input: string, length = 6): string {
  return createHash('sha1').update(input).digest('hex').slice(0, length);
}

/** slug فريد ومقروء: "مطور-angular-3f9a1c" */
export function uniqueSlug(base: string, seed: string): string {
  const core = slugify(base) || 'job';
  return `${core}-${shortHash(seed)}`;
}

/** بصمة كشف التكرار — تتجاهل فروق التنسيق والحروف العربية */
export function fingerprintOf(parts: Array<string | null | undefined>): string {
  const normalized = parts
    .map((part) => (part ? normalizeText(part) : ''))
    .join('|');
  return createHash('sha1').update(normalized).digest('hex');
}
