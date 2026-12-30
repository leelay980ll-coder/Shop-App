import { EndpointError } from 'sdk';
import {
  applyAtomicWalletTx, applyMediaPatch, coinsToEstimatedUsd, coinsToMmk, computeCompletedRate,
  getCallerInfo, getMiniAppStore, getOrdersList, getTopupsList, getWalletDb, normalizeHandle,
  sanitizeOrderRecord, sanitizeProduct, sanitizeProducts, sanitizePublicConfigPatch,
  sanitizeStats, sanitizeText, sanitizeTopupRecord, saveMiniAppStore, saveOrdersList,
  saveTopupsList, saveWalletDb, setOwnerSecretHash,
} from '../lib/miniappStore.js';

export default async function (input, ctx) {
  const caller = await getCallerInfo(ctx);
  if (!caller) throw new EndpointError('Telegram user verification required', { code: 'UNAUTHORIZED' });
  if (!caller.isOwner) throw new EndpointError('Owner permission required', { code: 'FORBIDDEN' });
  const action = sanitizeText(String(input?.action || ''), 60);
  if (!action) throw new EndpointError('Missing action', { code: 'BAD_REQUEST' });
  const store = await getMiniAppStore();

  if (action === 'bootstrap_store') {
    if (store.initialized && !input?.force) return { ok: true, skipped: true, reason: 'ALREADY_INITIALIZED' };
    const nextConfig = { ...store.storeConfig, ...sanitizePublicConfigPatch(input?.storeConfig) };
    const nextProducts = Array.isArray(input?.products) ? sanitizeProducts(input.products) : store.products;
    await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: nextConfig, products: nextProducts, stats: sanitizeStats(input?.stats || store.stats, nextProducts.length) });
    if (input?.mediaPatch && typeof input.mediaPatch === 'object') await applyMediaPatch(input.mediaPatch);
    if (typeof input?.ownerPasswordHash === 'string' && input.ownerPasswordHash.trim()) await setOwnerSecretHash(input.ownerPasswordHash);
    if (Array.isArray(input?.orders)) await saveOrdersList(input.orders.map(sanitizeOrderRecord).filter(Boolean));
    if (Array.isArray(input?.topupRequests)) await saveTopupsList(input.topupRequests.map(sanitizeTopupRecord).filter(Boolean));
    if (input?.walletDb && typeof input.walletDb === 'object') {
      const ex = await getWalletDb(), merged = { ...ex.wallets };
      if (input.walletDb.wallets && typeof input.walletDb.wallets === 'object') {
        for (const [k, w] of Object.entries(input.walletDb.wallets)) {
          if (!w || typeof w !== 'object') continue;
          merged[k] = { userKey:sanitizeText(String(w.userKey||k),80), telegramId:sanitizeText(String(w.telegramId||''),40), username:sanitizeText(String(w.username||''),80), fullName:sanitizeText(String(w.fullName||''),120), balanceCoins:Math.max(0,Math.round(+w.balanceCoins||0)), balanceTon:+w.balanceTon||0, balanceStars:+w.balanceStars||0, updatedAt:sanitizeText(String(w.updatedAt||new Date().toISOString()),60) };
        }
      }
      const keys = new Set(ex.ledger.map((e) => e.txKey));
      const inc = Array.isArray(input.walletDb.ledger) ? input.walletDb.ledger.filter((e) => e?.txKey && !keys.has(e.txKey)) : [];
      await saveWalletDb({ wallets: merged, ledger: [...inc, ...ex.ledger] });
    }
    return { ok: true, bootstrapped: true };
  }
  if (action === 'update_store_config') {
    const saved = await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: { ...store.storeConfig, ...sanitizePublicConfigPatch(input?.storeConfig) }, products: store.products, stats: store.stats });
    if (input?.mediaPatch && typeof input.mediaPatch === 'object') await applyMediaPatch(input.mediaPatch);
    if (typeof input?.ownerPasswordHash === 'string' && input.ownerPasswordHash.trim()) await setOwnerSecretHash(input.ownerPasswordHash);
    return { ok: true, storeConfig: saved.storeConfig, updatedAt: saved.updatedAt };
  }
  if (action === 'set_owner_password_hash') {
    const hash = sanitizeText(String(input?.ownerPasswordHash || ''), 128);
    if (!hash) throw new EndpointError('Invalid password hash', { code: 'BAD_REQUEST' });
    await setOwnerSecretHash(hash); return { ok: true };
  }
  if (action === 'add_product' || action === 'update_product') {
    const clean = sanitizeProduct(input?.product);
    if (!clean) throw new EndpointError('Invalid product', { code: 'BAD_REQUEST' });
    const exists = store.products.some((p) => p.id === clean.id);
    const nextProducts = action === 'update_product' && exists ? store.products.map((p) => (p.id === clean.id ? clean : p)) : [clean, ...store.products.filter((p) => p.id !== clean.id)];
    const saved = await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: store.storeConfig, products: nextProducts, stats: { ...store.stats, activeProducts: nextProducts.length } });
    return { ok: true, product: clean, products: saved.products, stats: saved.stats };
  }
  if (action === 'delete_product') {
    const pid = sanitizeText(String(input?.productId || ''), 80);
    if (!pid) throw new EndpointError('Missing productId', { code: 'BAD_REQUEST' });
    const nextProducts = store.products.filter((p) => p.id !== pid);
    const saved = await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: store.storeConfig, products: nextProducts, stats: { ...store.stats, activeProducts: nextProducts.length } });
    return { ok: true, products: saved.products, stats: saved.stats };
  }
  if (action === 'adjust_coins') {
    const delta = Math.round(Number(input?.delta) || 0);
    if (!delta) throw new EndpointError('Invalid delta', { code: 'BAD_REQUEST' });
    const tid = sanitizeText(String(input?.targetTgId || ''), 40), tun = sanitizeText(String(input?.targetUsername || '').replace(/^@+/, ''), 80), tfn = sanitizeText(String(input?.targetFullName || ''), 120);
    if (!tid && !tun) throw new EndpointError('Missing target user', { code: 'BAD_REQUEST' });
    const orderNumber = sanitizeText(String(input?.orderNumber || ''), 60) || `${delta > 0 ? 'COIN' : 'ADJ'}-${Math.floor(10000 + Math.random() * 90000)}`;
    const txKey = sanitizeText(String(input?.txKey || ''), 140) || `owner:${tid || tun}:${orderNumber}:${Date.now()}`;
    const tx = applyAtomicWalletTx(await getWalletDb(), { target: { telegramId: tid, username: tun, fullName: tfn }, delta, txKey, kind: 'owner_adjust', refId: orderNumber, allowNegative: true, note: delta > 0 ? 'Owner Added' : 'Owner Deducted' });
    if (!tx.ok) throw new EndpointError(tx.error || 'Wallet update failed', { code: tx.error || 'FAILED' });
    await saveWalletDb(tx.state);
    if (!tx.duplicate) {
      const abs = Math.abs(delta), usd = delta > 0 ? coinsToEstimatedUsd(abs) : 0, mmk = delta > 0 ? coinsToMmk(abs) : 0;
      const ord = sanitizeOrderRecord({ id: sanitizeText(String(input?.orderId || `ord-coin-${Date.now()}`), 80), orderNumber, productName: delta > 0 ? `+${abs} Coins (Owner Added)` : `-${abs} Coins (Owner Deducted)`, category: 'coin-owner', buyerUserKey: tx.wallet.userKey, buyerTelegramUsername: tx.wallet.username, buyerTelegramId: tx.wallet.telegramId, targetUsernameOrNumber: `@${tx.wallet.username}`, amountUsd: usd, amountMmk: mmk, amountTon: 0, amountCoins: abs, paymentMethod: 'coin', status: 'completed', createdAt: new Date().toISOString(), notes: delta > 0 ? 'Owner မှ Coin တိုက်ရိုက် ထည့်သွင်းပေးပြီးပါပြီ။' : 'Owner မှ Coin နှုတ်ယူပြင်ဆင်ထားပါသည်။' });
      const nextOrders = [ord, ...(await getOrdersList())]; await saveOrdersList(nextOrders);
      await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: store.storeConfig, products: store.products, stats: { ...store.stats, totalRevenueUsd: Number((store.stats.totalRevenueUsd + usd).toFixed(2)), totalRevenueMmk: Math.round((store.stats.totalRevenueMmk || 0) + mmk), totalOrders: store.stats.totalOrders + 1, completedRate: computeCompletedRate(nextOrders, store.stats.completedRate) } });
    }
    return { ok: true, wallet: tx.wallet, duplicate: tx.duplicate };
  }
  if (action === 'approve_topup') {
    const rid = sanitizeText(String(input?.requestId || ''), 80), topups = await getTopupsList(), t = topups.find((r) => r.id === rid);
    if (!t || t.status !== 'pending') throw new EndpointError('Topup request not pending', { code: 'NOT_FOUND' });
    const tx = applyAtomicWalletTx(await getWalletDb(), { target: { telegramId: t.buyerTelegramId, username: t.buyerTelegramUsername, fullName: t.buyerFullName }, delta: t.coins, txKey: `topup:${t.id}`, kind: 'topup_approve', refId: t.requestNumber, note: `${t.provider} Ref: ${t.transactionRef}` });
    if (!tx.ok) throw new EndpointError(tx.error || 'Wallet credit failed', { code: tx.error || 'FAILED' });
    await saveWalletDb(tx.state);
    await saveTopupsList(topups.map((r) => (r.id === rid ? { ...r, status: 'approved', reviewedAt: new Date().toISOString() } : r)));
    if (!tx.duplicate) {
      const usd = coinsToEstimatedUsd(t.coins), mmk = Math.round(t.priceKyat || coinsToMmk(t.coins));
      const ord = sanitizeOrderRecord({ id: `ord-topup-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`, orderNumber: t.requestNumber, productName: `+${t.coins} Coins (${String(t.provider || '').toUpperCase()})`, category: 'coin-topup', buyerUserKey: t.buyerUserKey || tx.wallet.userKey, buyerTelegramUsername: t.buyerTelegramUsername, buyerTelegramId: t.buyerTelegramId, targetUsernameOrNumber: `@${t.buyerTelegramUsername} (${Number(t.priceKyat || 0).toLocaleString()} Ks)`, amountUsd: usd, amountMmk: mmk, amountTon: 0, amountCoins: t.coins, paymentMethod: 'coin', status: 'completed', createdAt: new Date().toISOString(), notes: `Ref: ${t.transactionRef}` });
      const nextOrders = [ord, ...(await getOrdersList())]; await saveOrdersList(nextOrders);
      await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: store.storeConfig, products: store.products, stats: { ...store.stats, totalRevenueUsd: Number((store.stats.totalRevenueUsd + usd).toFixed(2)), totalRevenueMmk: Math.round((store.stats.totalRevenueMmk || 0) + mmk), totalOrders: store.stats.totalOrders + 1, completedRate: computeCompletedRate(nextOrders, store.stats.completedRate) } });
    }
    return { ok: true, wallet: tx.wallet };
  }
  if (action === 'reject_topup') {
    const rid = sanitizeText(String(input?.requestId || ''), 80), note = sanitizeText(String(input?.note || ''), 300);
    await saveTopupsList((await getTopupsList()).map((r) => (r.id === rid && r.status === 'pending' ? { ...r, status: 'rejected', reviewedAt: new Date().toISOString(), note: note || r.note } : r)));
    return { ok: true };
  }
  if (action === 'update_order_status') {
    const oid = sanitizeText(String(input?.orderId || ''), 80), onum = sanitizeText(String(input?.orderNumber || ''), 60), st = sanitizeText(String(input?.status || ''), 20);
    if (!['pending', 'completed', 'cancelled'].includes(st)) throw new EndpointError('Invalid status', { code: 'BAD_REQUEST' });
    const nextOrders = (await getOrdersList()).map((o) => ((oid && o.id === oid) || (onum && o.orderNumber === onum) ? { ...o, status: st, notes: input?.notes !== undefined ? sanitizeText(String(input.notes), 400) : o.notes } : o));
    await saveOrdersList(nextOrders);
    await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: store.storeConfig, products: store.products, stats: { ...store.stats, completedRate: computeCompletedRate(nextOrders, store.stats.completedRate) } });
    return { ok: true };
  }
  if (action === 'ban_user' || action === 'unban_user') {
    const tid = sanitizeText(String(input?.targetTgId || ''), 40), un = sanitizeText(String(input?.username || '').replace(/^@+/, ''), 80), list = Array.isArray(store.storeConfig.bannedUsers) ? store.storeConfig.bannedUsers : [];
    const nextList = action === 'unban_user'
      ? list.filter((b) => !(input?.id && b.id === input.id) && !(tid && String(b.telegramId || '') === tid) && !(un && normalizeHandle(b.username) === normalizeHandle(un)))
      : (list.some((b) => (tid && String(b.telegramId || '') === tid) || (un && normalizeHandle(b.username) === normalizeHandle(un))) ? list : [{ id: `ban-${Date.now().toString(36)}-${Math.floor(100 + Math.random() * 900)}`, telegramId: tid || undefined, username: un || undefined, fullName: sanitizeText(String(input?.fullName || ''), 120) || undefined, reason: sanitizeText(String(input?.reason || ''), 240) || undefined, bannedAt: new Date().toISOString() }, ...list]);
    await saveMiniAppStore({ updatedByTgId: caller.tgId, storeConfig: { ...store.storeConfig, bannedUsers: nextList }, products: store.products, stats: store.stats });
    return { ok: true };
  }
  throw new EndpointError(`Unknown action: ${action}`, { code: 'BAD_REQUEST' });
}
