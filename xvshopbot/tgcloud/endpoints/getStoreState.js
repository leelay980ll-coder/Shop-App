import { EndpointError } from 'sdk';
import {
  findWalletInMap, getCallerInfo, getMiniAppMedia, getMiniAppStore,
  getOrdersList, getOwnerSecretHash, getTopupsList, getWalletDb, isRecordOwnedByCaller,
} from '../lib/miniappStore.js';

export default async function (input, ctx) {
  const caller = await getCallerInfo(ctx);
  if (!caller) throw new EndpointError('Telegram user verification required', { code: 'UNAUTHORIZED' });
  const [store, media, walletDb, orders, topups] = await Promise.all([
    getMiniAppStore(), getMiniAppMedia(), getWalletDb(), getOrdersList(), getTopupsList(),
  ]);
  const mergedStoreConfig = {
    ...store.storeConfig,
    storeLogoImageUrl: media.storeLogoImageUrl || store.storeConfig.storeLogoImageUrl || '',
    wallpaperImageUrl: media.wallpaperImageUrl || store.storeConfig.wallpaperImageUrl || '',
    loginBgImageUrl: media.loginBgImageUrl || store.storeConfig.loginBgImageUrl || '',
  };
  const callerWallet = findWalletInMap(walletDb.wallets, { telegramId: caller.tgId, username: caller.username });
  const userPayload = {
    tgId: caller.tgId, username: caller.username, fullName: caller.fullName,
    balanceCoins: Math.max(0, Number(callerWallet?.balanceCoins || 0)),
    balanceTon: Number(callerWallet?.balanceTon || 0),
    balanceStars: Number(callerWallet?.balanceStars || 0),
    isOwner: caller.isOwner,
  };
  if (caller.isOwner) {
    const ownerPasswordHash = await getOwnerSecretHash();
    const usersList = Object.values(walletDb.wallets).map((w) => ({
      userKey: w.userKey, tgId: Number(w.telegramId) || 0, telegramId: w.telegramId || '',
      username: w.username || '', fullName: w.fullName || '',
      balanceCoins: Math.max(0, Number(w.balanceCoins || 0)),
      balanceTon: Number(w.balanceTon || 0), balanceStars: Number(w.balanceStars || 0),
      updatedAt: w.updatedAt || new Date().toISOString(),
    }));
    return {
      initialized: store.initialized, updatedAt: store.updatedAt, storeConfig: mergedStoreConfig,
      products: store.products, stats: store.stats, user: userPayload, users: usersList,
      orders, topupRequests: topups, coinLedger: walletDb.ledger,
      ownerPasswordHash: ownerPasswordHash || undefined,
    };
  }
  return {
    initialized: store.initialized, updatedAt: store.updatedAt, storeConfig: mergedStoreConfig,
    products: store.products, stats: store.stats, user: userPayload,
    orders: orders.filter((o) => isRecordOwnedByCaller(o, caller)),
    topupRequests: topups.filter((r) => isRecordOwnedByCaller(r, caller)),
    coinLedger: walletDb.ledger.filter((e) => isRecordOwnedByCaller(e, caller)),
  };
}
