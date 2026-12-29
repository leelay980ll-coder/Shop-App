/**
 * Pure formatting and validation helpers (zero SDK dependency so unit tests run directly with node --test).
 */

export const DEFAULT_STORE_SETTINGS = {
  storeName: 'မြန်မာ Telegram စတိုး',
  miniAppUrl: 'https://telegramshopapp.vercel.app',
  supportChannelLink: 'https://t.me/myanmar_telegram_store',
  supportGroupLink: '',
  completedRateFallback: 98.2,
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
