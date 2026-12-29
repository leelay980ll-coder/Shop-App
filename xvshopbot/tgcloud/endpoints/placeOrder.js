import { EndpointError, tasks } from 'sdk';
import { buildMarkdownTable, escapeHtml } from '../lib/formatters.js';
import { placeCoinOrder, upsertTelegramUser } from '../lib/storeService.js';

export default async function (input, ctx) {
  const tgUser = ctx?.initData?.user;
  if (!tgUser || !tgUser.id) {
    throw new EndpointError('Telegram authentication required', { code: 'UNAUTHORIZED' });
  }

  const productSlug = String(input?.productSlug || '').trim();
  const targetInfo = String(input?.targetInfo || '').trim();
  const txKey = String(input?.txKey || '').trim() || undefined;
  if (!productSlug) {
    throw new EndpointError('Missing productSlug', { code: 'INVALID_INPUT' });
  }

  const botUser = await upsertTelegramUser(tgUser);
  const res = await placeCoinOrder({
    buyerTgId: botUser.tgId,
    productSlug,
    targetInfo,
    txKey,
  });

  if (!res.ok) {
    throw new EndpointError(
      res.error === 'INSUFFICIENT_COINS' ? 'Insufficient coin balance' : 'Unable to place order',
      { code: res.error }
    );
  }

  try {
    await tasks.enqueue('notifyOwners', {
      markdown: [
        `# 🛒 Mini App Order (${res.order.orderNumber})`,
        '',
        buildMarkdownTable(
          ['Field', 'Detail'],
          [
            ['Buyer', `${botUser.fullName} (@${botUser.username || botUser.tgId})`],
            ['Product', res.product.name],
            ['Target', res.order.targetInfo],
            ['Coins', `${res.order.amountCoins} 🪙 ($${res.order.amountUsd})`],
          ]
        ),
      ].join('\n'),
      html: `<b>🛒 Mini App Order #${escapeHtml(res.order.orderNumber)}</b>\n${escapeHtml(res.product.name)}`,
      inlineKeyboard: [
        [
          { text: '✅ Complete Order', callback_data: `complete_order:${res.order.id}` },
          { text: '❌ Cancel', callback_data: `cancel_order:${res.order.id}` },
        ],
      ],
    });
  } catch {
    /* non-blocking notification */
  }

  return { order: res.order, balanceCoins: res.user.balanceCoins };
}
