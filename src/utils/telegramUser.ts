export interface TelegramWebAppUser {
  id?: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface ParsedTelegramProfile {
  telegramId?: string;
  username?: string;
  fullName?: string;
  photoUrl?: string;
}

/**
 * Validates that a profile photo URL uses a safe http/https scheme.
 */
export function sanitizePhotoUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Safely extracts profile fields from Telegram.WebApp.initDataUnsafe.user.
 */
export function extractTelegramUser(
  user?: TelegramWebAppUser | null
): ParsedTelegramProfile {
  if (!user || typeof user !== 'object') return {};

  const telegramId =
    user.id !== undefined && user.id !== null && String(user.id).trim() !== ''
      ? String(user.id).trim()
      : undefined;

  const username =
    typeof user.username === 'string' && user.username.trim() !== ''
      ? user.username.replace(/^@/, '').trim()
      : undefined;

  const first = typeof user.first_name === 'string' ? user.first_name.trim() : '';
  const last = typeof user.last_name === 'string' ? user.last_name.trim() : '';
  const combinedName = [first, last].filter(Boolean).join(' ').trim();
  const fullName = combinedName || undefined;

  const photoUrl = sanitizePhotoUrl(user.photo_url);

  return {
    telegramId,
    username,
    fullName,
    photoUrl,
  };
}

/**
 * Returns true strictly when a real Telegram user ID is present.
 */
export function hasRealTelegramUser(user?: TelegramWebAppUser | null): boolean {
  const parsed = extractTelegramUser(user);
  return Boolean(parsed.telegramId);
}

/**
 * Fallback parser for Telegram's #tgWebAppData=... URL hash parameter
 * in case WebView populates the hash before initDataUnsafe.
 */
export function parseTelegramUserFromHash(hash?: string | null): TelegramWebAppUser | undefined {
  if (!hash || typeof hash !== 'string') return undefined;
  const cleanHash = hash.replace(/^#/, '');
  if (!cleanHash.includes('tgWebAppData=')) return undefined;
  try {
    const outer = new URLSearchParams(cleanHash);
    const tgDataRaw = outer.get('tgWebAppData');
    if (!tgDataRaw) return undefined;
    const inner = new URLSearchParams(tgDataRaw);
    const userJson = inner.get('user');
    if (!userJson) return undefined;
    const parsed = JSON.parse(userJson) as TelegramWebAppUser;
    return hasRealTelegramUser(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Returns a clean 1-2 character avatar fallback string from a user's display name.
 * Uses Intl.Segmenter when available so Burmese combining marks are never split mid-syllable.
 */
export function getAvatarInitials(fullName?: string | null): string {
  const clean = (fullName ?? '').trim();
  if (!clean) return 'U';

  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const first = [...segmenter.segment(parts[0])][0]?.segment ?? '';
      const second = [...segmenter.segment(parts[1])][0]?.segment ?? '';
      return `${first}${second}`.toUpperCase();
    }
    const graphemes = [...segmenter.segment(clean)].map((s) => s.segment);
    return graphemes.slice(0, 2).join('').toUpperCase();
  }

  return clean.slice(0, 2).toUpperCase();
}
