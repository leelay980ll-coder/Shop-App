import { api, kv } from 'sdk';
import { buildMarkdownTable, escapeHtml, formatMmk } from '../lib/formatters.js';
import {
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
        markdown: '### ⚠️ ပစ္စည်း မတွေ့ပါ',
        html: '<b>⚠️ Product not found</b>',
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
      const view = buildTopupMenuView(pkgs, accs, botUser);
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
      markdown: [
        `## ✍️ ${product.name}`,
        '',
        `ကျသင့်ငွေ: **${product.priceCoins} Coins**`,
        '',
        'လက်ခံမည့် **@username သို့မဟုတ် Wallet / Channel Link** ကို စာရိုက်ပေးပို့ပါ —',
        '',
        '> ပယ်ဖျက်လိုပါက `/start` နှိပ်ပါ။',
      ].join('\n'),
      html: `<b>✍️ ${escapeHtml(product.name)}</b>\nလက်ခံမည့် @username သို့မဟုတ် Wallet ကို စာရိုက်ပေးပို့ပါ။`,
      inlineKeyboard: [[{ text: '❌ ပယ်ဖျက်မည်', callback_data: 'menu:home' }]],
    });
    return;
  }

  if (data === 'menu:topup') {
    await answer();
    const [pkgs, accs] = await Promise.all([listCoinPackages(), listActivePaymentAccounts()]);
    const view = buildTopupMenuView(pkgs, accs, botUser);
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
    const view = buildTopupProviderView(pkg, accs);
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
      markdown: [
        `## 🧾 ${acc.providerName} — ${pkg.coins} Coins (${formatMmk(pkg.priceKyat)})`,
        '',
        `ငွေလွှဲရန်: **${acc.accountNumber}** (${acc.accountName})`,
        '',
        'ငွေလွှဲပြီးပါက **Transaction ID / နောက်ဆုံးဂဏန်း ၆ လုံး** ကို စာရိုက်ပေးပို့ပါ —',
      ].join('\n'),
      html: `<b>🧾 ${escapeHtml(acc.providerName)} Ref ပေးပို့ရန်</b>\n<code>${escapeHtml(acc.accountNumber)}</code> (${escapeHtml(acc.accountName)})\nTransaction ID ကို စာရိုက်ပေးပို့ပါ။`,
      inlineKeyboard: [[{ text: '❌ ပယ်ဖျက်မည်', callback_data: 'menu:topup' }]],
    });
    return;
  }

  if (data === 'menu:orders') {
    await answer();
    const userOrders = await listOrdersForUser(botUser.tgId, 15);
    const view = buildOrdersView(userOrders, false);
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

  // Owner callbacks
  if (!botUser.isOwner) {
    await answer('Owner only');
    return;
  }

  if (data === 'admin:panel') {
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

  if (data === 'admin:orders') {
    await answer();
    const recent = await listRecentOrders(20);
    const view = buildOrdersView(recent, true);
    if (messageId) await editRichCard(chatId, messageId, view);
    else await sendRichCard(chatId, view);
    return;
  }

  if (data === 'admin:topups') {
    await answer();
    const pending = await listPendingTopups(10);
    const rows = pending.map((t) => [
      t.requestNumber,
      `@${t.buyerUsername || t.buyerTgId}`,
      `+${t.coins} 🪙`,
      t.transactionRef,
    ]);
    const inlineKeyboard = pending.map((t) => [
      { text: `✅ Approve ${t.requestNumber} (+${t.coins})`, callback_data: `approve_topup:${t.id}` },
      { text: '❌ Reject', callback_data: `reject_topup:${t.id}` },
    ]);
    inlineKeyboard.push([{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]);

    const view = {
      markdown: [
        '# ⏳ စောင့်ဆိုင်းနေသော Coin Top-ups',
        '',
        rows.length
          ? buildMarkdownTable(['Request #', 'Buyer', 'Coins', 'Ref'], rows)
          : '> စောင့်ဆိုင်းနေသော Top-up မရှိပါ။',
      ].join('\n'),
      html: `<b>⏳ Pending Top-ups (${pending.length})</b>`,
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
      markdown: [
        `# ✅ Top-up အတည်ပြုပြီး (${res.request.requestNumber})`,
        '',
        `Buyer **@${res.request.buyerUsername || res.request.buyerTgId}** ထံသို့ **+${res.request.coins} Coins** ထည့်သွင်းပြီးပါပြီ။`,
        `Orders History & Store Stats တွင် အလိုအလျောက် မှတ်တမ်းဝင်ပြီးပါပြီ။`,
      ].join('\n'),
      html: `<b>✅ Approved ${escapeHtml(res.request.requestNumber)}</b> (+${res.request.coins} Coins)`,
      inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
    };
    if (messageId) await editRichCard(chatId, messageId, updatedView);

    await sendRichCard(res.request.buyerTgId, {
      markdown: [
        `# ✅ Coin ဖြည့်သွင်းမှု အောင်မြင်ပါသည် (${res.request.requestNumber})`,
        '',
        `**+${res.request.coins} Coins** ကို သင့်အကောင့်ထဲသို့ ထည့်သွင်းပြီးပါပြီ။`,
        `💼 လက်ရှိ Coin လက်ကျန်: **${res.user?.balanceCoins ?? res.request.coins} Coins**`,
      ].join('\n'),
      html: `<b>✅ +${res.request.coins} Coins Credited!</b>`,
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
        markdown: `# ❌ Top-up ငြင်းပယ်ပြီး (${res.request.requestNumber})`,
        html: `<b>❌ Rejected ${escapeHtml(res.request.requestNumber)}</b>`,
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
        markdown: `# ${isComplete ? '✅' : '❌'} Order ${updated.orderNumber} — ${updated.status.toUpperCase()}`,
        html: `<b>Order ${escapeHtml(updated.orderNumber)}</b>: ${updated.status}`,
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });
    }
    await sendRichCard(updated.buyerTgId, {
      markdown: [
        `# ${isComplete ? '✅ အော်ဒါ ပြီးစီးပါပြီ' : '❌ အော်ဒါ ပယ်ဖျက်လိုက်ပါသည်'} (${updated.orderNumber})`,
        '',
        `**ပစ္စည်း:** ${updated.productName}`,
        `**Target:** ${updated.targetInfo}`,
      ].join('\n'),
      html: `<b>Order ${escapeHtml(updated.orderNumber)}</b>: ${updated.status}`,
      inlineKeyboard: [[{ text: '📦 မှတ်တမ်းကြည့်မည်', callback_data: 'menu:orders' }]],
    });
  }
}
