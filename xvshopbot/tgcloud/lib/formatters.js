/**
 * Pure formatting and validation helpers (zero SDK dependency so unit tests run directly with node --test).
 */

export const EMOJI_SLOTS = [
  { slot: 'brand', label: 'Brand / Header', defaultEmoji: '💎' },
  { slot: 'coin', label: 'Coin / Balance', defaultEmoji: '🪙' },
  { slot: 'shop', label: 'Shop / Catalog', defaultEmoji: '🛒' },
  { slot: 'order', label: 'Orders / History', defaultEmoji: '📦' },
  { slot: 'success', label: 'Success / Approve', defaultEmoji: '✅' },
  { slot: 'owner', label: 'Owner / Crown', defaultEmoji: '👑' },
  { slot: 'support', label: 'Support / Chat', defaultEmoji: '💬' },
  { slot: 'sparkle', label: 'Highlight / Sparkle', defaultEmoji: '✨' },
  { slot: 'alert', label: 'Warning / Ban', defaultEmoji: '🚫' },
];

export const EMOJI_SLOT_MAP = Object.fromEntries(
  EMOJI_SLOTS.map((item) => [item.slot, item])
);

export const DEFAULT_STORE_SETTINGS = {
  storeName: 'မြန်မာ Telegram စတိုး',
  miniAppUrl: 'https://telegramshopapp.vercel.app',
  supportChannelLink: 'https://t.me/myanmar_telegram_store',
  supportGroupLink: '',
  completedRateFallback: 98.2,
  customEmojis: {},
  welcomeQuoteHtml: '',
};

export const CATEGORY_LABELS = {
  all: 'အားလုံး (All)',
  telegram: 'ပရီမီယံ & Bot',
  stars: 'Stars',
  ton: 'TON',
  boost: 'Boost',
};

export function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function sanitizeRichCell(raw) {
  return String(raw ?? '')
    .replace(/\|/g, '/')
    .replace(/\r?\n/g, ' ')
    .trim();
}

export function isValidCustomEmojiId(rawId) {
  return /^\d{10,25}$/.test(String(rawId ?? '').trim());
}

export function renderSlotEmoji(slot, settings, useCustomEmoji = true) {
  const def = EMOJI_SLOT_MAP[slot] || { defaultEmoji: '✨' };
  const entry = settings?.customEmojis?.[slot];
  if (useCustomEmoji && entry && isValidCustomEmojiId(entry.id)) {
    const fallback = escapeHtml((entry.fallback || def.defaultEmoji).trim() || def.defaultEmoji);
    return `<tg-emoji emoji-id="${String(entry.id).trim()}">${fallback}</tg-emoji>`;
  }
  return def.defaultEmoji;
}

export function stripCustomEmojiTags(html) {
  return String(html ?? '').replace(
    /<tg-emoji\b[^>]*>([\s\S]*?)<\/tg-emoji>/gi,
    '$1'
  );
}

/**
 * Extracts a single Telegram Premium Custom Emoji from either message.entities,
 * `<tg-emoji emoji-id="...">x</tg-emoji>` markup, or `<id> [fallback]` input.
 */
