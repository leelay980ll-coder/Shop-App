import { api, db, EndpointError } from 'sdk';
import { eq } from 'sdk/db';
import { botUsers } from '../schema.js';
import {
  applyAtomicWalletTx, coinsToEstimatedUsd, coinsToMmk, computeCompletedRate,
  getCallerInfo, getMiniAppStore, getOrdersList, getWalletDb, isCallerBanned,
  sanitizeOrderRecord, sanitizeText, saveMiniAppStore, saveOrdersList, saveWalletDb,
} from '../lib/miniappStore.js';

export default async function (input, ctx) {
  const caller = await getCallerInfo(ctx);
  if (!caller) throw new EndpointError('Telegram user verification required', { code: 'UNAUTHORIZED' });
  const store = await getMiniAppStore();
  if (isCallerBanned(caller, store.storeConfig.bannedUsers)) {
    throw new EndpointError('This account is banned from the store', { code: 'USER_BANNED' });
  }
  const productId = sanitizeText(String(input?.productId || ''), 80);
  const productNameInput = sanitizeText(String(input?.productName || ''), 160);
  const prod =
    (productId && store.products.find((p) => p.id === productId)) ||
    (productNameInput && store.products.find((p) => p.name === productNameInput)) || null;
  if (!prod) throw new EndpointError('Product not found in store', { code: 'PRODUCT_NOT_FOUND' });
  const amountCoins = Math.max(0, Math.round(Number(prod.priceCoins) || 0));
  const amountMmk = Number(prod.priceMmk) > 0 ? Math.round(Number(prod.priceMmk)) : coinsToMmk(amountCoins);
  const amountUsd = Number(prod.priceUsd) >= 0 ? Number(Number(prod.priceUsd).toFixed(2)) : coinsToEstimatedUsd(amountCoins);
  const orderNumber = sanitizeText(String(input?.orderNumber || ''), 60) || `TG-${Math.floor(10000 + Math.random() * 90000)}`;
  const txKey = sanitizeText(String(input?.txKey || ''), 140) || `purchase:${caller.tgId}:${orderNumber}`;
  const walletDb = await getWalletDb();
  const tx = applyAtomicWalletTx(walletDb, {
    target: { telegramId: caller.tgId, username: caller.username || String(caller.tgId), fullName: caller.fullName },
    delta: -amountCoins, txKey, kind: 'purchase', refId: orderNumber, note: `Store purchase: ${prod.name}`,
  });
  if (!tx.ok) throw new EndpointError('Insufficient coin balance', { code: tx.error || 'INSUFFICIENT_COINS' });
  await saveWalletDb(tx.state);
  const targetAccount = sanitizeText(String(input?.targetUsernameOrNumber || ''), 160) || (caller.username ? `@${caller.username}` : caller.fullName);
  const ord = sanitizeOrderRecord({
    id: sanitizeText(String(input?.orderId || `ord-${Date.now()}`), 80),
    orderNumber, productName: prod.name, category: prod.category, buyerUserKey: `id:${caller.tgId}`,
    buyerTelegramUsername: caller.username || String(caller.tgId), buyerTelegramId: String(caller.tgId),
    targetUsernameOrNumber: targetAccount, amountUsd, amountMmk, amountTon: Number(prod.priceTon) || 0,
    amountCoins, paymentMethod: 'coin', status: 'pending', createdAt: new Date().toISOString(),
    notes: sanitizeText(String(input?.notes || `Coin · ${targetAccount}`), 400),
  });
  let nextStats = store.stats;
  if (!tx.duplicate) {
    const orders = await getOrdersList();
    const nextOrders = [ord, ...orders];
    await saveOrdersList(nextOrders);
    nextStats = {
      ...store.stats,
      totalRevenueUsd: Number((store.stats.totalRevenueUsd + amountUsd).toFixed(2)),
      totalRevenueMmk: Math.round((store.stats.totalRevenueMmk || 0) + amountMmk),
      totalOrders: store.stats.totalOrders + 1, activeProducts: store.products.length,
      completedRate: computeCompletedRate(nextOrders, store.stats.completedRate),
    };
    await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: store.storeConfig, products: store.products, stats: nextStats });
    try {
      const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const owners = await db.select().from(botUsers).where(eq(botUsers.isOwner, true)).all();
      const who = caller.username ? `@${caller.username}` : caller.fullName;
      for (const owner of owners) {
        await api.sendMessage({
          chat_id: owner.tgId,
          text: `🛒 <b>New Mini App Order #${esc(ord.orderNumber)}</b>\n👤 ${esc(who)}\n📦 ${esc(prod.name)}\n🪙 ${amountCoins} Coins (${amountMmk.toLocaleString()} MMK)\n🎯 ${esc(targetAccount)}`,
          parse_mode: 'HTML',
        });
      }
    } catch {}
  }
  return { ok: true, duplicate: tx.duplicate, order: ord, wallet: tx.wallet, ledgerEntry: tx.entry, stats: nextStats };
}
