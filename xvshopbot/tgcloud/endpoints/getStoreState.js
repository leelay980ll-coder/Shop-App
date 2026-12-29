import { EndpointError } from 'sdk';
import {
  ensureStoreSeeded,
  getStatsSummary,
  getStoreConfig,
  listActivePaymentAccounts,
  listActiveProducts,
  listAllUsers,
  listCoinLedger,
  listCoinPackages,
  listOrdersForUser,
  listPendingTopups,
  listRecentOrders,
  upsertTelegramUser,
} from '../lib/storeService.js';

export default async function (_input, ctx) {
  const tgUser = ctx?.initData?.user;
  if (!tgUser || !tgUser.id) {
    throw new EndpointError('Telegram authentication required', { code: 'UNAUTHORIZED' });
  }

  await ensureStoreSeeded();
  const botUser = await upsertTelegramUser(tgUser);
  const [
    settings,
    products,
    coinPackages,
    paymentAccounts,
    stats,
    userOrders,
    userLedger,
    allUsers,
    pendingTopups,
  ] = await Promise.all([
    getStoreConfig(),
    listActiveProducts('all'),
    listCoinPackages(),
    listActivePaymentAccounts(),
    getStatsSummary(),
    botUser.isOwner ? listRecentOrders(50) : listOrdersForUser(botUser.tgId, 30),
    botUser.isOwner ? listCoinLedger(null, 50) : listCoinLedger(botUser.tgId, 30),
    botUser.isOwner ? listAllUsers() : Promise.resolve([]),
    botUser.isOwner ? listPendingTopups(30) : Promise.resolve([]),
  ]);

  return {
    user: botUser,
    users: allUsers,
    coinLedger: userLedger,
    topupRequests: pendingTopups,
    settings,
    products,
    coinPackages,
    paymentAccounts,
    stats,
    orders: userOrders,
  };
}
