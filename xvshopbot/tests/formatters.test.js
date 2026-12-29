import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMarkdownTable,
  coinsToEstimatedUsd,
  computeStoreStatsSummary,
  escapeHtml,
  normalizeHttpsAppUrl,
  normalizeTelegramLink,
  parseAdminNumberArg,
} from '../tgcloud/lib/formatters.js';

test('normalizeTelegramLink converts handles, t.me paths, and https URLs safely', () => {
  assert.equal(normalizeTelegramLink('@myanmar_telegram_store'), 'https://t.me/myanmar_telegram_store');
  assert.equal(normalizeTelegramLink('t.me/my_group_mm'), 'https://t.me/my_group_mm');
  assert.equal(normalizeTelegramLink('https://t.me/test_chan'), 'https://t.me/test_chan');
  assert.equal(normalizeTelegramLink('javascript:alert(1)'), '');
});

test('normalizeHttpsAppUrl enforces https only', () => {
  assert.equal(
    normalizeHttpsAppUrl('https://telegramshopapp.vercel.app'),
    'https://telegramshopapp.vercel.app/'
  );
  assert.equal(normalizeHttpsAppUrl('http://example.com'), '');
  assert.equal(normalizeHttpsAppUrl('not-a-url'), '');
});

test('buildMarkdownTable escapes pipes and newlines in cells', () => {
  const md = buildMarkdownTable(['Item', 'Price'], [['Premium | 1Y\nPromo', '580 🪙']]);
  assert.equal(
    md,
    '| Item | Price |\n| --- | --- |\n| Premium / 1Y Promo | 580 🪙 |'
  );
});

test('computeStoreStatsSummary calculates revenue, total orders, and success rate accurately', () => {
  const stats = computeStoreStatsSummary(
    [
      { status: 'completed', amountUsd: 28.5 },
      { status: 'completed', amountUsd: coinsToEstimatedUsd(100) },
      { status: 'pending', amountUsd: 11.0 },
      { status: 'cancelled', amountUsd: 50.0 },
    ],
    6
  );
  assert.deepEqual(stats, {
    totalRevenueUsd: 44.5,
    totalOrders: 4,
    activeProducts: 6,
    completedRate: 50,
  });
});

test('parseAdminNumberArg rejects non-integers and accepts positive/negative ints', () => {
  assert.equal(parseAdminNumberArg('500'), 500);
  assert.equal(parseAdminNumberArg('-150'), -150);
  assert.equal(parseAdminNumberArg('12.5'), null);
  assert.equal(parseAdminNumberArg('abc'), null);
});

test('escapeHtml escapes angle brackets and ampersands', () => {
  assert.equal(escapeHtml('<script>a&b</script>'), '&lt;script&gt;a&amp;b&lt;/script&gt;');
});
