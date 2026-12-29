import { kv, tasks } from 'sdk';
import {
  buildMarkdownTable,
  escapeHtml,
  formatMmk,
  normalizeHttpsAppUrl,
  normalizeTelegramLink,
  parseAdminNumberArg,
} from '../lib/formatters.js';
import {
  buildAdminPanelView,
  buildBanView,
  buildCatalogView,
  buildOrdersView,
  buildProductDetailView,
  buildSupportView,
  buildTopupMenuView,
  buildWelcomeView,
  sendRichCard,
} from '../lib/richUi.js';
import {
  adjustUserCoinsByOwner,
  claimInitialOwner,
  createTopupSubmission,
  ensureStoreSeeded,
  getProductBySlug,
  getStoreConfig,
  listActivePaymentAccounts,
  listActiveProducts,
  listCoinPackages,
  listOrdersForUser,
  listOwners,
  listPendingTopups,
  listRecentOrders,
  placeCoinOrder,
  setUserBanStatus,
  updateStoreConfig,
  upsertTelegramUser,
  getStatsSummary,
} from '../lib/storeService.js';

function sessionKey(tgId) {
  return `chat_session:${tgId}`;
}

async function notifyAllOwners(payload) {
  try {
    await tasks.enqueue('notifyOwners', payload);
  } catch {
    // Fallback direct notification if task is not yet deployed in test runs
    const owners = await listOwners();
    for (const owner of owners) {
      await sendRichCard(owner.tgId, payload);
    }
  }
}

