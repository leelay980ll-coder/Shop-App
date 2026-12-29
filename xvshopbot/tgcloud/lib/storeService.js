import { db, kv } from 'sdk';
import { eq, desc, asc, and, sql } from 'sdk/db';
import {
  botUsers,
  products,
  coinPackages,
  paymentAccounts,
  orders,
  topupRequests,
  storeSettings,
  coinLedger,
} from '../schema.js';
import {
  DEFAULT_STORE_SETTINGS,
  coinsToEstimatedUsd,
  computeStoreStatsSummary,
  generateOrderCode,
} from './formatters.js';

const SEED_PRODUCTS = [
  {
    slug: 'prod-1',
    category: 'telegram',
    name: 'Telegram ပရီမီယံ (၁ နှစ်)',
    subtitle: 'တရားဝင် လက်ဆောင်လင့်ခ် · ချက်ချင်းရရှိမည်',
    priceUsd: 28.5,
    priceTon: 4.8,
    priceCoins: 580,
    badge: 'အကောင်းဆုံး',
    popular: true,
    description:
      '4GB တင်နိုင်ခြင်း၊ ၂ ဆပိုမြန်သော ဒေါင်းလုပ်ဆွဲအား၊ သီးသန့်စတစ်ကာများနှင့် Verified Badge ပါဝင်သည်။',
    features: [
      '@BotFather / Gift Link ဖြင့် ချက်ချင်းပို့ပေးသည်',
      'အကောင့်ဝင်စရာမလိုပါ (Username/Link ဖြင့် ပို့သည်)',
      '၁ နှစ်တိတိ တရားဝင် အာမခံချက်',
    ],
    active: true,
    sortOrder: 1,
  },
  {
    slug: 'prod-2',
    category: 'stars',
    name: 'Telegram စတား (၅၀၀ Stars)',
    subtitle: 'ချန်နယ် Tips နှင့် မီနီအက်ပ်များအတွက်',
    priceUsd: 11.0,
    priceTon: 1.9,
    priceCoins: 220,
    badge: 'ရေပန်းစား',
    popular: true,
    description:
      'Telegram Stars လက်ကျန်ကို အကောင့်ထဲသို့ ချက်ချင်းဖြည့်သွင်းနိုင်ပါသည်။',
    features: [
      'အကောင့်ထဲသို့ ချက်ချင်းဝင်ရောက်မည်',
      'လုံခြုံစိတ်ချရသော တရားဝင်လွှဲပြောင်းမှု',
    ],
    active: true,
    sortOrder: 2,
  },
  {
    slug: 'prod-3',
    category: 'stars',
    name: 'Telegram စတား (၂,၅၀၀ Stars)',
    subtitle: 'အထူးပက်ကေ့ချ် · ၁၅% ပိုမိုသက်သာသည်',
    priceUsd: 49.0,
    priceTon: 8.2,
    priceCoins: 980,
    badge: '$8 သက်သာမည်',
    popular: false,
    description: 'ချန်နယ်ပိုင်ရှင်များအတွက် အထူး Stars အစုအဝေး။',
    features: ['စတား ၂,၅၀၀ ချက်ချင်းထည့်ပေးသည်', 'VIP ဖောက်သည်ဝန်ဆောင်မှု'],
    active: true,
    sortOrder: 3,
  },
  {
    slug: 'prod-4',
    category: 'ton',
    name: 'TON ခရစ်စတယ် (၁၀ TON)',
    subtitle: 'The Open Network · ဓာတ်ငွေ့ခနှင့် ရောင်းဝယ်ရန်',
    priceUsd: 58.0,
    priceTon: 10.0,
    priceCoins: 1150,
    badge: 'ဟော့',
    popular: true,
    description: 'Tonkeeper သို့မဟုတ် Telegram Wallet သို့ တိုက်ရိုက်ပို့ပေးသည်။',
    features: ['ပိုက်ဆံအိတ်ထဲသို့ ချက်ချင်းရောက်မည်', 'ဝန်ဆောင်ခ သက်သာသည်'],
    active: true,
    sortOrder: 4,
  },
  {
    slug: 'prod-5',
    category: 'telegram',
    name: 'ကိုယ်ပိုင် Telegram Bot (Source Code)',
    subtitle: 'အသင့်သုံး ရှော့ပင်း သို့မဟုတ် ကွန်မြူနတီ Bot',
    priceUsd: 85.0,
    priceTon: 14.5,
    priceCoins: 1700,
    badge: 'အထူးရွေးချယ်မှု',
    popular: false,
    description: 'ငွေပေးချေမှုခလုတ်များနှင့် အက်ဒမင်စနစ်ပါဝင်သော ကိုယ်ပိုင် Bot။',
    features: ['Serverless / JS ကုတ်အပြည့်အစုံ', 'တပ်ဆင်ပုံ အသေးစိတ်လမ်းညွှန်'],
    active: true,
    sortOrder: 5,
  },
  {
    slug: 'prod-6',
    category: 'boost',
    name: 'ချန်နယ် Boost (၁ လ · ၄ ခု)',
    subtitle: 'စတိုရီတင်ရန်နှင့် Custom Reactions အတွက်',
    priceUsd: 19.0,
    priceTon: 3.2,
    priceCoins: 380,
    badge: 'မြန်ဆန်',
    popular: false,
    description: 'သင့်ချန်နယ်ကို Level မြှင့်တင်ပြီး Story များတင်နိုင်ပါသည်။',
    features: ['Boost ၄ ခု ချက်ချင်းကျရောက်မည်', 'ရက် ၃၀ အကျုံးဝင်သည်'],
    active: true,
    sortOrder: 6,
  },
];

