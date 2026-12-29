import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_OWNER_STATS_ITEMS,
  DEFAULT_STORE_CATEGORIES,
  getEffectiveOwnerStats,
  getEffectiveStoreCategories,
  normalizeCategorySlug,
  resolveLocalizedLabel,
  resolveOwnerStatValue,
} from './storeConfig';
import { getTranslations } from './i18n';

const sampleStats = {
  totalRevenueUsd: 123.45,
  totalOrders: 12,
  activeProducts: 6,
  completedRate: 99.1,
};

test('resolveLocalizedLabel switches cleanly between Burmese and English with fallbacks', () => {
  assert.equal(resolveLocalizedLabel('my', 'စတိုး', 'Store'), 'စတိုး');
  assert.equal(resolveLocalizedLabel('en', 'စတိုး', 'Store'), 'Store');
  assert.equal(resolveLocalizedLabel('en', 'မြန်မာသီးသန့်', ''), 'မြန်မာသီးသန့်');
  assert.equal(resolveLocalizedLabel('my', '', 'English Only'), 'English Only');
});

test('resolveOwnerStatValue uses live builtin metrics unless owner overrides value', () => {
  assert.equal(resolveOwnerStatValue(DEFAULT_OWNER_STATS_ITEMS[0], sampleStats, 9), '$123.45');
  assert.equal(resolveOwnerStatValue(DEFAULT_OWNER_STATS_ITEMS[1], sampleStats, 9), '12');
  assert.equal(resolveOwnerStatValue(DEFAULT_OWNER_STATS_ITEMS[2], sampleStats, 9), '9');
  assert.equal(resolveOwnerStatValue(DEFAULT_OWNER_STATS_ITEMS[3], sampleStats, 9), '99.1%');

  const overridden = { ...DEFAULT_OWNER_STATS_ITEMS[0], value: '500K MMK' };
  assert.equal(resolveOwnerStatValue(overridden, sampleStats, 9), '500K MMK');

  const customEmpty = {
    id: 'custom-1',
    labelMy: 'VIP အဖွဲ့ဝင်',
    labelEn: 'VIP Members',
    accent: 'cyan' as const,
  };
  assert.equal(resolveOwnerStatValue(customEmpty, sampleStats, 9), '—');
});

test('getEffectiveOwnerStats and getEffectiveStoreCategories fall back to defaults when empty', () => {
  assert.equal(getEffectiveOwnerStats([]).length, 4);
  assert.equal(getEffectiveStoreCategories(undefined).length, DEFAULT_STORE_CATEGORIES.length);
  const customCats = [{ id: 'all', labelMy: 'အားလုံး', labelEn: 'All', isBuiltin: true }];
  assert.equal(getEffectiveStoreCategories(customCats).length, 1);
});

test('normalizeCategorySlug builds safe lowercase IDs', () => {
  assert.equal(normalizeCategorySlug('  VIP Games! '), 'vip-games');
  assert.ok(normalizeCategorySlug('အသစ်').startsWith('cat-'));
});

test('getTranslations returns distinct Burmese and English copy', () => {
  assert.equal(getTranslations('my').navStore, 'စတိုး');
  assert.equal(getTranslations('en').navStore, 'Store');
  assert.equal(getTranslations(undefined).navProfile, 'ကိုယ်ပိုင်');
});
