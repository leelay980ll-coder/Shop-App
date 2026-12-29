import { api, kv } from 'sdk';
import {
  EMOJI_SLOT_MAP,
  escapeHtml,
  formatMmk,
  quoteBlock,
  renderSlotEmoji,
} from '../lib/formatters.js';
import {
  buildAdminEmojiPanelView,
  buildAdminPanelView,
  buildBanView,
  buildCatalogView,
  buildOrdersView,
  buildProductDetailView,
  buildSupportView,
  buildTopupMenuView,
  buildTopupProviderView,
  buildWelcomeView,
  editRichCard,
  sendRichCard,
} from '../lib/richUi.js';
import {
  approveTopupById,
  ensureStoreSeeded,
  getCoinPackageBySlug,
  getPaymentAccountBySlug,
  getProductBySlug,
  getStatsSummary,
  getStoreConfig,
  listActivePaymentAccounts,
  listActiveProducts,
  listCoinPackages,
  listOrdersForUser,
  listPendingTopups,
  listRecentOrders,
  rejectTopupById,
  setOrderStatusById,
  updateStoreConfig,
  upsertTelegramUser,
} from '../lib/storeService.js';

function sessionKey(tgId) {
  return `chat_session:${tgId}`;
}

export default async function (callbackQuery) {
  if (!callbackQuery || !callbackQuery.from) return;

  await ensureStoreSeeded();
  const botUser = await upsertTelegramUser(callbackQuery.from);
  const settings = await getStoreConfig();
  const data = String(callbackQuery.data || '');
  const chatId = callbackQuery.message?.chat?.id || callbackQuery.from.id;
  const messageId = callbackQuery.message?.message_id;

  const eCoin = renderSlotEmoji('coin', settings);
  const eOrder = renderSlotEmoji('order', settings);
  const eSuccess = renderSlotEmoji('success', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);

  const answer = async (text = '') => {
    try {
      await api.answerCallbackQuery({
        callback_query_id: callbackQuery.id,
        ...(text ? { text } : {}),
      });
    } catch {
      /* ignore expired callback query ids */
    }
  };

  if (botUser.isBanned && !botUser.isOwner) {
    await answer('Account suspended');
    if (messageId) {
      await editRichCard(chatId, messageId, buildBanView(botUser, settings));
    } else {
      await sendRichCard(chatId, buildBanView(botUser, settings));
    }
    return;
  }

  // Navigation menus
  if (data === 'menu:home') {
    await kv.delete(sessionKey(botUser.tgId));
    await answer();
    const prods = await listActiveProducts('all');
    const view = buildWelcomeView(botUser, settings, prods.length);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data.startsWith('menu:catalog:')) {
    await answer();
    const category = data.slice('menu:catalog:'.length) || 'all';
    const prods = await listActiveProducts(category);
    const view = buildCatalogView(prods, category, settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data.startsWith('prod:')) {
    await answer();
    const slug = data.slice('prod:'.length);
    const product = await getProductBySlug(slug);
    if (!product) {
      await sendRichCard(chatId, {
        html: [
          `⚠️ <b>ပစ္စည်း မတွေ့ပါ</b>`,
          '',
          quoteBlock('စတိုးပစ္စည်းစာရင်းမှ ပြန်လည်ရွေးချယ်ပေးပါ။'),
        ].join('\n'),
        inlineKeyboard: [[{ text: '🏠 Home', callback_data: 'menu:home' }]],
      });
      return;
    }
    const view = buildProductDetailView(product, botUser, settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data.startsWith('buy:')) {
    const slug = data.slice('buy:'.length);
    const product = await getProductBySlug(slug);
    if (!product) {
      await answer('Product not found');
      return;
    }
    if ((botUser.balanceCoins || 0) < product.priceCoins) {
      await answer('Coin မလုံလောက်ပါ — Coin ဖြည့်သွင်းပါ');
      const [pkgs, accs] = await Promise.all([listCoinPackages(), listActivePaymentAccounts()]);
      const view = buildTopupMenuView(pkgs, accs, botUser, settings);
      if (messageId) await editRichCard(chatId, messageId, view);
      else await sendRichCard(chatId, view);
      return;
    }

    await kv.set(
      sessionKey(botUser.tgId),
      { step: 'await_order_target', productSlug: product.slug },
      { ttl: 900 }
    );
    await answer();
    await sendRichCard(chatId, {
      html: [
        `✍️ <b>${escapeHtml(product.name)}</b>`,
        '',
        quoteBlock([
          `${eCoin} <b>ကျသင့်ငွေ:</b> <code>${product.priceCoins} Coins</code>`,
          `လက်ခံမည့် <b>@username သို့မဟုတ် Wallet / Channel Link</b> ကို စာရိုက်ပေးပို့ပါ။`,
        ]),
        '',
        quoteBlock('<i>ပယ်ဖျက်လိုပါက /start နှိပ်ပါ။</i>'),
      ].join('\n'),
      inlineKeyboard: [[{ text: '❌ ပယ်ဖျက်မည်', callback_data: 'menu:home' }]],
    });
    return;
  }

  if (data === 'menu:topup') {
    await answer();
    const [pkgs, accs] = await Promise.all([listCoinPackages(), listActivePaymentAccounts()]);
    const view = buildTopupMenuView(pkgs, accs, botUser, settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data.startsWith('pkg:')) {
    await answer();
    const pkgSlug = data.slice('pkg:'.length);
    const [pkg, accs] = await Promise.all([
      getCoinPackageBySlug(pkgSlug),
      listActivePaymentAccounts(),
    ]);
    if (!pkg) return;
    const view = buildTopupProviderView(pkg, accs, settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data.startsWith('pay:')) {
    const [, pkgSlug, accSlug] = data.split(':');
    const [pkg, acc] = await Promise.all([
      getCoinPackageBySlug(pkgSlug),
      getPaymentAccountBySlug(accSlug),
    ]);
    if (!pkg || !acc) {
      await answer('Invalid selection');
      return;
    }

    await kv.set(
      sessionKey(botUser.tgId),
      { step: 'await_topup_ref', packageSlug: pkg.slug, providerSlug: acc.slug },
      { ttl: 900 }
    );
    await answer();
    await sendRichCard(chatId, {
      html: [
        `🧾 <b>${escapeHtml(acc.providerName)} — ${pkg.coins} Coins (${formatMmk(pkg.priceKyat)})</b>`,
        '',
        quoteBlock([
          `💳 <b>ငွေလွှဲရန်:</b> <code>${escapeHtml(acc.accountNumber)}</code> (${escapeHtml(acc.accountName)})`,
          `${eSparkle} ငွေလွှဲပြီးပါက <b>Transaction ID / နောက်ဆုံးဂဏန်း ၆ လုံး</b> ကို စာရိုက်ပေးပို့ပါ။`,
        ]),
      ].join('\n'),
      inlineKeyboard: [[{ text: '❌ ပယ်ဖျက်မည်', callback_data: 'menu:topup' }]],
    });
    return;
  }

  if (data === 'menu:orders') {
    await answer();
    const userOrders = await listOrdersForUser(botUser.tgId, 15);
    const view = buildOrdersView(userOrders, false, settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data === 'menu:support') {
    await answer();
    const view = buildSupportView(settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  // Strictly Owner-only callbacks
  if (!botUser.isOwner) {
    await answer('Owner only');
    return;
  }

  if (data === 'admin:panel') {
    await kv.delete(sessionKey(botUser.tgId));
    await answer();
    const [stats, pendingTopups, allRecent] = await Promise.all([
      getStatsSummary(),
      listPendingTopups(),
      listRecentOrders(20),
    ]);
    const pendingOrders = allRecent.filter((o) => o.status === 'pending');
    const view = buildAdminPanelView(stats, pendingTopups, pendingOrders, settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data === 'admin:emojis') {
    await kv.delete(sessionKey(botUser.tgId));
    await answer();
    const view = buildAdminEmojiPanelView(settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data.startsWith('admin:pickemoji:')) {
    const slot = data.slice('admin:pickemoji:'.length);
    const slotMeta = EMOJI_SLOT_MAP[slot];
    if (!slotMeta) {
      await answer('Unknown slot');
      return;
    }
    await kv.set(sessionKey(botUser.tgId), { step: 'await_owner_emoji', slot }, { ttl: 900 });
    await answer(`Send Premium Emoji for ${slot}`);
    await sendRichCard(chatId, {
      html: [
        `${eSparkle} <b>${escapeHtml(slotMeta.label)} (<code>${slot}</code>) အတွက် Emoji ပို့ပါ</b>`,
        '',
        quoteBlock([
          `Telegram Emoji Keyboard မှ <b>Premium Emoji</b> တစ်ခုကို ဤချတ်ထဲသို့ တိုက်ရိုက်ပေးပို့လိုက်ပါ။`,
          `(သို့မဟုတ်) Emoji ID ဂဏန်း <code>5368324170671202286</code> ကို ရိုက်ပို့နိုင်ပါသည်။`,
        ]),
      ].join('\n'),
      inlineKeyboard: [[{ text: '❌ ပယ်ဖျက်မည်', callback_data: 'admin:emojis' }]],
    });
    return;
  }

  if (data === 'admin:setquote') {
    await kv.set(sessionKey(botUser.tgId), { step: 'await_owner_quote' }, { ttl: 900 });
    await answer('Send Welcome Quote');
    await sendRichCard(chatId, {
      html: [
        `📝 <b>Welcome Quote ပြင်ဆင်ရန် (Owner Only)</b>`,
        '',
        quoteBlock(
          'စတိုး Welcome စာမျက်နှာတွင် ပြသလိုသော Quote စာသား (Telegram Premium Emoji များပါ ထည့်နိုင်သည်) ကို ရိုက်ပို့ပါ။ Default ပြန်ထားလိုပါက <code>reset</code> ဟု ပို့ပါ။'
        ),
      ].join('\n'),
      inlineKeyboard: [[{ text: '❌ ပယ်ဖျက်မည်', callback_data: 'admin:emojis' }]],
    });
    return;
  }

  if (data === 'admin:resetemojis') {
    const nextSettings = await updateStoreConfig({ customEmojis: {}, welcomeQuoteHtml: '' });
    await answer('Reset to defaults');
    const view = buildAdminEmojiPanelView(nextSettings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data === 'admin:orders') {
    await answer();
    const recent = await listRecentOrders(20);
    const view = buildOrdersView(recent, true, settings);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data === 'admin:topups') {
    await answer();
    const pending = await listPendingTopups(10);
    const lines = pending.map(
      (t) =>
        `<code>${escapeHtml(t.requestNumber)}</code> · ${eCoin} <code>+${t.coins} Coins</code>\n  • @${escapeHtml(t.buyerUsername || t.buyerTgId)} · Ref: <code>${escapeHtml(t.transactionRef)}</code>`
    );
    const inlineKeyboard = pending.map((t) => [
      { text: `✅ Approve ${t.requestNumber} (+${t.coins})`, callback_data: `approve_topup:${t.id}` },
      { text: '❌ Reject', callback_data: `reject_topup:${t.id}` },
    ]);
    inlineKeyboard.push([{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]);

    const view = {
      html: [
        `⏳ <b>စောင့်ဆိုင်းနေသော Coin Top-ups (${pending.length})</b>`,
        '',
        quoteBlock(
          lines.length ? lines.join('\n\n') : 'စောင့်ဆိုင်းနေသော Top-up မရှိပါ။',
          { expandable: lines.length > 4 }
        ),
      ].join('\n'),
      inlineKeyboard,
    };
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data.startsWith('approve_topup:')) {
    const reqId = Number(data.slice('approve_topup:'.length));
    const res = await approveTopupById(reqId);
    if (!res.ok) {
      await answer('Already processed');
      return;
    }
    await answer(`Approved +${res.request.coins} Coins`);
    const updatedView = {
      html: [
        `${eSuccess} <b>Top-up အတည်ပြုပြီး (${escapeHtml(res.request.requestNumber)})</b>`,
        '',
        quoteBlock([
          `👤 <b>Buyer:</b> <code>@${escapeHtml(res.request.buyerUsername || res.request.buyerTgId)}</code>`,
          `${eCoin} <b>Added:</b> <code>+${res.request.coins} Coins</code>`,
          `📊 Orders History &amp; Store Stats တွင် အလိုအလျောက် မှတ်တမ်းဝင်ပြီးပါပြီ။`,
        ]),
      ].join('\n'),
      inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
    };
    if (messageId) await editRichCard(chatId, messageId, updatedView);

    await sendRichCard(res.request.buyerTgId, {
      html: [
        `${eSuccess} <b>Coin ဖြည့်သွင်းမှု အောင်မြင်ပါသည် (${escapeHtml(res.request.requestNumber)})</b>`,
        '',
        quoteBlock([
          `${eCoin} <code>+${res.request.coins} Coins</code> ကို သင့်အကောင့်ထဲသို့ ထည့်သွင်းပြီးပါပြီ။`,
          `💼 <b>လက်ရှိ Coin လက်ကျန်:</b> <code>${res.user?.balanceCoins ?? res.request.coins} Coins</code>`,
        ]),
      ].join('\n'),
      inlineKeyboard: [[{ text: '🛒 ဈေးဝယ်မည်', callback_data: 'menu:catalog:all' }]],
    });
    return;
  }

  if (data.startsWith('reject_topup:')) {
    const reqId = Number(data.slice('reject_topup:'.length));
    const res = await rejectTopupById(reqId);
    if (!res.ok) {
      await answer('Already processed');
      return;
    }
    await answer('Rejected');
    if (messageId) {
      await editRichCard(chatId, messageId, {
        html: [
          `❌ <b>Top-up ငြင်းပယ်ပြီး (${escapeHtml(res.request.requestNumber)})</b>`,
          '',
          quoteBlock(`Buyer @${escapeHtml(res.request.buyerUsername || res.request.buyerTgId)} ၏ တောင်းဆိုမှုကို ငြင်းပယ်ထားပါသည်။`),
        ].join('\n'),
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });
    }
    return;
  }

  if (data.startsWith('complete_order:') || data.startsWith('cancel_order:')) {
    const isComplete = data.startsWith('complete_order:');
    const orderId = Number(data.split(':')[1]);
    const updated = await setOrderStatusById(orderId, isComplete ? 'completed' : 'cancelled');
    if (!updated) {
      await answer('Order not found');
      return;
    }
    await answer(isComplete ? 'Order completed' : 'Order cancelled');
    if (messageId) {
      await editRichCard(chatId, messageId, {
        html: [
          `${isComplete ? eSuccess : '❌'} <b>Order ${escapeHtml(updated.orderNumber)} — ${updated.status.toUpperCase()}</b>`,
          '',
          quoteBlock([
            `${eOrder} <b>ပစ္စည်း:</b> ${escapeHtml(updated.productName)}`,
            `🎯 <b>Target:</b> <code>${escapeHtml(updated.targetInfo)}</code>`,
          ]),
        ].join('\n'),
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });
    }
    await sendRichCard(updated.buyerTgId, {
      html: [
        `${isComplete ? eSuccess : '❌'} <b>${isComplete ? 'အော်ဒါ ပြီးစီးပါပြီ' : 'အော်ဒါ ပယ်ဖျက်လိုက်ပါသည်'} (${escapeHtml(updated.orderNumber)})</b>`,
        '',
        quoteBlock([
          `${eOrder} <b>ပစ္စည်း:</b> ${escapeHtml(updated.productName)}`,
          `🎯 <b>Target:</b> <code>${escapeHtml(updated.targetInfo)}</code>`,
        ]),
      ].join('\n'),
      inlineKeyboard: [[{ text: '📦 မှတ်တမ်းကြည့်မည်', callback_data: 'menu:orders' }]],
    });
  }
}
