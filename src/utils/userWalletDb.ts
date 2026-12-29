import type { AppLanguage, CoinLedgerEntry, UserPersonalSettings, UserWalletRecord } from '../types';
import { normalizeTgHandle } from './storeConfig';

export interface WalletDbState {
  wallets: Record<string, UserWalletRecord>;
  ledger: CoinLedgerEntry[];
}

export interface WalletUserIdentity {
  telegramId?: string | number | null;
  username?: string | null;
  fullName?: string | null;
}

/**
 * Canonical unique key per user:
 * 1) `id:<telegramId>` when numeric/string Telegram ID is present
 * 2) `u:<lowercase_username>` when only username is available
 * 3) `guest` when unauthenticated (never shares balances with real Telegram users)
 */
export function resolveWalletUserKey(identity: WalletUserIdentity): string {
  const tgId = String(identity.telegramId ?? '').trim();
  if (tgId) return `id:${tgId}`;
  const handle = normalizeTgHandle(identity.username);
  if (handle) return `u:${handle}`;
  return 'guest';
}

export function doesRecordBelongToUser(
  record: {
    buyerUserKey?: string | null;
    buyerTelegramId?: string | number | null;
    buyerTelegramUsername?: string | null;
  },
  identity: WalletUserIdentity
): boolean {
  const activeKey = resolveWalletUserKey(identity);
  if (activeKey === 'guest') return false;

  const recKey = String(record.buyerUserKey ?? '').trim();
  if (recKey) {
    return recKey === activeKey;
  }

  const activeTgId = String(identity.telegramId ?? '').trim();
  const recTgId = String(record.buyerTelegramId ?? '').trim();
  if (activeTgId && recTgId) {
    return activeTgId === recTgId;
  }

  // If both IDs exist and conflict, never match by username alone
  if (activeTgId && recTgId && activeTgId !== recTgId) {
    return false;
  }

  const activeHandle = normalizeTgHandle(identity.username);
  const recHandle = normalizeTgHandle(record.buyerTelegramUsername);
  if (activeHandle && recHandle && (!activeTgId || !recTgId)) {
    return activeHandle === recHandle;
  }

  return false;
}

export function resolveUserPersonalSettings(
  prefsMap: Record<string, UserPersonalSettings>,
  identity: WalletUserIdentity,
  defaultLanguage: AppLanguage = 'my'
): UserPersonalSettings {
  const key = resolveWalletUserKey(identity);
  const tgId = String(identity.telegramId ?? '').trim();
  const cleanUser = String(identity.username ?? '').replace(/^@+/, '').trim() || tgId;
  const cleanName = String(identity.fullName ?? '').trim() || cleanUser;

  const existing = prefsMap[key];
  if (existing) {
    return {
      ...existing,
      userKey: key,
      telegramId: tgId || existing.telegramId,
      username: cleanUser || existing.username,
      fullName: cleanName || existing.fullName,
    };
  }

  return {
    userKey: key,
    telegramId: tgId,
    username: cleanUser,
    fullName: cleanName,
    phone: '',
    language: defaultLanguage,
    updatedAt: new Date().toISOString(),
  };
}

export function updateUserPersonalSettingsInMap(
  prefsMap: Record<string, UserPersonalSettings>,
  identity: WalletUserIdentity,
  patch: Partial<Pick<UserPersonalSettings, 'phone' | 'language' | 'fullName' | 'username' | 'photoUrl'>>
): Record<string, UserPersonalSettings> {
  const key = resolveWalletUserKey(identity);
  if (key === 'guest') return prefsMap;
  const current = resolveUserPersonalSettings(prefsMap, identity);
  const nextEntry: UserPersonalSettings = {
    ...current,
    ...patch,
    userKey: key,
    telegramId: String(identity.telegramId ?? current.telegramId).trim(),
    updatedAt: new Date().toISOString(),
  };
  return {
    ...prefsMap,
    [key]: nextEntry,
  };
}

export function findWalletEntry(
  wallets: Record<string, UserWalletRecord>,
  identity: WalletUserIdentity
): UserWalletRecord | null {
  const primaryKey = resolveWalletUserKey(identity);
  if (wallets[primaryKey]) return wallets[primaryKey];

  const tgId = String(identity.telegramId ?? '').trim();
  const handle = normalizeTgHandle(identity.username);

  for (const entry of Object.values(wallets)) {
    if (tgId && entry.telegramId && entry.telegramId === tgId) return entry;
    if (handle && entry.username && normalizeTgHandle(entry.username) === handle) {
      // Only match handle when neither side conflicts on differing Telegram IDs
      if (!tgId || !entry.telegramId || entry.telegramId === tgId) {
        return entry;
      }
    }
  }
  return null;
}