const SEED_COIN_PACKAGES = [
  { slug: 'c1', coins: 100, priceKyat: 3500, bonus: '', sortOrder: 1 },
  { slug: 'c2', coins: 300, priceKyat: 10000, bonus: '၁၀% ပိုရသည်', sortOrder: 2 },
  { slug: 'c3', coins: 600, priceKyat: 19000, bonus: '၁၅% ပိုရသည်', sortOrder: 3 },
  { slug: 'c4', coins: 1200, priceKyat: 36000, bonus: '၂၀% ပိုရသည်', sortOrder: 4 },
  { slug: 'c5', coins: 3000, priceKyat: 85000, bonus: '၃၀% ပိုရသည် (VIP)', sortOrder: 5 },
];

const SEED_PAYMENT_ACCOUNTS = [
  {
    slug: 'kpay',
    providerName: 'KBZ Pay',
    accountNumber: '09971234567',
    accountName: 'Kyaw Zin Win',
    active: true,
  },
  {
    slug: 'wave',
    providerName: 'Wave Pay',
    accountNumber: '09798765432',
    accountName: 'Kyaw Zin Win',
    active: true,
  },
];

export async function ensureStoreSeeded() {
  const productCount = await db.$count(products);
  if (productCount === 0) {
    await db
      .insert(products)
      .values(SEED_PRODUCTS)
      .onConflictDoNothing({ target: products.slug });
  }

  const pkgCount = await db.$count(coinPackages);
  if (pkgCount === 0) {
    await db
      .insert(coinPackages)
      .values(SEED_COIN_PACKAGES)
      .onConflictDoNothing({ target: coinPackages.slug });
  }

  const accCount = await db.$count(paymentAccounts);
  if (accCount === 0) {
    await db
      .insert(paymentAccounts)
      .values(SEED_PAYMENT_ACCOUNTS)
      .onConflictDoNothing({ target: paymentAccounts.slug });
  }

  const existingConfig = await db
    .select()
    .from(storeSettings)
    .where(eq(storeSettings.key, 'config'))
    .get();
  if (!existingConfig) {
    await db
      .insert(storeSettings)
      .values({ key: 'config', value: DEFAULT_STORE_SETTINGS })
      .onConflictDoNothing({ target: storeSettings.key });
  }
}

export async function getStoreConfig() {
  await ensureStoreSeeded();
  const row = await db
    .select()
    .from(storeSettings)
    .where(eq(storeSettings.key, 'config'))
    .get();
  return { ...DEFAULT_STORE_SETTINGS, ...(row?.value || {}) };
}

export async function updateStoreConfig(patch) {
  const current = await getStoreConfig();
  const next = { ...current, ...patch };
  await db
    .insert(storeSettings)
    .values({ key: 'config', value: next })
    .onConflictDoUpdate({
      target: storeSettings.key,
      set: { value: next },
    });
  return next;
}

