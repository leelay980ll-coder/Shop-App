import { api, BotApiError } from 'sdk';
import {
  CATEGORY_LABELS,
  EMOJI_SLOTS,
  escapeHtml,
  formatMmk,
  formatStatusBadge,
  normalizeHttpsAppUrl,
  normalizeTelegramLink,
  quoteBlock,
  renderSlotEmoji,
  stripCustomEmojiTags,
} from './formatters.js';

function isEmojiOrEntityError(err) {
  if (!(err instanceof BotApiError) || err.code !== 400) return false;
  const desc = String(err.description || '').toLowerCase();
  return (
    desc.includes('emoji') ||
    desc.includes('custom_emoji') ||
    desc.includes('parse entities')
  );
}

/**
 * Sends a cleanly formatted Telegram HTML message supporting native `<blockquote>`,
 * `<blockquote expandable>`, and Owner-only `<tg-emoji emoji-id="...">` Premium Emojis.
 * Automatically falls back to stripped standard emojis if a custom emoji ID is rejected.
 */
export async function sendRichCard(chatId, { html, markdown, inlineKeyboard }) {
  const text = String(html || markdown || '').trim();
  const replyMarkup =
    Array.isArray(inlineKeyboard) && inlineKeyboard.length > 0
      ? { inline_keyboard: inlineKeyboard }
      : undefined;

  try {
    return await api.sendMessage({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (err) {
    if (isEmojiOrEntityError(err)) {
      const safeText = stripCustomEmojiTags(text);
      try {
        return await api.sendMessage({
          chat_id: chatId,
          text: safeText,
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        });
      } catch (innerErr) {
        if (innerErr instanceof BotApiError && innerErr.code === 400) {
          return api.sendMessage({
            chat_id: chatId,
            text: stripCustomEmojiTags(safeText).replace(/<[^>]+>/g, ''),
            link_preview_options: { is_disabled: true },
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          });
        }
        throw innerErr;
      }
    }
    throw err;
  }
}

/**
 * Updates an existing Bot message cleanly in place with automatic custom-emoji fallback.
 */
export async function editRichCard(chatId, messageId, { html, markdown, inlineKeyboard }) {
  const text = String(html || markdown || '').trim();
  const replyMarkup =
    Array.isArray(inlineKeyboard) && inlineKeyboard.length > 0
      ? { inline_keyboard: inlineKeyboard }
      : undefined;

  const tryEdit = (payloadText, useHtml = true) =>
    api.editMessageText({
      chat_id: chatId,
      message_id: messageId,
      text: payloadText,
      ...(useHtml ? { parse_mode: 'HTML' } : {}),
      link_preview_options: { is_disabled: true },
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });

  try {
    return await tryEdit(text, true);
  } catch (err) {
    if (err instanceof BotApiError && err.code === 400) {
      const desc = String(err.description || '').toLowerCase();
      if (desc.includes('message is not modified')) {
        return null;
      }
      if (isEmojiOrEntityError(err)) {
        try {
          return await tryEdit(stripCustomEmojiTags(text), true);
        } catch (retryErr) {
          if (
            retryErr instanceof BotApiError &&
            String(retryErr.description || '').toLowerCase().includes('message is not modified')
          ) {
            return null;
          }
        }
      }
      return sendRichCard(chatId, { html, markdown, inlineKeyboard });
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
  const eBrand = renderSlotEmoji('brand', settings);
  const eCoin = renderSlotEmoji('coin', settings);
  const eOrder = renderSlotEmoji('order', settings);
  const eOwner = renderSlotEmoji('owner', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);

  const infoQuote = quoteBlock([
    `👤 <b>အကောင့်:</b> ${escapeHtml(botUser.fullName)} (<code>@${escapeHtml(botUser.username || botUser.tgId)}</code>)`,
    `${eCoin} <b>လက်ကျန် Coin:</b> <code>${(botUser.balanceCoins || 0).toLocaleString('en-US')} Coins</code>`,
    `${eOrder} <b>ရောင်းချနေသော ပစ္စည်း:</b> <code>${productCount} မျိုး</code>`,
    `${eOwner} <b>အဆင့်:</b> ${botUser.isOwner ? 'Owner / Admin' : 'Verified Member'}`,
  ]);

  const customBanner = String(settings?.welcomeQuoteHtml || '').trim();
  const noteQuote = quoteBlock(
    customBanner
      ? `${eSparkle} ${customBanner}`
      : `${eSparkle} <i>Mini App စတိုး သို့မဟုတ် အောက်ပါ ခလုတ်များမှတစ်ဆင့် Telegram Premium, Stars &amp; TON တို့ကို ချက်ချင်း ဝယ်ယူနိုင်ပါသည်။</i>`
  );

  const html = [
    `${eBrand} <b>${escapeHtml(storeName)}</b>`,
    '',
    `မင်္ဂလာပါ <b>${escapeHtml(botUser.fullName)}</b>`,
    '',
    infoQuote,
    '',
    noteQuote,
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

  return { html, markdown: html, inlineKeyboard };
}

export function buildCatalogView(productList, activeCategory, settings) {
  const catLabel = CATEGORY_LABELS[activeCategory] || activeCategory;
  const eShop = renderSlotEmoji('shop', settings);
  const eBrand = renderSlotEmoji('brand', settings);
  const eCoin = renderSlotEmoji('coin', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);

  const listLines = productList.map(
    (p, idx) =>
      `${idx + 1}. <b>${escapeHtml(p.name)}</b>\n    ${eCoin} <code>${p.priceCoins} Coins</code> · 💵 $${Number(p.priceUsd).toFixed(2)} · ${eBrand} ${p.priceTon} TON`
  );

  const listQuote = quoteBlock(
    listLines.length > 0 ? listLines.join('\n\n') : 'ဤအမျိုးအစားတွင် ပစ္စည်းမရှိသေးပါ။',
    { expandable: listLines.length > 4 }
  );

  const html = [
    `${eShop} <b>စတိုး ပစ္စည်းစာရင်း — ${escapeHtml(catLabel)}</b>`,
    '',
    listQuote,
    '',
    quoteBlock(`${eSparkle} <i>အသေးစိတ်ကြည့်ရန် သို့မဟုတ် ဝယ်ယူရန် အောက်ပါ ခလုတ်များကို နှိပ်ပါ။</i>`),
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

  return { html, markdown: html, inlineKeyboard };
}

export function buildProductDetailView(product, botUser, settings) {
  const features = Array.isArray(product.features) ? product.features : [];
  const eBrand = renderSlotEmoji('brand', settings);
  const eCoin = renderSlotEmoji('coin', settings);
  const eSuccess = renderSlotEmoji('success', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);

  const featureLines = features.map((f) => `${eSuccess} ${escapeHtml(f)}`);
  const descQuote = quoteBlock([
    product.description ? escapeHtml(product.description) : '',
    featureLines.length ? '' : null,
    featureLines.length ? `${eSparkle} <b>ပါဝင်သော အချက်များ</b>` : null,
    ...featureLines,
  ]);

  const priceQuote = quoteBlock([
    `${eCoin} <b>Store Coins:</b> <code>${product.priceCoins} Coins</code>`,
    `💵 <b>USD တန်ဖိုး:</b> <code>$${Number(product.priceUsd).toFixed(2)}</code>`,
    `${eBrand} <b>TON တန်ဖိုး:</b> <code>${product.priceTon} TON</code>`,
    `💼 <b>သင့်လက်ကျန်:</b> <code>${(botUser?.balanceCoins || 0).toLocaleString('en-US')} Coins</code>`,
  ]);

  const html = [
    `${eBrand} <b>${escapeHtml(product.name)}</b>`,
    product.subtitle ? `<i>${escapeHtml(product.subtitle)}</i>` : null,
    '',
    descQuote,
    '',
    priceQuote,
  ]
    .filter((v) => v !== null)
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

  return { html, markdown: html, inlineKeyboard };
}

export function buildTopupMenuView(packages, accounts, botUser, settings) {
  const eCoin = renderSlotEmoji('coin', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);

  const accQuote = quoteBlock([
    `💳 <b>ငွေလွှဲရမည့် အကောင့်များ</b>`,
    ...accounts.map(
      (a) =>
        `• <b>${escapeHtml(a.providerName)}:</b> <code>${escapeHtml(a.accountNumber)}</code> (${escapeHtml(a.accountName)})`
    ),
  ]);

  const pkgQuote = quoteBlock([
    `${eSparkle} <b>Coin ဈေးနှုန်းများ</b>`,
    ...packages.map(
      (p) =>
        `• <code>${p.coins} Coins</code> — <b>${formatMmk(p.priceKyat)}</b>${p.bonus ? ` <i>(${escapeHtml(p.bonus)})</i>` : ''}`
    ),
  ]);

  const html = [
    `${eCoin} <b>Coin ဖြည့်သွင်းရန် (Top-up)</b>`,
    `💼 လက်ရှိ Coin လက်ကျန်: <code>${(botUser?.balanceCoins || 0).toLocaleString('en-US')} Coins</code>`,
    '',
    accQuote,
    '',
    pkgQuote,
    '',
    quoteBlock('<i>အောက်ပါ Package တစ်ခုကို ရွေးချယ်ပြီး ငွေလွှဲပြေစာ Ref ပေးပို့နိုင်ပါသည်။</i>'),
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

  return { html, markdown: html, inlineKeyboard };
}

export function buildTopupProviderView(pkg, accounts, settings) {
  const eCoin = renderSlotEmoji('coin', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);

  const accQuote = quoteBlock(
    accounts.map(
      (a) =>
        `• <b>${escapeHtml(a.providerName)}:</b> <code>${escapeHtml(a.accountNumber)}</code> (${escapeHtml(a.accountName)})`
    )
  );

  const html = [
    `💳 <b>${pkg.coins} Coins — ${formatMmk(pkg.priceKyat)}</b>`,
    '',
    accQuote,
    '',
    quoteBlock(`${eSparkle} <i>အထက်ပါ အကောင့်တစ်ခုသို့ ငွေလွှဲပြီးနောက် Pay အမျိုးအစားကို နှိပ်ပါ (${eCoin} ချက်ချင်းစစ်ဆေးပေးပါမည်)။</i>`),
  ].join('\n');

  const inlineKeyboard = accounts.map((a) => [
    {
      text: `💸 ${a.providerName} (${a.accountNumber}) ဖြင့် လွှဲပြီး`,
      callback_data: `pay:${pkg.slug}:${a.slug}`,
    },
  ]);
  inlineKeyboard.push([{ text: '⬅️ Package ပြန်ရွေးမည်', callback_data: 'menu:topup' }]);

  return { html, markdown: html, inlineKeyboard };
}

export function buildOrdersView(orderList, isAdmin = false, settings) {
  const eOrder = renderSlotEmoji('order', settings);
  const eCoin = renderSlotEmoji('coin', settings);

  const lines = orderList.map(
    (o) =>
      `<code>${escapeHtml(o.orderNumber)}</code> · ${formatStatusBadge(o.status)}\n  • ${escapeHtml(o.productName)} — ${eCoin} <code>${o.amountCoins} Coins</code>`
  );

  const listQuote = quoteBlock(
    lines.length > 0 ? lines.join('\n\n') : 'မှတ်တမ်း မရှိသေးပါ။',
    { expandable: lines.length > 4 }
  );

  const html = [
    `${eOrder} <b>${isAdmin ? 'စတိုး Orders &amp; Coin မှတ်တမ်းအားလုံး' : 'သင့်မှာယူမှု &amp; Coin မှတ်တမ်းများ'}</b>`,
    '',
    listQuote,
  ].join('\n');

  const inlineKeyboard = [[{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]];
  if (isAdmin) {
    inlineKeyboard.unshift([{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]);
  }

  return { html, markdown: html, inlineKeyboard };
}

export function buildSupportView(settings) {
  const channelUrl = normalizeTelegramLink(settings?.supportChannelLink);
  const groupUrl = normalizeTelegramLink(settings?.supportGroupLink);
  const eSupport = renderSlotEmoji('support', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);

  const linksQuote = quoteBlock([
    channelUrl ? `📢 <b>Official Channel:</b> ${escapeHtml(channelUrl)}` : '',
    groupUrl ? `👥 <b>Community Group:</b> ${escapeHtml(groupUrl)}` : '',
    !channelUrl && !groupUrl ? 'လက်ရှိ Channel / Group လင့်ခ် ထည့်သွင်းထားခြင်း မရှိသေးပါ။' : '',
  ]);

  const html = [
    `${eSupport} <b>အကူအညီနှင့် တရားဝင် Channel / Group</b>`,
    '',
    linksQuote,
    '',
    quoteBlock(`${eSparkle} <i>အော်ဒါအခြေအနေ စစ်ဆေးလိုပါက ၂၄ နာရီ ဆက်သွယ်နိုင်ပါသည်။</i>`),
  ].join('\n');

  const inlineKeyboard = [];
  if (channelUrl) inlineKeyboard.push([{ text: '📢 Official Channel ဖွင့်မည်', url: channelUrl }]);
  if (groupUrl) inlineKeyboard.push([{ text: '👥 Support Group ဖွင့်မည်', url: groupUrl }]);
  inlineKeyboard.push([{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]);

  return { html, markdown: html, inlineKeyboard };
}

export function buildBanView(botUser, settings) {
  const channelUrl = normalizeTelegramLink(settings?.supportChannelLink);
  const reason = botUser?.banReason || 'Admin မှ ယာယီပိတ်ထားပါသည်။';
  const eAlert = renderSlotEmoji('alert', settings);

  const html = [
    `${eAlert} <b>အကောင့် ယာယီပိတ်ထားပါသည်</b>`,
    '',
    quoteBlock([
      `🆔 <b>Telegram ID:</b> <code>${escapeHtml(botUser?.tgId)}</code>`,
      `📝 <b>အကြောင်းပြချက်:</b> ${escapeHtml(reason)}`,
    ]),
  ].join('\n');

  const inlineKeyboard = [];
  if (channelUrl) inlineKeyboard.push([{ text: '💬 Support ဆက်သွယ်ရန်', url: channelUrl }]);

  return { html, markdown: html, inlineKeyboard };
}

export function buildAdminPanelView(stats, pendingTopups, pendingOrders, settings) {
  const eOwner = renderSlotEmoji('owner', settings);
  const eOrder = renderSlotEmoji('order', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);

  const statsQuote = quoteBlock([
    `💵 <b>စုစုပေါင်း ဝင်ငွေ:</b> <code>$${stats.totalRevenueUsd.toFixed(2)}</code>`,
    `${eOrder} <b>စုစုပေါင်း အော်ဒါ:</b> <code>${stats.totalOrders}</code>`,
    `🛍️ <b>ရောင်းရန်ရှိ ပစ္စည်း:</b> <code>${stats.activeProducts}</code>`,
    `🎯 <b>အောင်မြင်မှုနှုန်း:</b> <code>${stats.completedRate}%</code>`,
    `⏳ <b>စောင့်ဆိုင်း Top-up:</b> <code>${pendingTopups.length}</code> | <b>Order:</b> <code>${pendingOrders.length}</code>`,
  ]);

  const cmdQuote = quoteBlock(
    [
      `⚡ <b>Admin Commands (Owner Only)</b>`,
      `• <code>/addcoin &lt;tg_id&gt; &lt;amount&gt;</code> — Coin ထည့်/နှုတ်`,
      `• <code>/ban &lt;tg_id&gt; [reason]</code> · <code>/unban &lt;tg_id&gt;</code>`,
      `• <code>/setapp &lt;https_url&gt;</code> — Mini App URL ပြောင်း`,
      `• <code>/setchannel &lt;link&gt;</code> · <code>/setgroup &lt;link&gt;</code>`,
      `• <code>/emojis</code> — Telegram Premium Emoji စီမံရန်`,
      `• <code>/setquote &lt;စာသား&gt;</code> — Welcome Quote ပြင်ရန်`,
      `• <code>/broadcast &lt;စာသား&gt;</code> — User အားလုံးထံ ပို့ရန်`,
    ],
    { expandable: true }
  );

  const html = [
    `${eOwner} <b>Owner Control Panel — ${escapeHtml(settings?.storeName || 'XV Shop')}</b>`,
    '',
    statsQuote,
    '',
    cmdQuote,
    '',
    quoteBlock(`${eSparkle} <i>Bot စာသားများတွင် Telegram Premium Emoji ထည့်ရန် အောက်ပါ ခလုတ်ကို နှိပ်ပါ။</i>`),
  ].join('\n');

  const inlineKeyboard = [
    [
      { text: `⏳ Top-ups (${pendingTopups.length})`, callback_data: 'admin:topups' },
      { text: `📦 All Orders (${stats.totalOrders})`, callback_data: 'admin:orders' },
    ],
    [{ text: '✨ Premium Emoji & Quote စီမံရန်', callback_data: 'admin:emojis' }],
    [
      { text: '🔄 Refresh Stats', callback_data: 'admin:panel' },
      { text: '🏠 Buyer View', callback_data: 'menu:home' },
    ],
  ];

  return { html, markdown: html, inlineKeyboard };
}

export function buildAdminEmojiPanelView(settings) {
  const eSparkle = renderSlotEmoji('sparkle', settings);
  const eOwner = renderSlotEmoji('owner', settings);

  const slotLines = EMOJI_SLOTS.map((s) => {
    const current = renderSlotEmoji(s.slot, settings);
    const hasCustom = Boolean(settings?.customEmojis?.[s.slot]?.id);
    return `${current} <b>${escapeHtml(s.label)}</b> (<code>${s.slot}</code>) — ${
      hasCustom ? '✅ Premium Set' : 'Default'
    }`;
  });

  const bannerPreview = String(settings?.welcomeQuoteHtml || '').trim();

  const html = [
    `${eOwner} <b>Telegram Premium Emoji စီမံခန့်ခွဲမှု (Owner Only)</b>`,
    '',
    quoteBlock(slotLines),
    '',
    quoteBlock([
      `${eSparkle} <b>လက်ရှိ Welcome Quote:</b>`,
      bannerPreview || '<i>(Default စာသားကို အသုံးပြုထားပါသည်)</i>',
    ]),
    '',
    quoteBlock(
      '<i>အောက်ပါ ခလုတ်တစ်ခုကို နှိပ်ပြီး Telegram Premium Emoji တိုက်ရိုက် ပေးပို့၍ အလွယ်တကူ ပြောင်းလဲနိုင်ပါသည်။</i>'
    ),
  ].join('\n');

  const inlineKeyboard = [];
  for (let i = 0; i < EMOJI_SLOTS.length; i += 2) {
    const a = EMOJI_SLOTS[i];
    const b = EMOJI_SLOTS[i + 1];
    const row = [{ text: `${a.defaultEmoji} ${a.slot}`, callback_data: `admin:pickemoji:${a.slot}` }];
    if (b) {
      row.push({ text: `${b.defaultEmoji} ${b.slot}`, callback_data: `admin:pickemoji:${b.slot}` });
    }
    inlineKeyboard.push(row);
  }
  inlineKeyboard.push([
    { text: '📝 Welcome Quote ပြင်မည်', callback_data: 'admin:setquote' },
    { text: '🔄 Emoji Reset', callback_data: 'admin:resetemojis' },
  ]);
  inlineKeyboard.push([{ text: '⬅️ Owner Panel', callback_data: 'admin:panel' }]);

  return { html, markdown: html, inlineKeyboard };
}
