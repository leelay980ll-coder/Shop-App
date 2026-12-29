import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAtomicCoinTransaction,
  ensureUserWalletInMap,
  findWalletEntry,
  resolveWalletUserKey,
  type WalletDbState,
} from './userWalletDb.ts';

test('resolveWalletUserKey isolates different users strictly by telegramId or username', () => {
  assert.equal(resolveWalletUserKey({ telegramId: '1001', username: 'alice' }), 'id:1001');
  assert.equal(resolveWalletUserKey({ telegramId: '2002', username: 'bob' }), 'id:2002');
  assert.equal(resolveWalletUserKey({ username: '@Alice' }), 'u:alice');
  assert.equal(resolveWalletUserKey({}), 'guest');
});

test('per-user coin balances never mix or leak across users', () => {
  let state: WalletDbState = { wallets: {}, ledger: [] };

  // Credit 500 coins strictly to Alice (id:1001)
  const r1 = applyAtomicCoinTransaction(state, {
    target: { telegramId: '1001', username: 'alice', fullName: 'Alice' },
    delta: 500,
    txKey: 'owner:alice:1',
    kind: 'owner_adjust',
    refId: 'COIN-10001',
  });
  assert.equal(r1.ok, true);
  state = r1.state;

  // Bob (id:2002) logs in — his balance MUST be 0, never 500!
  const bobEnsured = ensureUserWalletInMap(state.wallets, {
    telegramId: '2002',
    username: 'bob',
    fullName: 'Bob',
  });
  state.wallets = bobEnsured.wallets;
  assert.equal(bobEnsured.wallet.balanceCoins, 0);

  // Credit 120 coins to Bob
  const r2 = applyAtomicCoinTransaction(state, {
    target: { telegramId: '2002', username: 'bob', fullName: 'Bob' },
    delta: 120,
    txKey: 'topup:bob:1',
    kind: 'topup_approve',
    refId: 'TP-20002',
  });
  assert.equal(r2.ok, true);
  state = r2.state;

  assert.equal(findWalletEntry(state.wallets, { telegramId: '1001' })?.balanceCoins, 500);
  assert.equal(findWalletEntry(state.wallets, { telegramId: '2002' })?.balanceCoins, 120);
});

test('idempotent txKey prevents double-credit or double-deduct on error retries', () => {
  const initial: WalletDbState = { wallets: {}, ledger: [] };

  const first = applyAtomicCoinTransaction(initial, {
    target: { telegramId: '555', username: 'mgmg', fullName: 'Mg Mg' },
    delta: 300,
    txKey: 'topup:req-99',
    kind: 'topup_approve',
    refId: 'TP-99',
  });
  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.wallet?.balanceCoins, 300);

  // Simulate duplicate submission / error retry with identical txKey
  const retry = applyAtomicCoinTransaction(first.state, {
    target: { telegramId: '555', username: 'mgmg', fullName: 'Mg Mg' },
    delta: 300,
    txKey: 'topup:req-99',
    kind: 'topup_approve',
    refId: 'TP-99',
  });
  assert.equal(retry.ok, true);
  assert.equal(retry.duplicate, true);
  assert.equal(findWalletEntry(retry.state.wallets, { telegramId: '555' })?.balanceCoins, 300);
  assert.equal(retry.state.ledger.length, 1);
});

test('purchase rejects cleanly when coins are insufficient without mutating balance', () => {
  const first = applyAtomicCoinTransaction(
    { wallets: {}, ledger: [] },
    {
      target: { telegramId: '777', username: 'su' },
      delta: 100,
      txKey: 'seed:777',
      kind: 'owner_adjust',
    }
  );
  const failPurchase = applyAtomicCoinTransaction(first.state, {
    target: { telegramId: '777', username: 'su' },
    delta: -250,
    txKey: 'order:ord-1',
    kind: 'purchase',
  });
  assert.equal(failPurchase.ok, false);
  assert.equal(failPurchase.error, 'INSUFFICIENT_COINS');
  assert.equal(findWalletEntry(failPurchase.state.wallets, { telegramId: '777' })?.balanceCoins, 100);
});