export async function upsertTelegramUser(from) {
  if (!from || !from.id) return null;
  const tgId = Number(from.id);
  const fullName =
    [from.first_name, from.last_name].filter(Boolean).join(' ').trim() ||
    from.username ||
    `User ${tgId}`;
  const username = (from.username || '').replace(/^@+/, '').trim();

  await db
    .insert(botUsers)
    .values({
      tgId,
      username,
      fullName,
      balanceCoins: 0,
      isOwner: false,
      isBanned: false,
    })
    .onConflictDoUpdate({
      target: botUsers.tgId,
      set: {
        username,
        fullName,
        updatedAt: new Date(),
      },
    });

  return db.select().from(botUsers).where(eq(botUsers.tgId, tgId)).get();
}

export async function getUserByTgId(tgId) {
  return db.select().from(botUsers).where(eq(botUsers.tgId, Number(tgId))).get();
}

export async function listOwners() {
  return db.select().from(botUsers).where(eq(botUsers.isOwner, true)).all();
}

/**
 * Atomic first-run owner claim: succeeds only if no owner exists yet in bot_users.
 */
export async function claimInitialOwner(from) {
  const user = await upsertTelegramUser(from);
  if (!user) return { ok: false, reason: 'INVALID_USER' };
  if (user.isOwner) return { ok: true, alreadyOwner: true, user };

  const existingOwners = await listOwners();
  if (existingOwners.length > 0) {
    return { ok: false, reason: 'OWNER_ALREADY_EXISTS' };
  }

  const locked = await kv.add('store:owner_claimed_by', { tgId: user.tgId });
  if (!locked) {
    return { ok: false, reason: 'OWNER_ALREADY_EXISTS' };
  }

  const updated = await db
    .update(botUsers)
    .set({ isOwner: true, updatedAt: new Date() })
    .where(eq(botUsers.tgId, user.tgId))
    .returning();

  return { ok: true, alreadyOwner: false, user: updated[0] || user };
}

export async function listActiveProducts(category = 'all') {
  await ensureStoreSeeded();
  if (category && category !== 'all') {
    return db
      .select()
      .from(products)
      .where(and(eq(products.active, true), eq(products.category, category)))
      .orderBy(asc(products.sortOrder), asc(products.id))
      .all();
  }
  return db
    .select()
    .from(products)
    .where(eq(products.active, true))
    .orderBy(asc(products.sortOrder), asc(products.id))
    .all();
}

export async function getProductBySlug(slug) {
  await ensureStoreSeeded();
  return db.select().from(products).where(eq(products.slug, slug)).get();
}

export async function listCoinPackages() {
  await ensureStoreSeeded();
  return db
    .select()
    .from(coinPackages)
    .orderBy(asc(coinPackages.sortOrder), asc(coinPackages.id))
    .all();
}

export async function getCoinPackageBySlug(slug) {
  await ensureStoreSeeded();
  return db.select().from(coinPackages).where(eq(coinPackages.slug, slug)).get();
}

export async function listActivePaymentAccounts() {
  await ensureStoreSeeded();
  return db
    .select()
    .from(paymentAccounts)
    .where(eq(paymentAccounts.active, true))
    .orderBy(asc(paymentAccounts.id))
    .all();
}

export async function getPaymentAccountBySlug(slug) {
  await ensureStoreSeeded();
  return db
    .select()
    .from(paymentAccounts)
    .where(eq(paymentAccounts.slug, slug))
    .get();
}

export async function listOrdersForUser(tgId, limit = 15) {
  return db
    .select()
    .from(orders)
    .where(eq(orders.buyerTgId, Number(tgId)))
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(limit)
    .all();
}

export async function listRecentOrders(limit = 20) {
  return db
    .select()
    .from(orders)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(limit)
    .all();
}

export async function listPendingTopups(limit = 15) {
  return db
    .select()
    .from(topupRequests)
    .where(eq(topupRequests.status, 'pending'))
    .orderBy(desc(topupRequests.createdAt), desc(topupRequests.id))
    .limit(limit)
    .all();
}

