import { api, BotApiError } from 'sdk';
import {
  CATEGORY_LABELS,
  buildMarkdownTable,
  escapeHtml,
  formatMmk,
  formatStatusBadge,
  normalizeHttpsAppUrl,
  normalizeTelegramLink,
} from './formatters.js';

/**
 * Official Telegram Bot API 10.1+ Rich Message dispatcher.
 * Sends `api.sendRichMessage` (`rich_message: { markdown }`) with inline keyboard (`reply_markup`),
 * falling back cleanly to HTML `sendMessage` if an endpoint or client rejects RichMessage payloads.
 */
export async function sendRichCard(chatId, { markdown, html, inlineKeyboard }) {
  const replyMarkup =
    Array.isArray(inlineKeyboard) && inlineKeyboard.length > 0
      ? { inline_keyboard: inlineKeyboard }
      : undefined;

  try {
    return await api.sendRichMessage({
      chat_id: chatId,
      rich_message: { markdown },
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (err) {
    if (err instanceof BotApiError && (err.code === 400 || err.code === 404)) {
      return api.sendMessage({
        chat_id: chatId,
        text: html || markdown,
        parse_mode: 'HTML',
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      });
    }
    throw err;
  }
}

/**
 * Updates an existing Rich Message using Bot API `editMessageText` (`rich_message`),
 * gracefully handling `message is not modified` (400) or falling back to a fresh card.
 */
export async function editRichCard(chatId, messageId, { markdown, html, inlineKeyboard }) {
  const replyMarkup =
    Array.isArray(inlineKeyboard) && inlineKeyboard.length > 0
      ? { inline_keyboard: inlineKeyboard }
      : undefined;

  try {
    return await api.editMessageText({
      chat_id: chatId,
      message_id: messageId,
      rich_message: { markdown },
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (err) {
    if (err instanceof BotApiError && err.code === 400) {
      const desc = String(err.description || '').toLowerCase();
      if (desc.includes('message is not modified')) {
        return null;
      }
      try {
        return await api.editMessageText({
          chat_id: chatId,
          message_id: messageId,
          text: html || markdown,
          parse_mode: 'HTML',
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        });
      } catch (editErr) {
        if (editErr instanceof BotApiError && String(editErr.description || '').toLowerCase().includes('message is not modified')) {
          return null;
        }
        return sendRichCard(chatId, { markdown, html, inlineKeyboard });
      }
    }
    throw err;
  }
}

export function buildMiniAppButton(settings, label = '🛍️ Open Shop Mini App') {
  const appUrl = normalizeHttpsAppUrl(settings?.miniAppUrl);
  if (!appUrl) return null;
  return { text: label, web_app: { url: appUrl } };
}

export function buildWelcomeView(botUser, settings, productCount) {
  const storeName = settings?.storeName || 'မြန်မာ Telegram စတိုး';
  const infoTable = buildMarkdownTable(
    ['အချက်အလက် (Detail)', 'တန်ဖိုး (Value)'],
    [
      ['👤 အသုံးပြုသူ', `${botUser.fullName} (@${botUser.username || botUser.tgId})`],
      ['🪙 လက်ကျန် Coin', `${(botUser.balanceCoins || 0).toLocaleString('en-US')} Coins`],
      ['📦 ရောင်းချနေသော ပစ္စည်း', `${productCount} မျိုး`],
      ['💎 စတိုးအဆင့်', botUser.isOwner ? 'Owner / Admin' : 'Verified Member'],
    ]
  );

  const markdown = [
    `# 💎 ${storeName}`,
    '',
    `မင်္ဂလာပါ **${botUser.fullName}**! Telegram Premium, Stars, TON နှင့် Digital ဝန်ဆောင်မှုများကို အမြန်ဆုံး ဝယ်ယူနိုင်ပါပြီ။`,
    '',
    infoTable,
    '',
    '> Mini App စတိုးကို ဖွင့်၍ ဝယ်ယူနိုင်သလို Bot ထဲမှလည်း ချက်ချင်း မှာယူနိုင်ပါသည်။',
  ].join('\n');

  const html = [
    `<b>💎 ${escapeHtml(storeName)}</b>`,
    '',
    `မင်္ဂလာပါ <b>${escapeHtml(botUser.fullName)}</b>!`,
    `🪙 လက်ကျန် Coin: <b>${(botUser.balanceCoins || 0).toLocaleString('en-US')} Coins</b>`,
    `📦 ပစ္စည်းအရေအတွက်: <b>${productCount} မျိုး</b>`,
  ].join('\n');

  const inlineKeyboard = [];
  const webBtn = buildMiniAppButton(settings, '🛍️ Mini App စတိုး ဖွင့်မည်');
  if (webBtn) inlineKeyboard.push([webBtn]);

  inlineKeyboard.push([
    { text: '🛒 ပစ္စည်းစာရင်း (Shop)', callback_data: 'menu:catalog:all' },
    { text: '🪙 Coin ဖြည့်မည်', callback_data: 'menu:topup' },
  ]);
  inlineKeyboard.push([
    { text: '📦 မှာယူမှု မှတ်တမ်း', callback_data: 'menu:orders' },
    { text: '💬 အကူအညီ / Channel', callback_data: 'menu:support' },
  ]);

  if (botUser.isOwner) {
    inlineKeyboard.push([{ text: '👑 Owner Control Panel', callback_data: 'admin:panel' }]);
  }

  return { markdown, html, inlineKeyboard };
}

export function buildCatalogView(productList, activeCategory, settings) {
  const catLabel = CATEGORY_LABELS[activeCategory] || activeCategory;
  const rows = productList.map((p) => [
    p.name,
    `${p.priceCoins} 🪙`,
    `$${Number(p.priceUsd).toFixed(2)} / ${p.priceTon} TON`,
  ]);

  const tableMd =
    rows.length > 0
      ? buildMarkdownTable(['ပစ္စည်း (Product)', 'Coins', 'USD / TON'], rows)
      : '> ဤအမျိုးအစားတွင် ပစ္စည်းမရှိသေးပါ။';

  const markdown = [
    `# 🛒 စတိုး ပစ္စည်းစာရင်း — ${catLabel}`,
    '',
    tableMd,
    '',
    'အသေးစိတ်ကြည့်ရန် သို့မဟုတ် ဝယ်ယူရန် အောက်ပါ ခလုတ်များကို နှိပ်ပါ။',
  ].join('\n');

  const html = [
    `<b>🛒 စတိုး ပစ္စည်းစာရင်း — ${escapeHtml(catLabel)}</b>`,
    '',
    ...productList.map(
      (p) => `• <b>${escapeHtml(p.name)}</b> — ${p.priceCoins} Coins ($${Number(p.priceUsd).toFixed(2)})`
    ),
  ].join('\n');

  const categoryButtons = [
    { text: activeCategory === 'all' ? '• All •' : 'All', callback_data: 'menu:catalog:all' },
    { text: activeCategory === 'telegram' ? '• Premium •' : 'Premium', callback_data: 'menu:catalog:telegram' },
    { text: activeCategory === 'stars' ? '• Stars •' : 'Stars', callback_data: 'menu:catalog:stars' },
    { text: activeCategory === 'ton' ? '• TON •' : 'TON', callback_data: 'menu:catalog:ton' },
  ];

  const inlineKeyboard = [categoryButtons];
  for (const p of productList.slice(0, 6)) {
    inlineKeyboard.push([
      {
        text: `💎 ${p.name} (${p.priceCoins} 🪙)`,
        callback_data: `prod:${p.slug}`,
      },
    ]);
  }

  const webBtn = buildMiniAppButton(settings, '🛍️ Mini App တွင် ကြည့်မည်');
  const navRow = [{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }];
  if (webBtn) navRow.unshift(webBtn);
  inlineKeyboard.push(navRow);

  return { markdown, html, inlineKeyboard };
}

export function buildProductDetailView(product, botUser, settings) {
  const features = Array.isArray(product.features) ? product.features : [];
  const priceTable = buildMarkdownTable(
    ['ငွေပေးချေမှု (Method)', 'ကျသင့်ငွေ (Price)'],
    [
      ['🪙 Store Coins', `${product.priceCoins} Coins`],
      ['💵 USD တန်ဖိုး', `$${Number(product.priceUsd).toFixed(2)}`],
      ['💎 TON တန်ဖိုး', `${product.priceTon} TON`],
      ['💼 သင့်လက်ကျန်', `${(botUser?.balanceCoins || 0).toLocaleString('en-US')} Coins`],
    ]
  );

  const markdown = [
    `## 💎 ${product.name}`,
    product.subtitle ? `*${product.subtitle}*` : '',
    '',
    product.description || '',
    '',
    features.length ? '### ✨ ပါဝင်သော အချက်များ' : '',
    ...features.map((f) => `- ✅ ${f}`),
    '',
    priceTable,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const html = [
    `<b>💎 ${escapeHtml(product.name)}</b>`,
    product.subtitle ? `<i>${escapeHtml(product.subtitle)}</i>` : '',
    '',
    escapeHtml(product.description),
    '',
    `🪙 <b>${product.priceCoins} Coins</b> | 💵 $${Number(product.priceUsd).toFixed(2)} | 💎 ${product.priceTon} TON`,
    `💼 သင့်လက်ကျန်: <b>${(botUser?.balanceCoins || 0).toLocaleString('en-US')} Coins</b>`,
  ]
    .filter(Boolean)
    .join('\n');

  const enoughCoins = (botUser?.balanceCoins || 0) >= product.priceCoins;
  const inlineKeyboard = [
    [
      enoughCoins
        ? { text: `✅ Coin ဖြင့် ဝယ်မည် (${product.priceCoins} 🪙)`, callback_data: `buy:${product.slug}` }
        : { text: `🪙 Coin မလုံလောက်ပါ — ဖြည့်သွင်းရန်`, callback_data: 'menu:topup' },
    ],
  ];

  const webBtn = buildMiniAppButton(settings, '🛍️ Mini App တွင် ဝယ်မည်');
  if (webBtn) inlineKeyboard.push([webBtn]);

  inlineKeyboard.push([
    { text: '⬅️ စာရင်းသို့ ပြန်မည်', callback_data: `menu:catalog:${product.category}` },
    { text: '🏠 Home', callback_data: 'menu:home' },
  ]);

  return { markdown, html, inlineKeyboard };
}

export function buildTopupMenuView(packages, accounts, botUser) {
  const pkgTable = buildMarkdownTable(
    ['Coin ပမာဏ', 'ကျသင့်ငွေ (MMK)', 'အပိုဆု (Bonus)'],
    packages.map((p) => [`${p.coins} 🪙`, formatMmk(p.priceKyat), p.bonus || '—'])
  );

  const accTable = buildMarkdownTable(
    ['Pay စနစ်', 'အကောင့်နံပါတ်', 'အမည်'],
    accounts.map((a) => [a.providerName, a.accountNumber, a.accountName])
  );

  const markdown = [
    '# 🪙 Coin ဖြည့်သွင်းရန် (Top-up)',
    '',
    `သင့်လက်ရှိ Coin လက်ကျန်: **${(botUser?.balanceCoins || 0).toLocaleString('en-US')} Coins**`,
    '',
    '### 📦 Coin ဈေးနှုန်းများ',
    pkgTable,
    '',
    '### 💳 ငွေလွှဲရမည့် အကောင့်များ',
    accTable,
    '',
    '> အောက်ပါ Package တစ်ခုကို ရွေးချယ်ပြီး ငွေလွှဲပြေစာ Ref ပေးပို့နိုင်ပါသည်။',
  ].join('\n');

  const html = [
    `<b>🪙 Coin ဖြည့်သွင်းရန် (Top-up)</b>`,
    `လက်ကျန်: <b>${(botUser?.balanceCoins || 0).toLocaleString('en-US')} Coins</b>`,
    '',
    ...accounts.map((a) => `💳 <b>${escapeHtml(a.providerName)}</b>: <code>${escapeHtml(a.accountNumber)}</code> (${escapeHtml(a.accountName)})`),
    '',
    ...packages.map((p) => `• <b>${p.coins} Coins</b> — ${formatMmk(p.priceKyat)} ${p.bonus ? `(${escapeHtml(p.bonus)})` : ''}`),
  ].join('\n');

  const inlineKeyboard = [];
  for (let i = 0; i < packages.length; i += 2) {
    const row = [
      {
        text: `🪙 ${packages[i].coins} (${packages[i].priceKyat.toLocaleString()} Ks)`,
        callback_data: `pkg:${packages[i].slug}`,
      },
    ];
    if (packages[i + 1]) {
      row.push({
        text: `🪙 ${packages[i + 1].coins} (${packages[i + 1].priceKyat.toLocaleString()} Ks)`,
        callback_data: `pkg:${packages[i + 1].slug}`,
      });
    }
    inlineKeyboard.push(row);
  }
  inlineKeyboard.push([{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]);

  return { markdown, html, inlineKeyboard };
}

export function buildTopupProviderView(pkg, accounts) {
  const accTable = buildMarkdownTable(
    ['Pay စနစ်', 'ဖုန်း/အကောင့် နံပါတ်', 'အမည်'],
    accounts.map((a) => [a.providerName, a.accountNumber, a.accountName])
  );

  const markdown = [
    `## 💳 ${pkg.coins} Coins (${formatMmk(pkg.priceKyat)})`,
    '',
    'အောက်ပါ ငွေပေးချေမှု အကောင့်တစ်ခုသို့ ငွေလွှဲပြီးနောက် Pay အမျိုးအစားကို ရွေးချယ်ပါ —',
    '',
    accTable,
  ].join('\n');

  const html = [
    `<b>💳 ${pkg.coins} Coins (${formatMmk(pkg.priceKyat)})</b>`,
    ...accounts.map((a) => `• <b>${escapeHtml(a.providerName)}</b>: <code>${escapeHtml(a.accountNumber)}</code> (${escapeHtml(a.accountName)})`),
  ].join('\n');

  const inlineKeyboard = accounts.map((a) => [
    {
      text: `💸 ${a.providerName} (${a.accountNumber}) ဖြင့် လွှဲပြီး`,
      callback_data: `pay:${pkg.slug}:${a.slug}`,
    },
  ]);
  inlineKeyboard.push([{ text: '⬅️ Package ပြန်ရွေးမည်', callback_data: 'menu:topup' }]);

  return { markdown, html, inlineKeyboard };
}

export function buildOrdersView(orderList, isAdmin = false) {
  const rows = orderList.map((o) => [
    o.orderNumber,
    o.productName,
    `${o.amountCoins} 🪙`,
    formatStatusBadge(o.status),
  ]);

  const markdown = [
    isAdmin ? '# 📋 စတိုး Orders & Coin မှတ်တမ်းအားလုံး' : '# 📦 သင့်မှာယူမှု & Coin မှတ်တမ်းများ',
    '',
    rows.length > 0
      ? buildMarkdownTable(['Order #', 'ပစ္စည်း / Coin', 'ပမာဏ', 'အခြေအနေ'], rows)
      : '> မှတ်တမ်း မရှိသေးပါ။',
  ].join('\n');

  const html = [
    `<b>${isAdmin ? '📋 စတိုး Orders & Coin မှတ်တမ်းအားလုံး' : '📦 သင့်မှာယူမှု မှတ်တမ်းများ'}</b>`,
    '',
    ...(orderList.length
      ? orderList.map(
          (o) => `• <code>${escapeHtml(o.orderNumber)}</code> — ${escapeHtml(o.productName)} (${o.amountCoins} Coins) [${formatStatusBadge(o.status)}]`
        )
      : ['မှတ်တမ်း မရှိသေးပါ။']),
  ].join('\n');

  const inlineKeyboard = [[{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]];
  if (isAdmin) {
    inlineKeyboard.unshift([{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]);
  }

  return { markdown, html, inlineKeyboard };
}

export function buildSupportView(settings) {
  const channelUrl = normalizeTelegramLink(settings?.supportChannelLink);
  const groupUrl = normalizeTelegramLink(settings?.supportGroupLink);

  const markdown = [
    '# 💬 အကူအညီနှင့် တရားဝင် Channel / Group',
    '',
    'အော်ဒါအခြေအနေ စစ်ဆေးလိုပါက သို့မဟုတ် ဝန်ဆောင်မှု အကူအညီလိုအပ်ပါက အောက်ပါ ချန်နယ်နှင့် ဂရုသို့ တိုက်ရိုက် ဆက်သွယ်နိုင်ပါသည်။',
    '',
    channelUrl ? `- 📢 **Official Channel:** ${channelUrl}` : '',
    groupUrl ? `- 👥 **Community Group:** ${groupUrl}` : '',
    '',
    '> ၂၄ နာရီ ဝန်ဆောင်မှုဖြင့် ကူညီပေးနေပါသည်။',
  ]
    .filter(Boolean)
    .join('\n');

  const html = [
    '<b>💬 အကူအညီနှင့် တရားဝင် Channel / Group</b>',
    channelUrl ? `📢 Channel: ${escapeHtml(channelUrl)}` : '',
    groupUrl ? `👥 Group: ${escapeHtml(groupUrl)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const inlineKeyboard = [];
  if (channelUrl) inlineKeyboard.push([{ text: '📢 Official Channel ဖွင့်မည်', url: channelUrl }]);
  if (groupUrl) inlineKeyboard.push([{ text: '👥 Support Group ဖွင့်မည်', url: groupUrl }]);
  inlineKeyboard.push([{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]);

  return { markdown, html, inlineKeyboard };
}

export function buildBanView(botUser, settings) {
  const channelUrl = normalizeTelegramLink(settings?.supportChannelLink);
  const reason = botUser?.banReason || 'Admin မှ ယာယီပိတ်ထားပါသည်။';

  const markdown = [
    '# 🚫 အကောင့် ယာယီပိတ်ထားပါသည်',
    '',
    `သင့် Telegram အကောင့် (**${botUser?.tgId}**) ကို စတိုးအသုံးပြုခွင့် ပိတ်ထားပါသည်။`,
    '',
    `> **အကြောင်းပြချက်:** ${reason}`,
  ].join('\n');

  const html = [
    '<b>🚫 အကောင့် ယာယီပိတ်ထားပါသည်</b>',
    `Telegram ID: <code>${escapeHtml(botUser?.tgId)}</code>`,
    `အကြောင်းပြချက်: ${escapeHtml(reason)}`,
  ].join('\n');

  const inlineKeyboard = [];
  if (channelUrl) inlineKeyboard.push([{ text: '💬 Support ဆက်သွယ်ရန်', url: channelUrl }]);

  return { markdown, html, inlineKeyboard };
}

export function buildAdminPanelView(stats, pendingTopups, pendingOrders, settings) {
  const statsTable = buildMarkdownTable(
    ['စတိုး စာရင်းအင်း (Stats)', 'တန်ဖိုး (Value)'],
    [
      ['💵 စုစုပေါင်း ဝင်ငွေ', `$${stats.totalRevenueUsd.toFixed(2)}`],
      ['📦 စုစုပေါင်း အော်ဒါ', `${stats.totalOrders}`],
      ['🛍️ ရောင်းရန်ရှိ ပစ္စည်း', `${stats.activeProducts}`],
      ['🎯 အောင်မြင်မှုနှုန်း', `${stats.completedRate}%`],
      ['⏳ စောင့်ဆိုင်း Top-up', `${pendingTopups.length}`],
      ['🧾 စောင့်ဆိုင်း Order', `${pendingOrders.length}`],
    ]
  );

  const markdown = [
    `# 👑 Owner Control Panel — ${settings?.storeName || 'XV Shop'}`,
    '',
    statsTable,
    '',
    '### ⚡ Admin Commands',
    '- `/addcoin <tg_id> <amount>` — Coin ထည့်/နှုတ် (Orders & Stats ထဲ မှတ်တမ်းဝင်မည်)',
    '- `/ban <tg_id> [reason]` · `/unban <tg_id>` — User Ban / Unban',
    '- `/setapp <https_url>` — Mini App URL ပြောင်းရန်',
    '- `/setchannel <link>` · `/setgroup <link>` — Channel & Group ပြောင်းရန်',
    '- `/broadcast <text>` — User အားလုံးထံ Rich Message ပို့ရန်',
  ].join('\n');

  const html = [
    '<b>👑 Owner Control Panel</b>',
    `💵 Revenue: <b>$${stats.totalRevenueUsd.toFixed(2)}</b> | 📦 Orders: <b>${stats.totalOrders}</b> | 🎯 Rate: <b>${stats.completedRate}%</b>`,
    `⏳ Pending Top-ups: <b>${pendingTopups.length}</b> | Orders: <b>${pendingOrders.length}</b>`,
  ].join('\n');

  const inlineKeyboard = [
    [
      { text: `⏳ Top-ups (${pendingTopups.length})`, callback_data: 'admin:topups' },
      { text: `📦 All Orders (${stats.totalOrders})`, callback_data: 'admin:orders' },
    ],
    [{ text: '🔄 Refresh Stats', callback_data: 'admin:panel' }],
    [{ text: '🏠 Buyer View', callback_data: 'menu:home' }],
  ];

  return { markdown, html, inlineKeyboard };
}
