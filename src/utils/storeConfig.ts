import {
  COIN_PACKAGES,
  type AppLanguage,
  type BannedUserRecord,
  type CoinTopupPackage,
  type OrderRecord,
  type PaymentAccountItem,
  type StoreCategoryItem,
  type StoreStats,
  type TopStatItem,
} from '../types';

export const DEFAULT_OWNER_STATS_ITEMS: TopStatItem[] = [
  {
    id: 'stat-revenue',
    labelMy: 'စုစုပေါင်း ဝင်ငွေ',
    labelEn: 'Total Revenue',
    accent: 'emerald',
    builtinKey: 'revenue',
  },
  {
    id: 'stat-orders',
    labelMy: 'စုစုပေါင်း အော်ဒါ',
    labelEn: 'Total Orders',
    accent: 'cyan',
    builtinKey: 'orders',
  },
  {
    id: 'stat-products',
    labelMy: 'ရောင်းရန်ရှိ ပစ္စည်း',
    labelEn: 'Active Products',
    accent: 'indigo',
    builtinKey: 'products',
  },
  {
    id: 'stat-rate',
    labelMy: 'အောင်မြင်မှုနှုန်း',
    labelEn: 'Success Rate',
    accent: 'amber',
    builtinKey: 'rate',
  },
];

export const DEFAULT_STORE_CATEGORIES: StoreCategoryItem[] = [
  { id: 'all', labelMy: 'အားလုံး', labelEn: 'All', isBuiltin: true },
  { id: 'telegram', labelMy: 'ပရီမီယံ', labelEn: 'Premium', isBuiltin: true },
  { id: 'stars', labelMy: 'စတား (Stars)', labelEn: 'Stars', isBuiltin: true },
  { id: 'ton', labelMy: 'တန် (TON)', labelEn: 'TON', isBuiltin: true },
  { id: 'boost', labelMy: 'ဘို့စ့် (Boost)', labelEn: 'Boost', isBuiltin: true },
];

export function resolveLocalizedLabel(
  lang: AppLanguage,
  labelMy: string,
  labelEn: string
): string {
  const my = (labelMy ?? '').trim();
  const en = (labelEn ?? '').trim();
  if (lang === 'en') {
    return en || my;
  }
  return my || en;
}

export function resolveOwnerStatValue(
  item: TopStatItem,
  stats: StoreStats,
  productCount: number
): string {
  const override = (item.value ?? '').trim();
  if (override) return override;

  switch (item.builtinKey) {
    case 'revenue': {
      const mmk = typeof stats.totalRevenueMmk === 'number' && stats.totalRevenueMmk > 0 ? stats.totalRevenueMmk : Math.round((stats.totalRevenueUsd || 0) * 700);
      return formatMmk(mmk);
    }
    case 'orders':
      return String(stats.totalOrders);
    case 'products':
      return String(productCount);
    case 'rate':
      return `${stats.completedRate}%`;
    default:
      return '—';
  }
}