export async function getStatsSummary() {
  await ensureStoreSeeded();
  const [allOrders, activeProductCount] = await Promise.all([
    db.select().from(orders).all(),
    db.$count(products, eq(products.active, true)),
  ]);
  return computeStoreStatsSummary(allOrders, activeProductCount);
}

export async function listAllUsers(limit = 200) {
  return db
    .select()
    .from(botUsers)
    .orderBy(desc(botUsers.updatedAt), desc(botUsers.id))
    .limit(limit)
    .all();
}

export async function listCoinLedger(tgId = null, limit = 50) {
  if (tgId != null) {
    return db
      .select()
      .from(coinLedger)
      .where(eq(coinLedger.tgId, Number(tgId)))
      .orderBy(desc(coinLedger.createdAt), desc(coinLedger.id))
      .limit(limit)
      .all();
  }
  return db
    .select()
    .from(coinLedger)
    .orderBy(desc(coinLedger.createdAt), desc(coinLedger.id))
    .limit(limit)
    .all();
}

/**
 * Places a Coin-paid product order with atomic balance guard + idempotent ledger check.
 */
export async function placeCoinOrder({ buyerTgId, productSlug, targetInfo, txKey }) {
  const effectiveTxKey = String(txKey || '').trim() || `order:${buyerTgId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

  const existingTx = await db
    .select()
    .from(coinLedger)
    .where(eq(coinLedger.txKey, effectiveTxKey))
    .get();
  if (existingTx) {
    const [existingOrder, existingUser, existingProd] = await Promise.all([
      db.select().from(orders).where(eq(orders.orderNumber, existingTx.refId)).get(),
      getUserByTgId(buyerTgId),
      getProductBySlug(productSlug),
    ]);
    return {
      ok: true,
      duplicate: true,
      order: existingOrder,
      user: existingUser,
      product: existingProd,
    };
  }

  const product = await getProductBySlug(productSlug);
  if (!product || !product.active) {
    return { ok: false, error: 'PRODUCT_NOT_FOUND' };
  }

  const user = await getUserByTgId(buyerTgId);
  if (!user) return { ok: false, error: 'USER_NOT_FOUND' };
  if (user.isBanned) return { ok: false, error: 'USER_BANNED', reason: user.banReason };

  const cost = Number(product.priceCoins) || 0;
  if (user.balanceCoins < cost) {
    return { ok: false, error: 'INSUFFICIENT_COINS', balance: user.balanceCoins, required: cost };
  }

  const updatedUsers = await db
    .update(botUsers)
    .set({
      balanceCoins: sql`${botUsers.balanceCoins} - ${cost}`,
      updatedAt: new Date(),
    })
    .where(and(eq(botUsers.tgId, user.tgId), sql`${botUsers.balanceCoins} >= ${cost}`))
    .returning();

  if (!updatedUsers.length) {
    return { ok: false, error: 'INSUFFICIENT_COINS', balance: user.balanceCoins, required: cost };
  }

  const updatedUser = updatedUsers[0];
  const orderNumber = generateOrderCode('TG');
  const inserted = await db
    .insert(orders)
    .values({
      orderNumber,
      buyerTgId: user.tgId,
      buyerUsername: user.username || String(user.tgId),
      productSlug: product.slug,
      productName: product.name,
      category: product.category,
      amountCoins: cost,
      amountUsd: product.priceUsd,
      paymentMethod: 'coin',
      targetInfo: String(targetInfo || `@${user.username || user.tgId}`).trim(),
      status: 'pending',
      notes: 'Bot မှ Coin ဖြင့် မှာယူထားပါသည်။',
    })
    .returning();

  await db
    .insert(coinLedger)
    .values({
      txKey: effectiveTxKey,
      tgId: user.tgId,
      delta: -cost,
      balanceBefore: user.balanceCoins,
      balanceAfter: updatedUser.balanceCoins,
      kind: 'purchase',
      refId: orderNumber,
      note: product.name,
    })
    .onConflictDoNothing({ target: coinLedger.txKey });

  return {
    ok: true,
    duplicate: false,
    order: inserted[0],
    user: updatedUser,
    product,
  };
}

export async function createTopupSubmission({
  buyerTgId,
  packageSlug,
  providerSlug,
  transactionRef,
}) {
  const user = await getUserByTgId(buyerTgId);
  if (!user) return { ok: false, error: 'USER_NOT_FOUND' };
  if (user.isBanned) return { ok: false, error: 'USER_BANNED', reason: user.banReason };

  const pkg = await getCoinPackageBySlug(packageSlug);
  if (!pkg) return { ok: false, error: 'PACKAGE_NOT_FOUND' };

  const account = await getPaymentAccountBySlug(providerSlug);
  const providerLabel = account ? account.providerName : String(providerSlug).toUpperCase();

  const requestNumber = generateOrderCode('TP');
  const inserted = await db
    .insert(topupRequests)
    .values({
      requestNumber,
      buyerTgId: user.tgId,
      buyerUsername: user.username || String(user.tgId),
      buyerFullName: user.fullName,
      coins: pkg.coins,
      priceKyat: pkg.priceKyat,
      provider: providerLabel,
      transactionRef: String(transactionRef || '').trim(),
      status: 'pending',
    })
    .returning();

  return { ok: true, request: inserted[0], pkg, user };
}

export async function approveTopupById(requestId) {
  const reqRow = await db
    .select()
    .from(topupRequests)
    .where(and(eq(topupRequests.id, Number(requestId)), eq(topupRequests.status, 'pending')))
    .get();
  if (!reqRow) return { ok: false, error: 'TOPUP_NOT_FOUND' };

  const txKey = `topup:${reqRow.id}`;
  const ledgerClaim = await db
    .insert(coinLedger)
    .values({
      txKey,
      tgId: reqRow.buyerTgId,
      delta: reqRow.coins,
      balanceBefore: 0,
      balanceAfter: reqRow.coins,
      kind: 'topup_approve',
      refId: reqRow.requestNumber,
      note: `${reqRow.provider} Ref: ${reqRow.transactionRef}`,
    })
    .onConflictDoNothing({ target: coinLedger.txKey })
    .returning();

  if (!ledgerClaim.length) {
    return { ok: false, error: 'ALREADY_CREDITED' };
  }

  const buyerBefore = await getUserByTgId(reqRow.buyerTgId);
  const beforeCoins = buyerBefore?.balanceCoins || 0;

  await db
    .update(topupRequests)
    .set({ status: 'approved', reviewedAt: new Date() })
    .where(eq(topupRequests.id, reqRow.id));

  const updatedUsers = await db
    .update(botUsers)
    .set({
      balanceCoins: sql`${botUsers.balanceCoins} + ${reqRow.coins}`,
      updatedAt: new Date(),
    })
    .where(eq(botUsers.tgId, reqRow.buyerTgId))
    .returning();

  const updatedUser = updatedUsers[0];
  await db
    .update(coinLedger)
    .set({
      balanceBefore: beforeCoins,
      balanceAfter: updatedUser?.balanceCoins ?? beforeCoins + reqRow.coins,
    })
    .where(eq(coinLedger.txKey, txKey));

  const usdValue = coinsToEstimatedUsd(reqRow.coins);
  const insertedOrder = await db
    .insert(orders)
    .values({
      orderNumber: reqRow.requestNumber,
      buyerTgId: reqRow.buyerTgId,
      buyerUsername: reqRow.buyerUsername || String(reqRow.buyerTgId),
      productSlug: 'coin-topup',
      productName: `+${reqRow.coins} Coins (${reqRow.provider})`,
      category: 'coin-topup',
      amountCoins: reqRow.coins,
      amountUsd: usdValue,
      paymentMethod: 'coin',
      targetInfo: `@${reqRow.buyerUsername || reqRow.buyerTgId} (${reqRow.priceKyat.toLocaleString('en-US')} Ks)`,
      status: 'completed',
      notes: `Ref: ${reqRow.transactionRef}`,
    })
    .returning();

  return {
    ok: true,
    request: { ...reqRow, status: 'approved' },
    order: insertedOrder[0],
    user: updatedUser,
  };
}

export async function rejectTopupById(requestId, note = 'Owner မှ ငြင်းပယ်ထားပါသည်။') {
  const reqRow = await db
    .select()
    .from(topupRequests)
    .where(and(eq(topupRequests.id, Number(requestId)), eq(topupRequests.status, 'pending')))
    .get();
  if (!reqRow) return { ok: false, error: 'TOPUP_NOT_FOUND' };

  await db
    .update(topupRequests)
    .set({ status: 'rejected', note, reviewedAt: new Date() })
    .where(eq(topupRequests.id, reqRow.id));

  return { ok: true, request: { ...reqRow, status: 'rejected', note } };
}

/**
 * Owner adjusts user's coin balance AND records idempotent coinLedger + Orders history + Stats.
 */
export async function adjustUserCoinsByOwner(targetTgId, delta, txKey) {
  const safeDelta = Math.round(Number(delta) || 0);
  if (safeDelta === 0) return { ok: false, error: 'ZERO_DELTA' };

  const target = await getUserByTgId(targetTgId);
  if (!target) return { ok: false, error: 'USER_NOT_FOUND' };

  const effectiveTxKey = String(txKey || '').trim() || `owner:${target.tgId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  const existingTx = await db
    .select()
    .from(coinLedger)
    .where(eq(coinLedger.txKey, effectiveTxKey))
    .get();
  if (existingTx) {
    const existingOrder = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, existingTx.refId))
      .get();
    return { ok: true, duplicate: true, user: target, order: existingOrder, delta: safeDelta };
  }

  const beforeCoins = target.balanceCoins || 0;
  const nextBalance = Math.max(0, beforeCoins + safeDelta);
  const updated = await db
    .update(botUsers)
    .set({ balanceCoins: nextBalance, updatedAt: new Date() })
    .where(eq(botUsers.tgId, target.tgId))
    .returning();

  const isCredit = safeDelta > 0;
  const absCoins = Math.abs(safeDelta);
  const usdValue = isCredit ? coinsToEstimatedUsd(absCoins) : 0;
  const orderNumber = generateOrderCode(isCredit ? 'COIN' : 'ADJ');

  const orderRow = await db
    .insert(orders)
    .values({
      orderNumber,
      buyerTgId: target.tgId,
      buyerUsername: target.username || String(target.tgId),
      productSlug: 'coin-owner',
      productName: isCredit
        ? `+${absCoins} Coins (Owner Added)`
        : `-${absCoins} Coins (Owner Deducted)`,
      category: 'coin-owner',
      amountCoins: absCoins,
      amountUsd: usdValue,
      paymentMethod: 'coin',
      targetInfo: `@${target.username || target.tgId}`,
      status: 'completed',
      notes: isCredit
        ? 'Owner မှ Coin တိုက်ရိုက် ထည့်သွင်းပေးပြီးပါပြီ။'
        : 'Owner မှ Coin နှုတ်ယူပြင်ဆင်ထားပါသည်။',
    })
    .returning();

  await db
    .insert(coinLedger)
    .values({
      txKey: effectiveTxKey,
      tgId: target.tgId,
      delta: nextBalance - beforeCoins,
      balanceBefore: beforeCoins,
      balanceAfter: nextBalance,
      kind: 'owner_adjust',
      refId: orderNumber,
      note: isCredit ? 'Owner Added' : 'Owner Deducted',
    })
    .onConflictDoNothing({ target: coinLedger.txKey });

  return { ok: true, duplicate: false, user: updated[0], order: orderRow[0], delta: safeDelta };
}

export async function setOrderStatusById(orderId, status) {
  const updated = await db
    .update(orders)
    .set({ status })
    .where(eq(orders.id, Number(orderId)))
    .returning();
  return updated[0] || null;
}

export async function setUserBanStatus(targetTgId, isBanned, reason = '') {
  const tgIdNum = Number(targetTgId);
  let target = await getUserByTgId(tgIdNum);
  if (!target) {
    const inserted = await db
      .insert(botUsers)
      .values({
        tgId: tgIdNum,
        username: '',
        fullName: `User ${tgIdNum}`,
        balanceCoins: 0,
        isOwner: false,
        isBanned: Boolean(isBanned),
        banReason: isBanned ? reason : '',
      })
      .returning();
    return inserted[0];
  }

  const updated = await db
    .update(botUsers)
    .set({
      isBanned: Boolean(isBanned),
      banReason: isBanned ? reason : '',
      updatedAt: new Date(),
    })
    .where(eq(botUsers.tgId, tgIdNum))
    .returning();
  return updated[0];
}
