import { EndpointError, tasks } from 'sdk';
import { buildMarkdownTable, escapeHtml, formatMmk } from '../lib/formatters.js';
import { createTopupSubmission, upsertTelegramUser } from '../lib/storeService.js';

export default async function (input, ctx) {
  const tgUser = ctx?.initData?.user;
  if (!tgUser || !tgUser.id) {
    throw new EndpointError('Telegram authentication required', { code: 'UNAUTHORIZED' });
  }

  const packageSlug = String(input?.packageSlug || '').trim();
  const providerSlug = String(input?.providerSlug || '').trim();
  const transactionRef = String(input?.transactionRef || '').trim();

  if (!packageSlug || !providerSlug || transactionRef.length < 3) {
    throw new EndpointError('Package, provider, and transaction reference are required', {
      code: 'INVALID_INPUT',
    });
  }

  const botUser = await upsertTelegramUser(tgUser);
  const res = await createTopupSubmission({
    buyerTgId: botUser.tgId,
    packageSlug,
    providerSlug,
    transactionRef,
  });

  if (!res.ok) {
    throw new EndpointError('Unable to submit top-up request', { code: res.error });
  }

  try {
    await tasks.enqueue('notifyOwners', {
      markdown: [
        `# 💳 Mini App Top-up (${res.request.requestNumber})`,
        '',
        buildMarkdownTable(
          ['Field', 'Detail'],
          [
            ['Buyer', `${botUser.fullName} (@${botUser.username || botUser.tgId})`],
            ['Coins', `+${res.request.coins} 🪙`],
            ['Amount', formatMmk(res.request.priceKyat)],
            ['Provider', res.request.provider],
            ['Tx Ref', res.request.transactionRef],
          ]
        ),
      ].join('\n'),
      html: `<b>💳 Top-up #${escapeHtml(res.request.requestNumber)}</b>\n+${res.request.coins} Coins | ${escapeHtml(res.request.provider)}`,
      inlineKeyboard: [
        [
          { text: '✅ Approve & Add Coins', callback_data: `approve_topup:${res.request.id}` },
          { text: '❌ Reject', callback_data: `reject_topup:${res.request.id}` },
        ],
      ],
    });
  } catch {
    /* non-blocking notification */
  }

  return { request: res.request };
}