export function normalizeCategorySlug(raw: string): string {
  const clean = (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || `cat-${Date.now().toString(36)}`;
}

export function getEffectiveOwnerStats(saved?: TopStatItem[]): TopStatItem[] {
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  return DEFAULT_OWNER_STATS_ITEMS;
}

export const DEFAULT_PAYMENT_ACCOUNTS: PaymentAccountItem[] = [
  {
    id: 'kpay',
    providerName: 'KBZ Pay',
    accountNumber: '09971234567',
    accountName: 'Kyaw Zin Win',
  },
  {
    id: 'wave',
    providerName: 'Wave Pay',
    accountNumber: '09798765432',
    accountName: 'Kyaw Zin Win',
  },
];

export function getEffectiveStoreCategories(saved?: StoreCategoryItem[]): StoreCategoryItem[] {
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  return DEFAULT_STORE_CATEGORIES;
}

export function getEffectivePaymentAccounts(saved?: PaymentAccountItem[]): PaymentAccountItem[] {
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  return DEFAULT_PAYMENT_ACCOUNTS;
}

export function formatPaymentAccountDisplay(account: PaymentAccountItem): string {
  const num = (account.accountNumber ?? '').trim();
  const holder = (account.accountName ?? '').trim();
  if (num && holder) return `${num} (${holder})`;
  return num || holder || '—';
}

export function resolvePaymentProviderLabel(
  providerId: string,
  accounts: PaymentAccountItem[]
): string {
  const found = accounts.find((acc) => acc.id === providerId);
  if (found) return found.providerName;
  if (providerId === 'kpay') return 'KBZ Pay';
  if (providerId === 'wave') return 'Wave Pay';
  return providerId.toUpperCase();
}

/**
 * Normalizes Telegram channel/group links so @username, t.me/..., and https://... all work.
 */
export function normalizeSupportLink(raw?: string | null): string {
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

export function getEffectiveCoinPackages(saved?: CoinTopupPackage[]): CoinTopupPackage[] {
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  return COIN_PACKAGES;
}

export const COIN_MMK_RATE_COINS = 100;
export const COIN_MMK_RATE_VALUE = 3500;
export const MMK_PER_COIN = COIN_MMK_RATE_VALUE / COIN_MMK_RATE_COINS;
export function coinsToMmk(coins: number): number { const safe = Number.isFinite(coins) ? Math.max(0, coins) : 0; return Math.round(safe * MMK_PER_COIN); }
export function mmkToCoins(mmk: number): number { const safe = Number.isFinite(mmk) ? Math.max(0, mmk) : 0; return Math.max(0, Math.round(safe / MMK_PER_COIN)); }
export function formatMmk(amount: number): string { const safe = Number.isFinite(amount) ? Math.round(amount) : 0; return `${safe.toLocaleString('en-US')} MMK`; }
export function getProductMmk(item: { priceMmk?: number; priceCoins?: number }): number { return typeof item.priceMmk === 'number' && item.priceMmk > 0 ? Math.round(item.priceMmk) : coinsToMmk(item.priceCoins ?? 0); }
export function getOrderMmk(ord: { amountMmk?: number; amountCoins?: number }): number { return typeof ord.amountMmk === 'number' && ord.amountMmk > 0 ? Math.round(ord.amountMmk) : coinsToMmk(ord.amountCoins ?? 0); }

export function coinsToEstimatedUsd(coins: number): number {
  const safe = Number.isFinite(coins) ? Math.max(0, coins) : 0;
  return Number((safe * 0.05).toFixed(2));
}

export function computeCompletedRate(orders: OrderRecord[], fallbackRate = 98.2): number {
  if (!Array.isArray(orders) || orders.length === 0) return fallbackRate;
  const completedCount = orders.filter((o) => o.status === 'completed').length;
  const rate = (completedCount / orders.length) * 100;
  return Number(rate.toFixed(1));
}

export function computeUpdatedStatsAfterOrder(
  prevStats: StoreStats,
  orders: OrderRecord[],
  addedRevenueUsd: number,
  productCount: number,
  addedRevenueMmk?: number
): StoreStats {
  const prevMmk = typeof prevStats.totalRevenueMmk === 'number' && prevStats.totalRevenueMmk > 0 ? prevStats.totalRevenueMmk : Math.round((prevStats.totalRevenueUsd || 0) * 700);
  const deltaMmk = typeof addedRevenueMmk === 'number' ? Math.round(addedRevenueMmk) : Math.round((addedRevenueUsd || 0) * 700);
  return {
    totalRevenueUsd: Number((Math.max(0, prevStats.totalRevenueUsd + addedRevenueUsd)).toFixed(2)),
    totalRevenueMmk: Math.max(0, prevMmk + deltaMmk),
    totalOrders: Math.max(0, prevStats.totalOrders + 1),
    activeProducts: Math.max(0, productCount),
    completedRate: computeCompletedRate(orders, prevStats.completedRate),
  };
}

export function normalizeTgHandle(raw?: string | null): string {
  return (raw ?? '').replace(/^@+/, '').trim().toLowerCase();
}

export function isUserBanned(
  profile: { telegramId?: string; username?: string },
  bannedUsers?: BannedUserRecord[]
): BannedUserRecord | null {
  if (!Array.isArray(bannedUsers) || bannedUsers.length === 0) return null;
  const tgId = (profile.telegramId ?? '').trim();
  const handle = normalizeTgHandle(profile.username);
  for (const entry of bannedUsers) {
    const entryId = (entry.telegramId ?? '').trim();
    const entryHandle = normalizeTgHandle(entry.username);
    if (tgId && entryId && tgId === entryId) return entry;
    if (handle && entryHandle && handle === entryHandle) return entry;
  }
  return null;
}

export function addBannedUser(
  list: BannedUserRecord[] | undefined,
  input: { telegramId?: string; username?: string; fullName?: string; reason?: string }
): BannedUserRecord[] {
  const current = Array.isArray(list) ? list : [];
  const telegramId = (input.telegramId ?? '').trim() || undefined;
  const username = (input.username ?? '').replace(/^@+/, '').trim() || undefined;
  if (!telegramId && !username) return current;

  const already = isUserBanned({ telegramId, username }, current);
  if (already) return current;

  const entry: BannedUserRecord = {
    id: `ban-${Date.now().toString(36)}-${Math.floor(100 + Math.random() * 900)}`,
    telegramId,
    username,
    fullName: (input.fullName ?? '').trim() || undefined,
    reason: (input.reason ?? '').trim() || undefined,
    bannedAt: new Date().toISOString(),
  };
  return [entry, ...current];
}

export function removeBannedUser(
  list: BannedUserRecord[] | undefined,
  target: { id?: string; telegramId?: string; username?: string }
): BannedUserRecord[] {
  const current = Array.isArray(list) ? list : [];
  const tgId = (target.telegramId ?? '').trim();
  const handle = normalizeTgHandle(target.username);
  return current.filter((entry) => {
    if (target.id && entry.id === target.id) return false;
    const entryId = (entry.telegramId ?? '').trim();
    const entryHandle = normalizeTgHandle(entry.username);
    if (tgId && entryId && tgId === entryId) return false;
    if (handle && entryHandle && handle === entryHandle) return false;
    return true;
  });
}