export default async function (message) {
  if (!message || !message.from || !message.chat) return;
  if (message.chat.type !== 'private' && !String(message.text || '').startsWith('/')) {
    return;
  }

  await ensureStoreSeeded();
  const botUser = await upsertTelegramUser(message.from);
  const settings = await getStoreConfig();
  const chatId = message.chat.id;
  const text = String(message.text || '').trim();

  if (botUser.isBanned && !botUser.isOwner) {
    await sendRichCard(chatId, buildBanView(botUser, settings));
    return;
  }

  const [commandRaw, ...args] = text.split(/\s+/);
  const command = (commandRaw || '').split('@')[0].toLowerCase();

  // First-time atomic Owner claim
  if (command === '/claimowner') {
    const res = await claimInitialOwner(message.from);
    if (!res.ok) {
      await sendRichCard(chatId, {
        markdown: '### ⚠️ Owner သတ်မှတ်ပြီးသား ဖြစ်ပါသည်\n\nဤ Bot တွင် Owner အကောင့် ချိတ်ဆက်ပြီးသား ရှိနေပါသည်။',
        html: '<b>⚠️ Owner သတ်မှတ်ပြီးသား ဖြစ်ပါသည်</b>',
        inlineKeyboard: [[{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]],
      });
      return;
    }

    await sendRichCard(chatId, {
      markdown: [
        '# 👑 Owner အဖြစ် အောင်မြင်စွာ ချိတ်ဆက်ပြီးပါပြီ',
        '',
        `သင့် Telegram ID (**${res.user.tgId}**) ကို Store Owner အဖြစ် မှတ်တမ်းတင်ပြီးပါပြီ။`,
        '',
        '> `/admin` ရိုက်၍ Owner Panel ကို ဖွင့်နိုင်ပါသည်။',
      ].join('\n'),
      html: `<b>👑 Owner ချိတ်ဆက်ပြီးပါပြီ</b>\nID: <code>${res.user.tgId}</code>`,
      inlineKeyboard: [
        [{ text: '👑 Owner Control Panel ဖွင့်မည်', callback_data: 'admin:panel' }],
        [{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }],
      ],
    });
    return;
  }

  // Handle interactive prompt sessions (order target or topup transaction ref)
  if (!text.startsWith('/') && text.length > 0) {
    const session = await kv.get(sessionKey(botUser.tgId));
    if (session && session.step === 'await_order_target') {
      await kv.delete(sessionKey(botUser.tgId));
      const orderRes = await placeCoinOrder({
        buyerTgId: botUser.tgId,
        productSlug: session.productSlug,
        targetInfo: text,
      });

      if (!orderRes.ok) {
        await sendRichCard(chatId, {
          markdown:
            orderRes.error === 'INSUFFICIENT_COINS'
              ? `### ⚠️ Coin မလုံလောက်ပါ\n\nလိုအပ်ချက်: **${orderRes.required} Coins** · လက်ကျန်: **${orderRes.balance} Coins**`
              : '### ⚠️ အော်ဒါတင်ရာတွင် အခက်အခဲရှိနေပါသည်\n\nထပ်မံကြိုးစားကြည့်ပါ။',
          html: '<b>⚠️ အော်ဒါတင်မရပါ</b>',
          inlineKeyboard: [
            [{ text: '🪙 Coin ဖြည့်မည်', callback_data: 'menu:topup' }],
            [{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }],
          ],
        });
        return;
      }

      const receiptTable = buildMarkdownTable(
        ['Order Details', 'Value'],
        [
          ['Order #', orderRes.order.orderNumber],
          ['Product', orderRes.product.name],
          ['Target', orderRes.order.targetInfo],
          ['Paid', `${orderRes.order.amountCoins} Coins`],
          ['Remaining Balance', `${orderRes.user.balanceCoins} Coins`],
        ]
      );

      await sendRichCard(chatId, {
        markdown: [
          '# ✅ အော်ဒါတင်ခြင်း အောင်မြင်ပါသည်',
          '',
          receiptTable,
          '',
          '> Admin မှ စစ်ဆေးပြီး အမြန်ဆုံး ပေးပို့ပေးပါမည်။',
        ].join('\n'),
        html: `<b>✅ အော်ဒါ #${escapeHtml(orderRes.order.orderNumber)}</b>\n${escapeHtml(orderRes.product.name)} (${orderRes.order.amountCoins} Coins)`,
        inlineKeyboard: [
          [{ text: '📦 မှာယူမှု မှတ်တမ်း', callback_data: 'menu:orders' }],
          [{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }],
        ],
      });

      await notifyAllOwners({
        markdown: [
          `# 🛒 အော်ဒါအသစ် (${orderRes.order.orderNumber})`,
          '',
          buildMarkdownTable(
            ['Field', 'Info'],
            [
              ['Buyer', `${botUser.fullName} (@${botUser.username || botUser.tgId})`],
              ['Buyer ID', String(botUser.tgId)],
              ['Product', orderRes.product.name],
              ['Target', orderRes.order.targetInfo],
              ['Coins', `${orderRes.order.amountCoins} 🪙 ($${orderRes.order.amountUsd})`],
            ]
          ),
        ].join('\n'),
        html: `<b>🛒 New Order #${escapeHtml(orderRes.order.orderNumber)}</b>\nUser: ${escapeHtml(botUser.fullName)} (${botUser.tgId})\nItem: ${escapeHtml(orderRes.product.name)}`,
        inlineKeyboard: [
          [
            { text: '✅ Complete Order', callback_data: `complete_order:${orderRes.order.id}` },
            { text: '❌ Cancel', callback_data: `cancel_order:${orderRes.order.id}` },
          ],
        ],
      });
      return;
    }

    if (session && session.step === 'await_topup_ref') {
      await kv.delete(sessionKey(botUser.tgId));
      const topupRes = await createTopupSubmission({
        buyerTgId: botUser.tgId,
        packageSlug: session.packageSlug,
        providerSlug: session.providerSlug,
        transactionRef: text,
      });

      if (!topupRes.ok) {
        await sendRichCard(chatId, {
          markdown: '### ⚠️ Top-up တင်ရာတွင် အခက်အခဲရှိနေပါသည်',
          html: '<b>⚠️ Top-up တင်မရပါ</b>',
          inlineKeyboard: [[{ text: '🪙 ပြန်ကြိုးစားမည်', callback_data: 'menu:topup' }]],
        });
        return;
      }

      const reqRow = topupRes.request;
      const summaryTable = buildMarkdownTable(
        ['Top-up Info', 'Value'],
        [
          ['Request #', reqRow.requestNumber],
          ['Package', `${reqRow.coins} Coins`],
          ['Amount', formatMmk(reqRow.priceKyat)],
          ['Provider', reqRow.provider],
          ['Transaction Ref', reqRow.transactionRef],
          ['Status', '⏳ Pending Approval'],
        ]
      );

      await sendRichCard(chatId, {
        markdown: [
          '# 🪙 Coin ဖြည့်သွင်းမှု တောင်းဆိုပြီးပါပြီ',
          '',
          summaryTable,
          '',
          '> Owner စစ်ဆေးအတည်ပြုပြီးသည်နှင့် Coin ချက်ချင်း ဝင်ရောက်ပါမည်။',
        ].join('\n'),
        html: `<b>🪙 Top-up #${escapeHtml(reqRow.requestNumber)}</b>\n+${reqRow.coins} Coins (${formatMmk(reqRow.priceKyat)})`,
        inlineKeyboard: [[{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]],
      });

      await notifyAllOwners({
        markdown: [
          `# 💳 Coin Top-up အသစ် (${reqRow.requestNumber})`,
          '',
          buildMarkdownTable(
            ['Field', 'Detail'],
            [
              ['Buyer', `${botUser.fullName} (@${botUser.username || botUser.tgId})`],
              ['Telegram ID', String(botUser.tgId)],
              ['Coins', `+${reqRow.coins} 🪙`],
              ['Amount', formatMmk(reqRow.priceKyat)],
              ['Pay Method', reqRow.provider],
              ['Tx Ref', reqRow.transactionRef],
            ]
          ),
        ].join('\n'),
        html: `<b>💳 Top-up #${escapeHtml(reqRow.requestNumber)}</b>\n+${reqRow.coins} Coins | ${escapeHtml(reqRow.provider)} Ref: <code>${escapeHtml(reqRow.transactionRef)}</code>`,
        inlineKeyboard: [
          [
            { text: '✅ Approve & Add Coins', callback_data: `approve_topup:${reqRow.id}` },
            { text: '❌ Reject', callback_data: `reject_topup:${reqRow.id}` },
          ],
        ],
      });
      return;
    }
  }

  // Standard commands
  if (command === '/start') {
    await kv.delete(sessionKey(botUser.tgId));
    const deepParam = args[0] || '';
    if (deepParam.startsWith('prod_')) {
      const prod = await getProductBySlug(deepParam.slice(5));
      if (prod) {
        await sendRichCard(chatId, buildProductDetailView(prod, botUser, settings));
        return;
      }
    }
    if (deepParam === 'topup') {
      const [pkgs, accs] = await Promise.all([listCoinPackages(), listActivePaymentAccounts()]);
      await sendRichCard(chatId, buildTopupMenuView(pkgs, accs, botUser));
      return;
    }
    const prods = await listActiveProducts('all');
    await sendRichCard(chatId, buildWelcomeView(botUser, settings, prods.length));
    return;
  }

  if (command === '/shop' || command === '/catalog') {
    const prods = await listActiveProducts('all');
    await sendRichCard(chatId, buildCatalogView(prods, 'all', settings));
    return;
  }

  if (command === '/topup' || command === '/coins') {
    const [pkgs, accs] = await Promise.all([listCoinPackages(), listActivePaymentAccounts()]);
    await sendRichCard(chatId, buildTopupMenuView(pkgs, accs, botUser));
    return;
  }

  if (command === '/orders') {
    const userOrders = await listOrdersForUser(botUser.tgId, 15);
    await sendRichCard(chatId, buildOrdersView(userOrders, false));
    return;
  }

  if (command === '/help' || command === '/support') {
    await sendRichCard(chatId, buildSupportView(settings));
    return;
  }

  // Owner commands
  if (botUser.isOwner) {
    if (command === '/admin' || command === '/owner') {
      const [stats, pendingTopups, allRecent] = await Promise.all([
        getStatsSummary(),
        listPendingTopups(),
        listRecentOrders(20),
      ]);
      const pendingOrders = allRecent.filter((o) => o.status === 'pending');
      await sendRichCard(chatId, buildAdminPanelView(stats, pendingTopups, pendingOrders, settings));
      return;
    }

    if (command === '/addcoin') {
      const targetId = parseAdminNumberArg(args[0]);
      const delta = parseAdminNumberArg(args[1]);
      if (!targetId || !delta) {
        await sendRichCard(chatId, {
          markdown: '> အသုံးပြုပုံ: `/addcoin <telegram_id> <amount>` (ဥပမာ `/addcoin 123456789 500` သို့မဟုတ် `-100`)',
          html: 'Usage: <code>/addcoin &lt;telegram_id&gt; &lt;amount&gt;</code>',
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
        return;
      }

      const res = await adjustUserCoinsByOwner(targetId, delta);
      if (!res.ok) {
        await sendRichCard(chatId, {
          markdown: '### ⚠️ User မတွေ့ပါ\n\nTarget user သည် Bot ကို `/start` နှိပ်ထားပြီး ဖြစ်ရပါမည်။',
          html: '<b>⚠️ User မတွေ့ပါ</b>',
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
        return;
      }

      const stats = await getStatsSummary();
      await sendRichCard(chatId, {
        markdown: [
          `# ✅ Coin ပြင်ဆင်ပြီးပါပြီ (${res.order.orderNumber})`,
          '',
          buildMarkdownTable(
            ['Field', 'Value'],
            [
              ['User', `${res.user.fullName} (${res.user.tgId})`],
              ['Change', `${delta > 0 ? `+${delta}` : delta} Coins`],
              ['New Balance', `${res.user.balanceCoins} Coins`],
              ['Store Revenue', `$${stats.totalRevenueUsd.toFixed(2)}`],
              ['Total Orders', `${stats.totalOrders}`],
            ]
          ),
        ].join('\n'),
        html: `<b>✅ ${res.order.orderNumber}</b>: ${delta > 0 ? '+' : ''}${delta} Coins → ${res.user.tgId}`,
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });

      await sendRichCard(res.user.tgId, {
        markdown: [
          `# 🪙 Coin လက်ကျန် အပ်ဒိတ် (${res.order.orderNumber})`,
          '',
          delta > 0
            ? `Owner မှ သင့်အကောင့်သို့ **+${delta} Coins** ထည့်သွင်းပေးပြီးပါပြီ။`
            : `Owner မှ သင့်အကောင့်မှ **${Math.abs(delta)} Coins** နှုတ်ယူပြင်ဆင်ထားပါသည်။`,
          '',
          `💼 လက်ရှိ Coin လက်ကျန်: **${res.user.balanceCoins} Coins**`,
        ].join('\n'),
        html: `<b>🪙 Coin Balance Updated</b>: ${res.user.balanceCoins} Coins`,
        inlineKeyboard: [[{ text: '📦 မှတ်တမ်းကြည့်မည်', callback_data: 'menu:orders' }]],
      });
      return;
    }

    if (command === '/ban') {
      const targetId = parseAdminNumberArg(args[0]);
      if (!targetId) {
        await sendRichCard(chatId, {
          markdown: '> အသုံးပြုပုံ: `/ban <telegram_id> [reason]`',
          html: 'Usage: <code>/ban &lt;telegram_id&gt; [reason]</code>',
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
        return;
      }
      const reason = args.slice(1).join(' ').trim() || 'Admin မှ ပိတ်ထားပါသည်။';
      const updated = await setUserBanStatus(targetId, true, reason);
      await sendRichCard(chatId, {
        markdown: `# 🚫 User Ban ပြီးပါပြီ\n\n- **Telegram ID:** \`${updated.tgId}\`\n- **အကြောင်းပြချက်:** ${reason}`,
        html: `<b>🚫 Banned:</b> <code>${updated.tgId}</code>`,
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });
      return;
    }

    if (command === '/unban') {
      const targetId = parseAdminNumberArg(args[0]);
      if (!targetId) {
        await sendRichCard(chatId, {
          markdown: '> အသုံးပြုပုံ: `/unban <telegram_id>`',
          html: 'Usage: <code>/unban &lt;telegram_id&gt;</code>',
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
        return;
      }
      const updated = await setUserBanStatus(targetId, false, '');
      await sendRichCard(chatId, {
        markdown: `# ✅ User Unban ပြီးပါပြီ\n\nTelegram ID **${updated.tgId}** ကို ပြန်လည်ဖွင့်ပေးပြီးပါပြီ။`,
        html: `<b>✅ Unbanned:</b> <code>${updated.tgId}</code>`,
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });
      return;
    }

    if (command === '/setapp') {
      const appUrl = normalizeHttpsAppUrl(args[0]);
      if (!appUrl) {
        await sendRichCard(chatId, {
          markdown: '> HTTPS URL မှန်ကန်စွာ ထည့်ပါ (ဥပမာ `/setapp https://telegramshopapp.vercel.app`)',
          html: 'Usage: <code>/setapp https://...</code>',
        });
        return;
      }
      await updateStoreConfig({ miniAppUrl: appUrl });
      await sendRichCard(chatId, {
        markdown: `# ✅ Mini App URL ပြောင်းပြီးပါပြီ\n\n${appUrl}`,
        html: `<b>✅ Mini App URL Updated</b>\n${escapeHtml(appUrl)}`,
        inlineKeyboard: [[{ text: '🏠 Home', callback_data: 'menu:home' }]],
      });
      return;
    }

    if (command === '/setchannel' || command === '/setgroup') {
      const link = normalizeTelegramLink(args[0]);
      if (!link) {
        await sendRichCard(chatId, {
          markdown: `> Telegram link မှန်ကန်စွာ ထည့်ပါ (ဥပမာ \`${command} @your_channel\`)`,
          html: `Usage: <code>${command} @username</code>`,
        });
        return;
      }
      const patch =
        command === '/setchannel'
          ? { supportChannelLink: link }
          : { supportGroupLink: link };
      await updateStoreConfig(patch);
      await sendRichCard(chatId, {
        markdown: `# ✅ Support Link အပ်ဒိတ်လုပ်ပြီးပါပြီ\n\n${link}`,
        html: `<b>✅ Updated:</b> ${escapeHtml(link)}`,
        inlineKeyboard: [[{ text: '💬 Support ကြည့်မည်', callback_data: 'menu:support' }]],
      });
      return;
    }

    if (command === '/broadcast') {
      const body = text.slice('/broadcast'.length).trim();
      if (!body) {
        await sendRichCard(chatId, {
          markdown: '> အသုံးပြုပုံ: `/broadcast သတင်းစကား...`',
          html: 'Usage: <code>/broadcast message</code>',
        });
        return;
      }
      try {
        await tasks.enqueue('broadcastMessage', { markdown: body, storeName: settings.storeName });
        await sendRichCard(chatId, {
          markdown: '# 📣 Broadcast စတင်ပေးပို့နေပါပြီ\n\nUser များအားလုံးထံ Background Task ဖြင့် ပေးပို့ပေးပါမည်။',
          html: '<b>📣 Broadcast queued!</b>',
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
      } catch {
        await sendRichCard(chatId, {
          markdown: '> Broadcast task ကို `npx tgcloud push` လုပ်ပြီးမှ အသုံးပြုနိုင်ပါမည်။',
          html: 'Deploy tasks first with <code>npx tgcloud push</code>.',
        });
      }
      return;
    }
  }

  // Default fallback: show store welcome card
  const prods = await listActiveProducts('all');
  await sendRichCard(chatId, buildWelcomeView(botUser, settings, prods.length));
}
