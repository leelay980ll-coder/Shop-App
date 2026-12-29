import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCoinDelta,
  approveTopupInList,
  countPendingTopups,
  createPendingTopupRequest,
  rejectTopupInList,
} from './topupLogic';
import { buildStoreBackup, parseStoreBackup, stripDataUrlForStorage } from './localDb';

test('createPendingTopupRequest builds a pending request with clean username and ref', () => {
  const req = createPendingTopupRequest({
    buyerTelegramId: '12345',
    buyerTelegramUsername: '@kyaw_zin',
    buyerFullName: 'Kyaw Zin',
    coins: 300,
    priceKyat: 10000,
    provider: 'kpay',
    transactionRef: ' 849201 ',
  });

  assert.equal(req.status, 'pending');
  assert.equal(req.buyerTelegramUsername, 'kyaw_zin');
  assert.equal(req.transactionRef, '849201');
  assert.equal(req.coins, 300);
  assert.ok(req.requestNumber.startsWith('TP-'));
});

test('approveTopupInList only approves pending items once and prevents double crediting', () => {
  const req = createPendingTopupRequest({
    buyerTelegramId: '1',
    buyerTelegramUsername: 'user1',
    buyerFullName: 'User One',
    coins: 600,
    priceKyat: 19000,
    provider: 'wave',
    transactionRef: '555111',
  });

  const first = approveTopupInList([req], req.id);
  assert.ok(first.approvedRequest);
  assert.equal(first.updatedRequests[0].status, 'approved');
  assert.equal(countPendingTopups(first.updatedRequests), 0);

  // Attempting to approve again must return null (prevents double credit!)
  const second = approveTopupInList(first.updatedRequests, req.id);
  assert.equal(second.approvedRequest, null);
});

test('rejectTopupInList marks pending item rejected and applyCoinDelta clamps at 0', () => {
  const req = createPendingTopupRequest({
    buyerTelegramId: '2',
    buyerTelegramUsername: 'user2',
    buyerFullName: 'User Two',
    coins: 100,
    priceKyat: 3500,
    provider: 'kpay',
    transactionRef: '000000',
  });

  const rejected = rejectTopupInList([req], req.id, 'Invalid slip');
  assert.equal(rejected[0].status, 'rejected');
  assert.equal(rejected[0].note, 'Invalid slip');

  assert.equal(applyCoinDelta(450, 300), 750);
  assert.equal(applyCoinDelta(100, -500), 0);
});

test('buildStoreBackup strips base64 images and parseStoreBackup validates structure', () => {
  const backup = buildStoreBackup({
    products: [],
    orders: [],
    topupRequests: [],
    stats: { totalRevenueUsd: 10, totalOrders: 1, activeProducts: 0, completedRate: 100 },
    userProfile: {
      telegramId: '1',
      username: 'u',
      fullName: 'U',
      balanceCoins: 100,
      balanceTon: 0,
      balanceStars: 0,
      phone: '',
      isOwner: false,
      supportLink: '',
      storeName: 'Store',
      storeLogoEmoji: '💎',
      wallpaperImageUrl: 'data:image/jpeg;base64,HUGE',
      loginBgImageUrl: 'https://example.com/bg.jpg',
    },
  });

  assert.equal(backup.userProfile.wallpaperImageUrl, '');
  assert.equal(backup.userProfile.loginBgImageUrl, 'https://example.com/bg.jpg');
  assert.equal(stripDataUrlForStorage('data:image/png;base64,abc'), '');
  assert.equal(stripDataUrlForStorage('https://example.com/a.jpg'), 'https://example.com/a.jpg');

  const roundTrip = parseStoreBackup(JSON.stringify(backup));
  assert.ok(roundTrip);
  assert.equal(roundTrip.version, 2);
  assert.equal(parseStoreBackup('{bad json'), null);
});
