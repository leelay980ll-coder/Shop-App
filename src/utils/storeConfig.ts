import type { AppLanguage, StoreCategoryItem, StoreStats, TopStatItem } from '../types';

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
    case 'revenue':
      return `$${stats.totalRevenueUsd.toFixed(2)}`;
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

export function getEffectiveStoreCategories(saved?: StoreCategoryItem[]): StoreCategoryItem[] {
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  return DEFAULT_STORE_CATEGORIES;
}