export function parseTgEmojiInput(rawText, entities = [], defaultFallback = '💎') {
  const text = String(rawText ?? '');
  const list = Array.isArray(entities) ? entities : [];

  for (const ent of list) {
    if (ent?.type === 'custom_emoji' && isValidCustomEmojiId(ent.custom_emoji_id)) {
      const start = Math.max(0, Number(ent.offset) || 0);
      const len = Math.max(0, Number(ent.length) || 0);
      const span = text.slice(start, start + len).trim() || defaultFallback;
      return {
        id: String(ent.custom_emoji_id).trim(),
        fallback: span.slice(0, 8),
      };
    }
  }

  const tagMatch = text.match(
    /<tg-emoji\s+emoji-id=["'](\d{10,25})["']\s*>([^<]{1,8})<\/tg-emoji>/i
  );
  if (tagMatch) {
    return {
      id: tagMatch[1].trim(),
      fallback: tagMatch[2].trim() || defaultFallback,
    };
  }

  const idMatch = text.trim().match(/^(\d{10,25})(?:\s+([^\s<>]{1,8}))?$/);
  if (idMatch) {
    return {
      id: idMatch[1].trim(),
      fallback: (idMatch[2] || defaultFallback).trim(),
    };
  }

  return null;
}

/**
 * Safely converts an Owner's raw Telegram text + `custom_emoji` entities (and optional
 * inline `<tg-emoji emoji-id="...">x</tg-emoji>` tags) into escaped Telegram HTML.
 */
export function renderTelegramEntitiesToHtml(rawText, entities = [], sliceStart = 0) {
  const fullText = String(rawText ?? '');
  const startOffset = Math.max(0, Number(sliceStart) || 0);
  const sliced = fullText.slice(startOffset);
  if (!sliced) return '';

  const emojiEntities = (Array.isArray(entities) ? entities : [])
    .filter(
      (ent) =>
        ent?.type === 'custom_emoji' &&
        isValidCustomEmojiId(ent.custom_emoji_id) &&
        Number(ent.offset) >= startOffset &&
        Number(ent.offset) + Number(ent.length) <= fullText.length
    )
    .sort((a, b) => a.offset - b.offset);

  if (emojiEntities.length === 0) {
    // Allow Owner-typed <tg-emoji emoji-id="...">fallback</tg-emoji> tags safely while escaping everything else
    const parts = [];
    const tagRegex = /<tg-emoji\s+emoji-id=["'](\d{10,25})["']\s*>([^<]{1,8})<\/tg-emoji>/gi;
    let cursor = 0;
    let match;
    while ((match = tagRegex.exec(sliced)) !== null) {
      if (match.index > cursor) {
        parts.push(escapeHtml(sliced.slice(cursor, match.index)));
      }
      parts.push(`<tg-emoji emoji-id="${match[1]}">${escapeHtml(match[2])}</tg-emoji>`);
      cursor = tagRegex.lastIndex;
    }
    if (cursor < sliced.length) {
      parts.push(escapeHtml(sliced.slice(cursor)));
    }
    return parts.join('');
  }

  let out = '';
  let relCursor = 0;
  for (const ent of emojiEntities) {
    const relStart = ent.offset - startOffset;
    const relEnd = relStart + ent.length;
    if (relStart < relCursor) continue;
    if (relStart > relCursor) {
      out += escapeHtml(sliced.slice(relCursor, relStart));
    }
    const fallbackChar = sliced.slice(relStart, relEnd) || '✨';
    out += `<tg-emoji emoji-id="${String(ent.custom_emoji_id).trim()}">${escapeHtml(fallbackChar)}</tg-emoji>`;
    relCursor = relEnd;
  }
  if (relCursor < sliced.length) {
    out += escapeHtml(sliced.slice(relCursor));
  }
  return out;
}

export function quoteBlock(lines, { expandable = false } = {}) {
  const body = (Array.isArray(lines) ? lines : [lines])
    .filter((line) => line !== null && line !== undefined && line !== '')
    .join('\n')
    .trim();
  if (!body) return '';
  return expandable
    ? `<blockquote expandable>${body}</blockquote>`
    : `<blockquote>${body}</blockquote>`;
}

export function normalizeTelegramLink(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('@')) {
    const handle = trimmed.replace(/^@+/, '').trim();
    return handle ? `https://t.me/${handle}` : '';
  }
  if (/^(t\.me|telegram\.me)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizeHttpsAppUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function coinsToEstimatedUsd(coins) {
  const safe = Number.isFinite(Number(coins)) ? Math.max(0, Number(coins)) : 0;
  return Number((safe * 0.05).toFixed(2));
}

export function formatMmk(amount) {
  const num = Number(amount) || 0;
  return `${num.toLocaleString('en-US')} ကျပ်`;
}

export function formatStatusBadge(status) {
  switch (status) {
    case 'completed':
    case 'approved':
      return '✅ Completed';
    case 'cancelled':
    case 'rejected':
      return '❌ Cancelled';
    default:
      return '⏳ Pending';
  }
}

export function buildMarkdownTable(headers, rows) {
  const headerLine = `| ${headers.map(sanitizeRichCell).join(' | ')} |`;
  const sepLine = `| ${headers.map(() => '---').join(' | ')} |`;
  const bodyLines = rows.map(
    (row) => `| ${row.map(sanitizeRichCell).join(' | ')} |`
  );
  return [headerLine, sepLine, ...bodyLines].join('\n');
}

export function computeStoreStatsSummary(allOrders, activeProductCount) {
  const list = Array.isArray(allOrders) ? allOrders : [];
  const totalOrders = list.length;
  const completedCount = list.filter((o) => o.status === 'completed').length;
  const revenueUsd = list
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.amountUsd) || 0), 0);
  const completedRate =
    totalOrders > 0 ? Number(((completedCount / totalOrders) * 100).toFixed(1)) : 100;

  return {
    totalRevenueUsd: Number(revenueUsd.toFixed(2)),
    totalOrders,
    activeProducts: Math.max(0, Number(activeProductCount) || 0),
    completedRate,
  };
}

export function parseAdminNumberArg(raw) {
  const cleaned = String(raw ?? '').trim();
  if (!/^-?\d+$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isSafeInteger(num) ? num : null;
}

export function generateOrderCode(prefix = 'TG') {
  return `${prefix}-${Math.floor(10000 + Math.random() * 90000)}`;
}
