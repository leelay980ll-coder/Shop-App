import { kv, tasks } from 'sdk';
import {
  EMOJI_SLOT_MAP,
  escapeHtml,
  formatMmk,
  normalizeHttpsAppUrl,
  normalizeTelegramLink,
  parseAdminNumberArg,
  parseTgEmojiInput,
  quoteBlock,
  renderSlotEmoji,
  renderTelegramEntitiesToHtml,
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
  buildWelcomeView,
  sendRichCard,
} from '../lib/richUi.js';
import {
  adjustUserCoinsByOwner,
  claimInitialOwner,
  createTopupSubmission,
  ensureStoreSeeded,
  getProductBySlug,
  getStatsSummary,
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
} from '../lib/storeService.js';

function sessionKey(tgId) {
  return `chat_session:${tgId}`;
}

async function notifyAllOwners(payload) {
  try {
    await tasks.enqueue('notifyOwners', payload);
  } catch {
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
  const rawText = String(message.text || '');
  const text = rawText.trim();
  const entities = Array.isArray(message.entities) ? message.entities : [];

  if (botUser.isBanned && !botUser.isOwner) {
    await sendRichCard(chatId, buildBanView(botUser, settings));
    return;
  }

  const [commandRaw, ...args] = text.split(/\s+/);
  const command = (commandRaw || '').split('@')[0].toLowerCase();

  const eSuccess = renderSlotEmoji('success', settings);
  const eCoin = renderSlotEmoji('coin', settings);
  const eOrder = renderSlotEmoji('order', settings);
  const eOwner = renderSlotEmoji('owner', settings);
  const eSparkle = renderSlotEmoji('sparkle', settings);
  const eAlert = renderSlotEmoji('alert', settings);

  // First-time atomic Owner claim
  if (command === '/claimowner') {
    const res = await claimInitialOwner(message.from);
    if (!res.ok) {
      await sendRichCard(chatId, {
        html: [
          `⚠️ <b>Owner သတ်မှတ်ပြီးသား ဖြစ်ပါသည်</b>`,
          '',
          quoteBlock('ဤ Bot တွင် Owner အကောင့် ချိတ်ဆက်ပြီးသား ရှိနေပါသည်။'),
        ].join('\n'),
        inlineKeyboard: [[{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]],
      });
      return;
    }

    await sendRichCard(chatId, {
      html: [
        `${eOwner} <b>Owner အဖြစ် အောင်မြင်စွာ ချိတ်ဆက်ပြီးပါပြီ</b>`,
        '',
        quoteBlock([
          `🆔 <b>Telegram ID:</b> <code>${res.user.tgId}</code>`,
          `${eSparkle} <code>/admin</code> သို့မဟုတ် <code>/emojis</code> ရိုက်၍ Owner Panel နှင့် Premium Emoji စီမံနိုင်ပါပြီ။`,
        ]),
      ].join('\n'),
      inlineKeyboard: [
        [{ text: '👑 Owner Control Panel ဖွင့်မည်', callback_data: 'admin:panel' }],
        [{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }],
      ],
    });
    return;
  }

  // Handle interactive prompt sessions
  if (!text.startsWith('/') && text.length > 0) {
    const session = await kv.get(sessionKey(botUser.tgId));

    // Owner-only: await Telegram Premium Emoji input for a specific slot
    if (session && session.step === 'await_owner_emoji') {
      await kv.delete(sessionKey(botUser.tgId));
      if (!botUser.isOwner) {
        await sendRichCard(chatId, {
          html: `${eAlert} <b>Owner သာ ပြင်ဆင်ခွင့်ရှိပါသည်။</b>`,
        });
        return;
      }

      const slotMeta = EMOJI_SLOT_MAP[session.slot];
      const parsed = parseTgEmojiInput(
        rawText,
        entities,
        slotMeta?.defaultEmoji || '✨'
      );
      if (!parsed || !slotMeta) {
        await sendRichCard(chatId, {
          html: [
            `⚠️ <b>Premium Emoji မတွေ့ပါ</b>`,
            '',
            quoteBlock([
              `Telegram Emoji Keyboard မှ <b>Premium Emoji</b> တစ်ခုကို တိုက်ရိုက်ပေးပို့ပါ (သို့) <code>emoji_id</code> ဂဏန်းထည့်ပါ။`,
            ]),
          ].join('\n'),
          inlineKeyboard: [[{ text: '⬅️ Emoji Panel သို့', callback_data: 'admin:emojis' }]],
        });
        return;
      }

      const nextCustomEmojis = {
        ...(settings.customEmojis || {}),
        [slotMeta.slot]: parsed,
      };
      const nextSettings = await updateStoreConfig({ customEmojis: nextCustomEmojis });
      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>Premium Emoji သိမ်းဆည်းပြီးပါပြီ</b>`,
          '',
          quoteBlock([
            `🏷️ <b>Slot:</b> <code>${slotMeta.slot}</code> (${escapeHtml(slotMeta.label)})`,
            `✨ <b>Preview:</b> <tg-emoji emoji-id="${parsed.id}">${escapeHtml(parsed.fallback)}</tg-emoji>`,
            `🆔 <b>Emoji ID:</b> <code>${parsed.id}</code>`,
          ]),
        ].join('\n'),
        inlineKeyboard: [
          [{ text: '✨ Emoji စာရင်းသို့ ပြန်မည်', callback_data: 'admin:emojis' }],
          [{ text: '🏠 Buyer Preview ကြည့်မည်', callback_data: 'menu:home' }],
        ],
      });
      void nextSettings;
      return;
    }

    // Owner-only: await Welcome Quote text (with optional Telegram Premium Emojis)
    if (session && session.step === 'await_owner_quote') {
      await kv.delete(sessionKey(botUser.tgId));
      if (!botUser.isOwner) {
        await sendRichCard(chatId, {
          html: `${eAlert} <b>Owner သာ ပြင်ဆင်ခွင့်ရှိပါသည်။</b>`,
        });
        return;
      }

      const quoteHtml = renderTelegramEntitiesToHtml(rawText, entities, 0).trim();
      const isReset = text.toLowerCase() === 'reset' || text.toLowerCase() === 'default';
      const nextSettings = await updateStoreConfig({
        welcomeQuoteHtml: isReset ? '' : quoteHtml,
      });

      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>Welcome Quote အပ်ဒိတ်လုပ်ပြီးပါပြီ</b>`,
          '',
          quoteBlock(
            nextSettings.welcomeQuoteHtml || '<i>(Default Quote သို့ ပြန်ပြောင်းပြီးပါပြီ)</i>'
          ),
        ].join('\n'),
        inlineKeyboard: [
          [{ text: '✨ Emoji & Quote Panel', callback_data: 'admin:emojis' }],
          [{ text: '🏠 Buyer Preview ကြည့်မည်', callback_data: 'menu:home' }],
        ],
      });
      return;
    }

    if (session && session.step === 'await_order_target') {
      await kv.delete(sessionKey(botUser.tgId));
      const orderRes = await placeCoinOrder({
        buyerTgId: botUser.tgId,
        productSlug: session.productSlug,
        targetInfo: text,
      });

      if (!orderRes.ok) {
        await sendRichCard(chatId, {
          html: [
            `⚠️ <b>အော်ဒါတင်ရာတွင် အခက်အခဲရှိနေပါသည်</b>`,
            '',
            quoteBlock(
              orderRes.error === 'INSUFFICIENT_COINS'
                ? `${eCoin} <b>Coin မလုံလောက်ပါ</b>\nလိုအပ်ချက်: <code>${orderRes.required} Coins</code> · လက်ကျန်: <code>${orderRes.balance} Coins</code>`
                : 'ထပ်မံကြိုးစားကြည့်ပါ။'
            ),
          ].join('\n'),
          inlineKeyboard: [
            [{ text: '🪙 Coin ဖြည့်မည်', callback_data: 'menu:topup' }],
            [{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }],
          ],
        });
        return;
      }

      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>အော်ဒါတင်ခြင်း အောင်မြင်ပါသည်</b>`,
          '',
          quoteBlock([
            `🧾 <b>Order #:</b> <code>${escapeHtml(orderRes.order.orderNumber)}</code>`,
            `${eOrder} <b>ပစ္စည်း:</b> ${escapeHtml(orderRes.product.name)}`,
            `🎯 <b>Target:</b> <code>${escapeHtml(orderRes.order.targetInfo)}</code>`,
            `${eCoin} <b>ပေးချေငွေ:</b> <code>${orderRes.order.amountCoins} Coins</code>`,
            `💼 <b>ကျန်ရှိ Coin:</b> <code>${orderRes.user.balanceCoins} Coins</code>`,
          ]),
          '',
          quoteBlock(`${eSparkle} <i>Admin မှ စစ်ဆေးပြီး အမြန်ဆုံး ပေးပို့ပေးပါမည်။</i>`),
        ].join('\n'),
        inlineKeyboard: [
          [{ text: '📦 မှာယူမှု မှတ်တမ်း', callback_data: 'menu:orders' }],
          [{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }],
        ],
      });

      await notifyAllOwners({
        html: [
          `${eOrder} <b>အော်ဒါအသစ် (${escapeHtml(orderRes.order.orderNumber)})</b>`,
          '',
          quoteBlock([
            `👤 <b>Buyer:</b> ${escapeHtml(botUser.fullName)} (<code>@${escapeHtml(botUser.username || botUser.tgId)}</code>)`,
            `🆔 <b>Buyer ID:</b> <code>${botUser.tgId}</code>`,
            `💎 <b>ပစ္စည်း:</b> ${escapeHtml(orderRes.product.name)}`,
            `🎯 <b>Target:</b> <code>${escapeHtml(orderRes.order.targetInfo)}</code>`,
            `${eCoin} <b>တန်ဖိုး:</b> <code>${orderRes.order.amountCoins} Coins</code> ($${orderRes.order.amountUsd})`,
          ]),
        ].join('\n'),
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
          html: [
            `⚠️ <b>Top-up တင်မရပါ</b>`,
            '',
            quoteBlock('ကျေးဇူးပြု၍ Coin Top-up မီနူးမှ ပြန်လည်ကြိုးစားပါ။'),
          ].join('\n'),
          inlineKeyboard: [[{ text: '🪙 ပြန်ကြိုးစားမည်', callback_data: 'menu:topup' }]],
        });
        return;
      }

      const reqRow = topupRes.request;
      await sendRichCard(chatId, {
        html: [
          `${eCoin} <b>Coin ဖြည့်သွင်းမှု တောင်းဆိုပြီးပါပြီ</b>`,
          '',
          quoteBlock([
            `🧾 <b>Request #:</b> <code>${escapeHtml(reqRow.requestNumber)}</code>`,
            `${eCoin} <b>Package:</b> <code>+${reqRow.coins} Coins</code>`,
            `💵 <b>Amount:</b> <b>${formatMmk(reqRow.priceKyat)}</b>`,
            `💳 <b>Provider:</b> ${escapeHtml(reqRow.provider)}`,
            `🔢 <b>Tx Ref:</b> <code>${escapeHtml(reqRow.transactionRef)}</code>`,
            `⏳ <b>Status:</b> Pending Approval`,
          ]),
          '',
          quoteBlock(`${eSparkle} <i>Owner စစ်ဆေးအတည်ပြုပြီးသည်နှင့် Coin ချက်ချင်း ဝင်ရောက်ပါမည်။</i>`),
        ].join('\n'),
        inlineKeyboard: [[{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]],
      });

      await notifyAllOwners({
        html: [
          `💳 <b>Coin Top-up အသစ် (${escapeHtml(reqRow.requestNumber)})</b>`,
          '',
          quoteBlock([
            `👤 <b>Buyer:</b> ${escapeHtml(botUser.fullName)} (<code>@${escapeHtml(botUser.username || botUser.tgId)}</code>)`,
            `🆔 <b>Telegram ID:</b> <code>${botUser.tgId}</code>`,
            `${eCoin} <b>Coins:</b> <code>+${reqRow.coins} Coins</code>`,
            `💵 <b>Amount:</b> <b>${formatMmk(reqRow.priceKyat)}</b>`,
            `💳 <b>Pay Method:</b> ${escapeHtml(reqRow.provider)}`,
            `🔢 <b>Tx Ref:</b> <code>${escapeHtml(reqRow.transactionRef)}</code>`,
          ]),
        ].join('\n'),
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
      await sendRichCard(chatId, buildTopupMenuView(pkgs, accs, botUser, settings));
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
    await sendRichCard(chatId, buildTopupMenuView(pkgs, accs, botUser, settings));
    return;
  }

  if (command === '/orders') {
    const userOrders = await listOrdersForUser(botUser.tgId, 15);
    await sendRichCard(chatId, buildOrdersView(userOrders, false, settings));
    return;
  }

  if (command === '/help' || command === '/support') {
    await sendRichCard(chatId, buildSupportView(settings));
    return;
  }

  // Owner-only commands
  const ownerOnlyCommands = new Set([
    '/admin',
    '/owner',
    '/addcoin',
    '/ban',
    '/unban',
    '/setapp',
    '/setchannel',
    '/setgroup',
    '/broadcast',
    '/emojis',
    '/setemoji',
    '/clearmoji',
    '/setquote',
  ]);

  if (ownerOnlyCommands.has(command) && !botUser.isOwner) {
    await sendRichCard(chatId, {
      html: [
        `${eAlert} <b>Owner ခွင့်ပြုချက် လိုအပ်ပါသည်</b>`,
        '',
        quoteBlock('ဤ command နှင့် Telegram Premium Emoji စနစ်ကို Store Owner သာ အသုံးပြုခွင့်ရှိပါသည်။'),
      ].join('\n'),
      inlineKeyboard: [[{ text: '🏠 ပင်မစာမျက်နှာ', callback_data: 'menu:home' }]],
    });
    return;
  }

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

    if (command === '/emojis') {
      await sendRichCard(chatId, buildAdminEmojiPanelView(settings));
      return;
    }

    if (command === '/setemoji') {
      const slot = String(args[0] || '').trim().toLowerCase();
      const slotMeta = EMOJI_SLOT_MAP[slot];
      if (!slotMeta) {
        await sendRichCard(chatId, {
          html: [
            `✨ <b>/setemoji အသုံးပြုနည်း (Owner Only)</b>`,
            '',
            quoteBlock([
              `• <code>/setemoji &lt;slot&gt; &lt;emoji_or_id&gt;</code>`,
              `• <b>Slots:</b> <code>${Object.keys(EMOJI_SLOT_MAP).join(', ')}</code>`,
              `• <i>သို့မဟုတ် <code>/emojis</code> နှိပ်ပြီး ခလုတ်ဖြင့် Emoji တိုက်ရိုက်ပို့နိုင်ပါသည်။</i>`,
            ]),
          ].join('\n'),
          inlineKeyboard: [[{ text: '✨ Emoji Panel ဖွင့်မည်', callback_data: 'admin:emojis' }]],
        });
        return;
      }

      const cmdMatch = rawText.match(/^\/setemoji(?:@\w+)?\s+\S+\s+/i);
      const argSliceStart = cmdMatch ? cmdMatch[0].length : 0;
      const slicedEntities = entities.filter((ent) => ent.offset >= argSliceStart).map((ent) => ({
        ...ent,
        offset: ent.offset - argSliceStart,
      }));
      const parsed = parseTgEmojiInput(
        argSliceStart ? rawText.slice(argSliceStart) : '',
        slicedEntities,
        slotMeta.defaultEmoji
      );

      if (!parsed) {
        await sendRichCard(chatId, {
          html: [
            `⚠️ <b>Premium Emoji မတွေ့ပါ</b>`,
            '',
            quoteBlock(`ဥပမာ: <code>/setemoji ${slot} </code> နောက်တွင် Telegram Premium Emoji တိုက်ရိုက်ထည့်ပါ (သို့) Emoji ID ထည့်ပါ။`),
          ].join('\n'),
          inlineKeyboard: [[{ text: '✨ Emoji Panel', callback_data: 'admin:emojis' }]],
        });
        return;
      }

      await updateStoreConfig({
        customEmojis: { ...(settings.customEmojis || {}), [slot]: parsed },
      });
      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>${escapeHtml(slotMeta.label)} Emoji ပြောင်းပြီးပါပြီ</b>`,
          '',
          quoteBlock([
            `🏷️ <b>Slot:</b> <code>${slot}</code>`,
            `✨ <b>Preview:</b> <tg-emoji emoji-id="${parsed.id}">${escapeHtml(parsed.fallback)}</tg-emoji>`,
          ]),
        ].join('\n'),
        inlineKeyboard: [[{ text: '✨ Emoji Panel', callback_data: 'admin:emojis' }]],
      });
      return;
    }

    if (command === '/clearmoji') {
      const target = String(args[0] || 'all').trim().toLowerCase();
      if (target === 'all') {
        await updateStoreConfig({ customEmojis: {}, welcomeQuoteHtml: '' });
      } else if (EMOJI_SLOT_MAP[target]) {
        const copy = { ...(settings.customEmojis || {}) };
        delete copy[target];
        await updateStoreConfig({ customEmojis: copy });
      }
      const nextSettings = await getStoreConfig();
      await sendRichCard(chatId, buildAdminEmojiPanelView(nextSettings));
      return;
    }

    if (command === '/setquote') {
      const cmdMatch = rawText.match(/^\/setquote(?:@\w+)?\s*/i);
      const bodyOffset = cmdMatch ? cmdMatch[0].length : '/setquote'.length;
      const bodyText = rawText.slice(bodyOffset).trim();
      if (!bodyText) {
        await kv.set(sessionKey(botUser.tgId), { step: 'await_owner_quote' }, { ttl: 900 });
        await sendRichCard(chatId, {
          html: [
            `📝 <b>Welcome Quote ပြင်ဆင်ရန် (Owner Only)</b>`,
            '',
            quoteBlock(
              'Welcome စာမျက်နှာတွင် ပြသလိုသော Quote စာသား (Telegram Premium Emoji များပါ ထည့်နိုင်သည်) ကို စာရိုက်ပေးပို့ပါ။ Default ပြန်ထားလိုပါက <code>reset</code> ဟု ပို့ပါ။'
            ),
          ].join('\n'),
          inlineKeyboard: [[{ text: '❌ ပယ်ဖျက်မည်', callback_data: 'admin:emojis' }]],
        });
        return;
      }

      const isReset = bodyText.toLowerCase() === 'reset' || bodyText.toLowerCase() === 'default';
      const quoteHtml = isReset
        ? ''
        : renderTelegramEntitiesToHtml(rawText, entities, bodyOffset).trim();
      const nextSettings = await updateStoreConfig({ welcomeQuoteHtml: quoteHtml });
      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>Welcome Quote အပ်ဒိတ်လုပ်ပြီးပါပြီ</b>`,
          '',
          quoteBlock(
            nextSettings.welcomeQuoteHtml || '<i>(Default Quote သို့ ပြန်ပြောင်းပြီးပါပြီ)</i>'
          ),
        ].join('\n'),
        inlineKeyboard: [
          [{ text: '🏠 Buyer Preview ကြည့်မည်', callback_data: 'menu:home' }],
          [{ text: '✨ Emoji Panel', callback_data: 'admin:emojis' }],
        ],
      });
      return;
    }

    if (command === '/addcoin') {
      const targetId = parseAdminNumberArg(args[0]);
      const delta = parseAdminNumberArg(args[1]);
      if (!targetId || !delta) {
        await sendRichCard(chatId, {
          html: quoteBlock(
            'အသုံးပြုပုံ: <code>/addcoin &lt;telegram_id&gt; &lt;amount&gt;</code> (ဥပမာ <code>/addcoin 123456789 500</code> သို့မဟုတ် <code>-100</code>)'
          ),
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
        return;
      }

      const res = await adjustUserCoinsByOwner(targetId, delta);
      if (!res.ok) {
        await sendRichCard(chatId, {
          html: [
            `⚠️ <b>User မတွေ့ပါ</b>`,
            '',
            quoteBlock('Target user သည် Bot ကို <code>/start</code> နှိပ်ထားပြီး ဖြစ်ရပါမည်။'),
          ].join('\n'),
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
        return;
      }

      const stats = await getStatsSummary();
      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>Coin ပြင်ဆင်ပြီးပါပြီ (${escapeHtml(res.order.orderNumber)})</b>`,
          '',
          quoteBlock([
            `👤 <b>User:</b> ${escapeHtml(res.user.fullName)} (<code>${res.user.tgId}</code>)`,
            `${eCoin} <b>Change:</b> <code>${delta > 0 ? `+${delta}` : delta} Coins</code>`,
            `💼 <b>New Balance:</b> <code>${res.user.balanceCoins} Coins</code>`,
            `💵 <b>Store Revenue:</b> <code>$${stats.totalRevenueUsd.toFixed(2)}</code> · 📦 <b>Orders:</b> <code>${stats.totalOrders}</code>`,
          ]),
        ].join('\n'),
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });

      await sendRichCard(res.user.tgId, {
        html: [
          `${eCoin} <b>Coin လက်ကျန် အပ်ဒိတ် (${escapeHtml(res.order.orderNumber)})</b>`,
          '',
          quoteBlock([
            delta > 0
              ? `Owner မှ သင့်အကောင့်သို့ <b>+${delta} Coins</b> ထည့်သွင်းပေးပြီးပါပြီ။`
              : `Owner မှ သင့်အကောင့်မှ <b>${Math.abs(delta)} Coins</b> နှုတ်ယူပြင်ဆင်ထားပါသည်။`,
            `💼 <b>လက်ရှိ Coin လက်ကျန်:</b> <code>${res.user.balanceCoins} Coins</code>`,
          ]),
        ].join('\n'),
        inlineKeyboard: [[{ text: '📦 မှတ်တမ်းကြည့်မည်', callback_data: 'menu:orders' }]],
      });
      return;
    }

    if (command === '/ban') {
      const targetId = parseAdminNumberArg(args[0]);
      if (!targetId) {
        await sendRichCard(chatId, {
          html: quoteBlock('အသုံးပြုပုံ: <code>/ban &lt;telegram_id&gt; [reason]</code>'),
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
        return;
      }
      const reason = args.slice(1).join(' ').trim() || 'Admin မှ ပိတ်ထားပါသည်။';
      const updated = await setUserBanStatus(targetId, true, reason);
      await sendRichCard(chatId, {
        html: [
          `${eAlert} <b>User Ban ပြီးပါပြီ</b>`,
          '',
          quoteBlock([
            `🆔 <b>Telegram ID:</b> <code>${updated.tgId}</code>`,
            `📝 <b>အကြောင်းပြချက်:</b> ${escapeHtml(reason)}`,
          ]),
        ].join('\n'),
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });
      return;
    }

    if (command === '/unban') {
      const targetId = parseAdminNumberArg(args[0]);
      if (!targetId) {
        await sendRichCard(chatId, {
          html: quoteBlock('အသုံးပြုပုံ: <code>/unban &lt;telegram_id&gt;</code>'),
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
        return;
      }
      const updated = await setUserBanStatus(targetId, false, '');
      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>User Unban ပြီးပါပြီ</b>`,
          '',
          quoteBlock(`Telegram ID <code>${updated.tgId}</code> ကို ပြန်လည်ဖွင့်ပေးပြီးပါပြီ။`),
        ].join('\n'),
        inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
      });
      return;
    }

    if (command === '/setapp') {
      const appUrl = normalizeHttpsAppUrl(args[0]);
      if (!appUrl) {
        await sendRichCard(chatId, {
          html: quoteBlock(
            'HTTPS URL မှန်ကန်စွာ ထည့်ပါ (ဥပမာ <code>/setapp https://telegramshopapp.vercel.app</code>)'
          ),
        });
        return;
      }
      await updateStoreConfig({ miniAppUrl: appUrl });
      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>Mini App URL ပြောင်းပြီးပါပြီ</b>`,
          '',
          quoteBlock(`<code>${escapeHtml(appUrl)}</code>`),
        ].join('\n'),
        inlineKeyboard: [[{ text: '🏠 Home', callback_data: 'menu:home' }]],
      });
      return;
    }

    if (command === '/setchannel' || command === '/setgroup') {
      const link = normalizeTelegramLink(args[0]);
      if (!link) {
        await sendRichCard(chatId, {
          html: quoteBlock(
            `Telegram link မှန်ကန်စွာ ထည့်ပါ (ဥပမာ <code>${command} @your_channel</code>)`
          ),
        });
        return;
      }
      const patch =
        command === '/setchannel'
          ? { supportChannelLink: link }
          : { supportGroupLink: link };
      await updateStoreConfig(patch);
      await sendRichCard(chatId, {
        html: [
          `${eSuccess} <b>Support Link အပ်ဒိတ်လုပ်ပြီးပါပြီ</b>`,
          '',
          quoteBlock(escapeHtml(link)),
        ].join('\n'),
        inlineKeyboard: [[{ text: '💬 Support ကြည့်မည်', callback_data: 'menu:support' }]],
      });
      return;
    }

    if (command === '/broadcast') {
      const cmdMatch = rawText.match(/^\/broadcast(?:@\w+)?\s*/i);
      const bodyOffset = cmdMatch ? cmdMatch[0].length : '/broadcast'.length;
      const bodyText = rawText.slice(bodyOffset).trim();
      if (!bodyText) {
        await sendRichCard(chatId, {
          html: quoteBlock(
            'အသုံးပြုပုံ: <code>/broadcast သတင်းစကား...</code> (Telegram Premium Emoji များပါ ထည့်ပို့နိုင်သည်)'
          ),
        });
        return;
      }
      const richBroadcastHtml = renderTelegramEntitiesToHtml(rawText, entities, bodyOffset).trim();
      try {
        await tasks.enqueue('broadcastMessage', {
          html: richBroadcastHtml,
          markdown: bodyText,
          storeName: settings.storeName,
          customEmojis: settings.customEmojis || {},
        });
        await sendRichCard(chatId, {
          html: [
            `📣 <b>Broadcast စတင်ပေးပို့နေပါပြီ</b>`,
            '',
            quoteBlock(richBroadcastHtml),
          ].join('\n'),
          inlineKeyboard: [[{ text: '👑 Owner Panel', callback_data: 'admin:panel' }]],
        });
      } catch {
        await sendRichCard(chatId, {
          html: quoteBlock('Broadcast task ကို <code>npx tgcloud push</code> လုပ်ပြီးမှ အသုံးပြုနိုင်ပါမည်။'),
        });
      }
      return;
    }
  }

  // Default fallback: show store welcome card
  const prods = await listActiveProducts('all');
  await sendRichCard(chatId, buildWelcomeView(botUser, settings, prods.length));
}
