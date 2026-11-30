import type { User } from 'firebase/auth';

export const RESTRICTED_TAB_ALLOWED_NAMES = [
  'Albani Mendes Felisbino',
  'José Bruno P. KLock',
  'Julio Cesar de Souza',
  'Secretaria Colégio Solução',
] as const;

const ALLOWED_NORMALIZED_NAMES = new Set<string>([
  'albani mendes felisbino',
  'jose bruno p klock',
  'jose bruno klock',
  'julio cesar de souza',
  'secretaria colegio solucao',
]);

const ALLOWED_EMAILS = new Set<string>([
  'jbruno.klock@gmail.com',
]);

/**
 * Normalizes a display name by removing diacritics, punctuation, extra whitespace, and casing.
 */
export function normalizeDisplayName(raw: string | null | undefined): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns true only when an authorized user is signed in (live session, not local mode).
 * Controls visibility and access to the "Sem Nota de EF / Pendentes" and "Removidos / Ajustados" tabs.
 */
export function canAccessRestrictedTabs(
  user: Pick<User, 'displayName' | 'email'> | null | undefined,
  demoMode: boolean
): boolean {
  if (!user || demoMode) return false;
  const email = String(user.email ?? '').trim().toLowerCase();
  if (email && ALLOWED_EMAILS.has(email)) return true;
  const normalized = normalizeDisplayName(user.displayName);
  return normalized.length > 0 && ALLOWED_NORMALIZED_NAMES.has(normalized);
}
