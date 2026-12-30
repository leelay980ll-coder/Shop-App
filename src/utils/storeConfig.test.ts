import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_OWNER_STATS_ITEMS,
  DEFAULT_PAYMENT_ACCOUNTS,
  DEFAULT_STORE_CATEGORIES,
  addBannedUser,
  coinsToEstimatedUsd,
  coinsToMmk,
  formatMmk,
  mmkToCoins,
  computeCompletedRate,
  computeUpdatedStatsAfterOrder,
  formatPaymentAccountDisplay,
  getEffectiveCoinPackages,
  getEffectiveOwnerStats,
  getEffectivePaymentAccounts,
  getEffectiveStoreCategories,
  isUserBanned,
  normalizeCategorySlug,
  normalizeSupportLink,
  removeBannedUser,
  resolveLocalizedLabel,
  resolveOwnerStatValue,
  resolvePaymentProviderLabel,
} from './storeConfig';
import { getTranslations } from './i18n';

const sampleStats = {
  totalRevenueUsd: 123.45,
  totalRevenueMmk: 86415,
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
  assert.equal(resolveOwnerStatValue(DEFAULT_OWNER_STATS_ITEMS[0], sampleStats, 9), '86,415 MMK');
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

test('payment account helpers fall back to defaults and format display strings cleanly', () => {
  assert.equal(getEffectivePaymentAccounts([]).length, DEFAULT_PAYMENT_ACCOUNTS.length);
  const custom = [
    { id: 'aya', providerName: 'AYA Pay', accountNumber: '09441122334', accountName: 'Su Su' },
  ];
  assert.equal(getEffectivePaymentAccounts(custom).length, 1);
  assert.equal(formatPaymentAccountDisplay(custom[0]), '09441122334 (Su Su)');
  assert.equal(
    formatPaymentAccountDisplay({ id: 'cb', providerName: 'CB Pay', accountNumber: '09111', accountName: '' }),
    '09111'
  );
  assert.equal(resolvePaymentProviderLabel('aya', custom), 'AYA Pay');
  assert.equal(resolvePaymentProviderLabel('wave', custom), 'Wave Pay');
  assert.equal(resolvePaymentProviderLabel('custom', custom), 'CUSTOM');
});

test('normalizeSupportLink converts @username and t.me links and rejects unsafe schemes', () => {
  assert.equal(normalizeSupportLink('@my_tg_channel'), 'https://t.me/my_tg_channel');
  assert.equal(normalizeSupportLink('t.me/+AbCdEf123'), 'https://t.me/+AbCdEf123');
  assert.equal(normalizeSupportLink('https://t.me/my_group'), 'https://t.me/my_group');
  assert.equal(normalizeSupportLink('javascript:alert(1)'), '');
  assert.equal(normalizeSupportLink('   '), '');
});

test('getEffectiveCoinPackages falls back to defaults and preserves owner overrides', () => {
  assert.ok(getEffectiveCoinPackages([]).length >= 5);
  const custom = [{ id: 'c-vip', coins: 500, priceKyat: 15000, bonus: 'VIP' }];
  assert.deepEqual(getEffectiveCoinPackages(custom), custom);
});

test('Ban and Unban helpers match by telegramId or @username and avoid duplicates', () => {
  let list = addBannedUser([], { telegramId: '12345', username: '@spammer', reason: 'Spam' });
  assert.equal(list.length, 1);
  // Duplicate by username is ignored
  list = addBannedUser(list, { username: 'SPAMMER' });
  assert.equal(list.length, 1);

  assert.ok(isUserBanned({ telegramId: '12345', username: 'other' }, list));
  assert.ok(isUserBanned({ telegramId: '99999', username: 'spammer' }, list));
  assert.equal(isUserBanned({ telegramId: '99999', username: 'good_user' }, list), null);

  list = removeBannedUser(list, { username: '@spammer' });
  assert.equal(list.length, 0);
});

test('coinsToEstimatedUsd and live stats helpers update order count, revenue, and completion rate', () => {
  assert.equal(coinsToEstimatedUsd(300), 15);
  const orders = [
    {
      id: '1',
      orderNumber: 'TG-1',
      productName: 'A',
      category: 'telegram',
      buyerTelegramUsername: 'u1',
      buyerTelegramId: '1',
      targetUsernameOrNumber: '@u1',
      amountUsd: 10,
      amountTon: 2,
      amountCoins: 200,
      paymentMethod: 'coin' as const,
      status: 'completed' as const,
      createdAt: '',
    },
    {
      id: '2',
      orderNumber: 'TP-2',
      productName: '+300 Coins',
      category: 'coin-topup',
      buyerTelegramUsername: 'u1',
      buyerTelegramId: '1',
      targetUsernameOrNumber: '@u1',
      amountUsd: 15,
      amountTon: 0,
      amountCoins: 300,
      paymentMethod: 'coin' as const,
      status: 'pending' as const,
      createdAt: '',
    },
  ];
  assert.equal(computeCompletedRate(orders), 50);
  const nextStats = computeUpdatedStatsAfterOrder(sampleStats, orders, 15, 6);
  assert.equal(nextStats.totalOrders, 13);
  assert.equal(nextStats.totalRevenueUsd, 138.45);
  assert.equal(nextStats.completedRate, 50);
});
