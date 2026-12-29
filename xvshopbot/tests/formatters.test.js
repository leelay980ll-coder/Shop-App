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
  parseTgEmojiInput,
  quoteBlock,
  renderSlotEmoji,
  renderTelegramEntitiesToHtml,
  stripCustomEmojiTags,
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

test('renderSlotEmoji renders owner custom tg-emoji safely and strips cleanly on fallback', () => {
  const settings = {
    customEmojis: {
      brand: { id: '5368324170671202286', fallback: '💎' },
      coin: { id: 'bad_id_not_numeric', fallback: '🪙' },
    },
  };
  assert.equal(
    renderSlotEmoji('brand', settings),
    '<tg-emoji emoji-id="5368324170671202286">💎</tg-emoji>'
  );
  assert.equal(renderSlotEmoji('coin', settings), '🪙');
  assert.equal(renderSlotEmoji('brand', settings, false), '💎');
  assert.equal(
    stripCustomEmojiTags('Hello <tg-emoji emoji-id="5368324170671202286">💎</tg-emoji>!'),
    'Hello 💎!'
  );
});

test('parseTgEmojiInput extracts custom emoji from Telegram entities, tag markup, or raw ID', () => {
  const fromEntity = parseTgEmojiInput('💎', [
    { type: 'custom_emoji', offset: 0, length: 2, custom_emoji_id: '5368324170671202286' },
  ]);
  assert.deepEqual(fromEntity, { id: '5368324170671202286', fallback: '💎' });

  const fromTag = parseTgEmojiInput('<tg-emoji emoji-id="5420315771991497307">👑</tg-emoji>');
  assert.deepEqual(fromTag, { id: '5420315771991497307', fallback: '👑' });

  const fromRawId = parseTgEmojiInput('5420315771991497307 🔥');
  assert.deepEqual(fromRawId, { id: '5420315771991497307', fallback: '🔥' });

  assert.equal(parseTgEmojiInput('not an emoji'), null);
});

test('renderTelegramEntitiesToHtml preserves custom emojis while escaping HTML injection', () => {
  const msg = '/setquote 🎉 VIP <Promo>';
  const html = renderTelegramEntitiesToHtml(
    msg,
    [{ type: 'custom_emoji', offset: 10, length: 2, custom_emoji_id: '5368324170671202286' }],
    '/setquote '.length
  );
  assert.equal(
    html,
    '<tg-emoji emoji-id="5368324170671202286">🎉</tg-emoji> VIP &lt;Promo&gt;'
  );
});

test('quoteBlock wraps structured content cleanly with expandable option', () => {
  assert.equal(quoteBlock(['Line 1', '', 'Line 2']), '<blockquote>Line 1\nLine 2</blockquote>');
  assert.equal(
    quoteBlock(['A', 'B'], { expandable: true }),
    '<blockquote expandable>A\nB</blockquote>'
  );
});