export function ensureUserWalletInMap(
  wallets: Record<string, UserWalletRecord>,
  identity: WalletUserIdentity
): { wallets: Record<string, UserWalletRecord>; wallet: UserWalletRecord } {
  const key = resolveWalletUserKey(identity);
  const tgId = String(identity.telegramId ?? '').trim();
  const cleanUsername = (identity.username ?? '').replace(/^@+/, '').trim();
  const cleanName = (identity.fullName ?? '').trim();

  const existing = wallets[key] ?? findWalletEntry(wallets, identity);
  const now = new Date().toISOString();

  if (existing) {
    const merged: UserWalletRecord = {
      ...existing,
      userKey: key !== 'guest' ? key : existing.userKey,
      telegramId: tgId || existing.telegramId,
      username: cleanUsername || existing.username,
      fullName: cleanName || existing.fullName || cleanUsername || 'Telegram User',
      updatedAt: now,
    };
    const nextWallets = { ...wallets };
    if (existing.userKey !== merged.userKey) {
      delete nextWallets[existing.userKey];
    }
    nextWallets[merged.userKey] = merged;
    return { wallets: nextWallets, wallet: merged };
  }

  const created: UserWalletRecord = {
    userKey: key,
    telegramId: tgId,
    username: cleanUsername || tgId,
    fullName: cleanName || cleanUsername || (tgId ? `User ${tgId}` : 'Guest'),
    balanceCoins: 0,
    balanceTon: 0,
    balanceStars: 0,
    updatedAt: now,
  };

  return {
    wallets: { ...wallets, [key]: created },
    wallet: created,
  };
}

export interface CoinTxInput {
  target: WalletUserIdentity;
  delta: number;
  txKey: string;
  kind: CoinLedgerEntry['kind'];
  refId?: string;
  note?: string;
  allowNegative?: boolean;
}

export interface CoinTxResult {
  ok: boolean;
  duplicate?: boolean;
  error?: 'INVALID_TX_KEY' | 'ZERO_DELTA' | 'INSUFFICIENT_COINS' | 'INVALID_TARGET';
  state: WalletDbState;
  wallet?: UserWalletRecord;
  entry?: CoinLedgerEntry;
}

/**
 * Applies an idempotent coin credit/deduction strictly scoped to ONE user's wallet.
 * Retrying with the same `txKey` returns `ok: true, duplicate: true` with zero side effects.
 */
export function applyAtomicCoinTransaction(
  prevState: WalletDbState,
  input: CoinTxInput
): CoinTxResult {
  const txKey = String(input.txKey ?? '').trim();
  if (!txKey) {
    return { ok: false, error: 'INVALID_TX_KEY', state: prevState };
  }

  const existingEntry = prevState.ledger.find((e) => e.txKey === txKey);
  if (existingEntry) {
    const existingWallet = prevState.wallets[existingEntry.userKey];
    return {
      ok: true,
      duplicate: true,
      state: prevState,
      wallet: existingWallet,
      entry: existingEntry,
    };
  }

  const targetKey = resolveWalletUserKey(input.target);
  if (targetKey === 'guest' && !input.target.telegramId && !input.target.username) {
    return { ok: false, error: 'INVALID_TARGET', state: prevState };
  }

  const safeDelta = Number.isFinite(input.delta) ? Math.round(input.delta) : 0;
  if (safeDelta === 0) {
    return { ok: false, error: 'ZERO_DELTA', state: prevState };
  }

  const ensured = ensureUserWalletInMap(prevState.wallets, input.target);
  const currentWallet = ensured.wallet;
  const balanceBefore = Math.max(0, Math.round(currentWallet.balanceCoins || 0));

  if (safeDelta < 0 && !input.allowNegative && balanceBefore + safeDelta < 0) {
    return { ok: false, error: 'INSUFFICIENT_COINS', state: prevState, wallet: currentWallet };
  }

  const balanceAfter = Math.max(0, balanceBefore + safeDelta);
  const now = new Date().toISOString();

  const updatedWallet: UserWalletRecord = {
    ...currentWallet,
    balanceCoins: balanceAfter,
    updatedAt: now,
  };

  const entry: CoinLedgerEntry = {
    id: `tx-${Date.now().toString(36)}-${Math.floor(1000 + Math.random() * 9000)}`,
    txKey,
    userKey: updatedWallet.userKey,
    telegramId: updatedWallet.telegramId,
    username: updatedWallet.username,
    delta: safeDelta,
    balanceBefore,
    balanceAfter,
    kind: input.kind,
    refId: input.refId ?? '',
    note: input.note ?? '',
    createdAt: now,
  };

  return {
    ok: true,
    duplicate: false,
    wallet: updatedWallet,
    entry,
    state: {
      wallets: {
        ...ensured.wallets,
        [updatedWallet.userKey]: updatedWallet,
      },
      ledger: [entry, ...prevState.ledger].slice(0, 500),
    },
  };
}
