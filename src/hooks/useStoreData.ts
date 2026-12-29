import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { INITIAL_ORDERS, INITIAL_PRODUCTS, INITIAL_STATS } from '../data/seedStore';
import {
  extractTelegramUser,
  hasRealTelegramUser,
  parseTelegramUserFromHash,
  type TelegramWebAppUser,
} from '../utils/telegramUser';
import {
  buildStoreBackup,
  loadMediaImage,
  loadWalletDbSnapshot,
  parseStoreBackup,
  saveMediaImage,
  saveWalletDbSnapshot,
  stripDataUrlForStorage,
} from '../utils/localDb';
import {
  approveTopupInList,
  createPendingTopupRequest,
  rejectTopupInList,
  type CreateTopupInput,
} from '../utils/topupLogic';
import {
  addBannedUser,
  coinsToEstimatedUsd,
  computeCompletedRate,
  computeUpdatedStatsAfterOrder,
  removeBannedUser,
} from '../utils/storeConfig';
import {
  applyAtomicCoinTransaction,
  ensureUserWalletInMap,
  findWalletEntry,
  type WalletDbState,
  type WalletUserIdentity,
} from '../utils/userWalletDb';
import { callTgCloudEndpoint, hasTgCloudServerless } from '../utils/tgcloudClient';
import {
  DEFAULT_GLASS_PARAMS,
  DEFAULT_LENS_MAGNIFICATION,
  DEFAULT_RIM_DIRECTION,
  type LiquidGlassParams,
} from '../utils/liquidGlassMath';
import type {
  CoinLedgerEntry,
  OrderRecord,
  ProductItem,
  StoreStats,
  TopupRequest,
  UserProfile,
  UserWalletRecord,
} from '../types';

export interface SavedGlassSettings {
  params: LiquidGlassParams;
  lensMagnification: number;
  rimDirection: -1 | 1;
}

const DEFAULT_SAVED_GLASS_SETTINGS: SavedGlassSettings = {
  params: DEFAULT_GLASS_PARAMS,
  lensMagnification: DEFAULT_LENS_MAGNIFICATION,
  rimDirection: DEFAULT_RIM_DIRECTION,
};

const WALLET_STORAGE_KEY = 'tg_store_wallet_db';

function readTelegramUser(): TelegramWebAppUser | undefined {
  if (typeof window === 'undefined') return undefined;
  const tg = window.Telegram?.WebApp as
    | { initDataUnsafe?: { user?: TelegramWebAppUser } }
    | undefined;
  const direct = tg?.initDataUnsafe?.user;
  if (hasRealTelegramUser(direct)) return direct;
  return parseTelegramUserFromHash(window.location.hash);
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore storage quota errors */
  }
}

function loadInitialWalletDb(): WalletDbState {
  const saved = localStorage.getItem(WALLET_STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as Partial<WalletDbState>;
      if (parsed && typeof parsed.wallets === 'object' && parsed.wallets !== null) {
        return {
          wallets: parsed.wallets,
          ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
        };
      }
    } catch {
      /* fallback */
    }
  }

  // First-time upgrade from legacy single-profile storage: migrate ONLY the exact matching user's own coins
  const legacySaved = localStorage.getItem('tg_store_user_profile');
  if (legacySaved) {
    try {
      const legacy = JSON.parse(legacySaved) as Partial<UserProfile>;
      const legacyTgId = String(legacy.telegramId ?? '').trim();
      const legacyUsername = String(legacy.username ?? '').trim();
      const legacyCoins = Number(legacy.balanceCoins) || 0;
      const isLegacyDemoAccount =
        legacyTgId === '98471022' ||
        legacyUsername.toLowerCase() === 'kyaw_zin_win' ||
        legacy.fullName === 'ကျော်ဇင်ဝင်း';

      if (!isLegacyDemoAccount && (legacyTgId || legacyUsername) && legacyCoins > 0) {
        const res = applyAtomicCoinTransaction(
          { wallets: {}, ledger: [] },
          {
            target: {
              telegramId: legacyTgId,
              username: legacyUsername,
              fullName: legacy.fullName,
            },
            delta: legacyCoins,
            txKey: `migrate:${legacyTgId || legacyUsername}`,
            kind: 'owner_adjust',
            refId: 'MIGRATE',
            note: 'Initial per-user wallet migration',
          }
        );
        if (res.ok) return res.state;
      }
    } catch {
      /* ignore malformed legacy profile */
    }
  }

  return { wallets: {}, ledger: [] };
}

export function useStoreData() {
  const [products, setProducts] = useState<ProductItem[]>(() => {
    const saved = localStorage.getItem('tg_store_products');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as ProductItem[];
        return parsed.map((p) => ({
          ...p,
          name: p.name.replace(/ටេလီဂရမ်/g, 'Telegram'),
        }));
      } catch {
        /* fallback */
      }
    }
    return INITIAL_PRODUCTS;
  });

  const [orders, setOrders] = useState<OrderRecord[]>(() => {
    const saved = localStorage.getItem('tg_store_orders');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as OrderRecord[];
        return parsed.map((o) => ({
          ...o,
          productName: o.productName.replace(/ටេလီဂရမ်/g, 'Telegram'),
        }));
      } catch {
        /* fallback */
      }
    }
    return INITIAL_ORDERS;
  });

  const [topupRequests, setTopupRequests] = useState<TopupRequest[]>(() => {
    const saved = localStorage.getItem('tg_store_topup_requests');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed as TopupRequest[];
      } catch {
        /* fallback */
      }
    }
    return [];
  });

  const [stats, setStats] = useState<StoreStats>(() => {
    const saved = localStorage.getItem('tg_store_stats');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        /* fallback */
      }
    }
    return INITIAL_STATS;
  });

  const [walletDb, setWalletDb] = useState<WalletDbState>(() => loadInitialWalletDb());
  const walletDbRef = useRef<WalletDbState>(walletDb);
  walletDbRef.current = walletDb;

  const [ownerMode, setOwnerMode] = useState<boolean>(() => {
    return localStorage.getItem('tg_store_owner') === 'true';
  });

  const [hasTelegramAuth, setHasTelegramAuth] = useState<boolean>(() =>
    hasRealTelegramUser(readTelegramUser())
  );

  const [glassSettings, setGlassSettings] = useState<SavedGlassSettings>(() => {
    const saved = localStorage.getItem('tg_store_glass_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Partial<SavedGlassSettings>;
        if (parsed && parsed.params && typeof parsed.params.scale === 'number') {
          return {
            params: { ...DEFAULT_GLASS_PARAMS, ...parsed.params },
            lensMagnification:
              typeof parsed.lensMagnification === 'number'
                ? parsed.lensMagnification
                : DEFAULT_LENS_MAGNIFICATION,
            rimDirection: parsed.rimDirection === 1 ? 1 : -1,
          };
        }
      } catch {
        /* fallback to defaults */
      }
    }
    return DEFAULT_SAVED_GLASS_SETTINGS;
  });

  const [rawUserProfile, setRawUserProfile] = useState<UserProfile>(() => {
    const defaults: UserProfile = {
      telegramId: '',
      username: '',
      fullName: '',
      balanceCoins: 0,
      balanceTon: 0,
      balanceStars: 0,
      phone: '',
      isOwner: false,
      supportLink: 'https://t.me/myanmar_telegram_store',
      storeName: 'မြန်မာ Telegram စတိုး',
      storeLogoEmoji: '💎',
      wallpaperPreset: 'aurora',
      wallpaperImageUrl: '',
      loginBgPreset: 'aurora',
      loginBgImageUrl: '',
      language: 'my',
    };

    let merged = defaults;
    const saved = localStorage.getItem('tg_store_user_profile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Partial<UserProfile>;
        const isLegacyDemoAccount =
          parsed.telegramId === '98471022' ||
          parsed.username?.toLowerCase() === 'kyaw_zin_win' ||
          parsed.fullName === 'ကျော်ဇင်ဝင်း';
        if (isLegacyDemoAccount) {
          merged = {
            ...defaults,
            storeName: parsed.storeName ?? defaults.storeName,
            storeLogoEmoji: parsed.storeLogoEmoji ?? defaults.storeLogoEmoji,
            supportLink: parsed.supportLink ?? defaults.supportLink,
            supportGroupLink: parsed.supportGroupLink ?? defaults.supportGroupLink,
            wallpaperPreset: parsed.wallpaperPreset ?? defaults.wallpaperPreset,
            wallpaperImageUrl: parsed.wallpaperImageUrl ?? defaults.wallpaperImageUrl,
            loginBgPreset: parsed.loginBgPreset ?? defaults.loginBgPreset,
            loginBgImageUrl: parsed.loginBgImageUrl ?? defaults.loginBgImageUrl,
            language: parsed.language ?? defaults.language,
            ownerStatsItems: parsed.ownerStatsItems,
            storeCategories: parsed.storeCategories,
            paymentAccounts: parsed.paymentAccounts,
            coinPackages: parsed.coinPackages,
            bannedUsers: parsed.bannedUsers,
          };
        } else {
          merged = { ...defaults, ...parsed, balanceCoins: 0 };
        }
      } catch {
        /* fallback */
      }
    }

    const rawTgUser = readTelegramUser();
    if (hasRealTelegramUser(rawTgUser)) {
      const tgUser = extractTelegramUser(rawTgUser);
      merged = {
        ...merged,
        telegramId: tgUser.telegramId ?? '',
        username: tgUser.username ?? tgUser.telegramId ?? '',
        fullName: tgUser.fullName ?? tgUser.username ?? 'Telegram User',
        photoUrl: tgUser.photoUrl,
        balanceCoins: 0,
      };
    } else {
      merged = {
        ...merged,
        telegramId: '',
        username: '',
        fullName: '',
        photoUrl: undefined,
        balanceCoins: 0,
      };
    }

    return merged;
  });

  // Always derive the current user's Coin balance exclusively from their own isolated wallet entry
  const userProfile = useMemo<UserProfile>(() => {
    const wallet = findWalletEntry(walletDb.wallets, {
      telegramId: rawUserProfile.telegramId,
      username: rawUserProfile.username,
    });
    return {
      ...rawUserProfile,
      balanceCoins: wallet ? wallet.balanceCoins : 0,
    };
  }, [rawUserProfile, walletDb.wallets]);

  // Ensure the currently identified Telegram user always has an isolated wallet entry (starts at 0 Coins)
  useEffect(() => {
    if (!rawUserProfile.telegramId && !rawUserProfile.username) return;
    setWalletDb((prev) => {
      const existing = findWalletEntry(prev.wallets, {
        telegramId: rawUserProfile.telegramId,
        username: rawUserProfile.username,
      });
      if (
        existing &&
        existing.telegramId === rawUserProfile.telegramId &&
        existing.username === rawUserProfile.username &&
        existing.fullName === rawUserProfile.fullName
      ) {
        return prev;
      }
      const ensured = ensureUserWalletInMap(prev.wallets, {
        telegramId: rawUserProfile.telegramId,
        username: rawUserProfile.username,
        fullName: rawUserProfile.fullName,
      });
      return { ...prev, wallets: ensured.wallets };
    });
  }, [rawUserProfile.telegramId, rawUserProfile.username, rawUserProfile.fullName]);

  // Hydrate large custom images + backup Wallet DB snapshot from IndexedDB on boot
  useEffect(() => {
    let active = true;
    (async () => {
      const [wpData, loginData, logoData, idbWallet] = await Promise.all([
        loadMediaImage('wallpaper'),
        loadMediaImage('login_bg'),
        loadMediaImage('shop_logo'),
        loadWalletDbSnapshot<WalletDbState>(),
      ]);
      if (!active) return;

      if (wpData || loginData || logoData) {
        setRawUserProfile((prev) => ({
          ...prev,
          wallpaperImageUrl: wpData || prev.wallpaperImageUrl,
          loginBgImageUrl: loginData || prev.loginBgImageUrl,
          storeLogoImageUrl: logoData || prev.storeLogoImageUrl,
        }));
      }

      if (idbWallet && idbWallet.wallets && Object.keys(walletDbRef.current.wallets).length === 0) {
        setWalletDb({
          wallets: idbWallet.wallets,
          ledger: Array.isArray(idbWallet.ledger) ? idbWallet.ledger : [],
        });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Sync live per-user database from Telegram Serverless (`tgcloud`) when running inside Bot Mini App
  useEffect(() => {
    if (!hasTgCloudServerless()) return;
    let active = true;

    (async () => {
      interface CloudStatePayload {
        user?: { tgId: number; username?: string; fullName?: string; balanceCoins?: number; isOwner?: boolean };
        users?: Array<{ tgId: number; username?: string; fullName?: string; balanceCoins?: number }>;
        coinLedger?: Array<{
          id: number;
          txKey: string;
          tgId: number;
          delta: number;
          balanceBefore: number;
          balanceAfter: number;
          kind: CoinLedgerEntry['kind'];
          refId?: string;
          note?: string;
          createdAt?: string | number;
        }>;
      }

      const res = await callTgCloudEndpoint<CloudStatePayload>('getStoreState', {});
      if (!active || !res.ok || !res.data) return;

      const cloud = res.data;
      setWalletDb((prev) => {
        let nextWallets = { ...prev.wallets };
        const upsertCloudUser = (u: {
          tgId: number;
          username?: string;
          fullName?: string;
          balanceCoins?: number;
        }) => {
          const tgId = String(u.tgId);
          const key = `id:${tgId}`;
          const existing = nextWallets[key];
          nextWallets[key] = {
            userKey: key,
            telegramId: tgId,
            username: u.username || existing?.username || tgId,
            fullName: u.fullName || existing?.fullName || `User ${tgId}`,
            balanceCoins: Math.max(0, Number(u.balanceCoins ?? existing?.balanceCoins ?? 0)),
            balanceTon: existing?.balanceTon ?? 0,
            balanceStars: existing?.balanceStars ?? 0,
            updatedAt: new Date().toISOString(),
          };
        };

        if (cloud.user) upsertCloudUser(cloud.user);
        if (Array.isArray(cloud.users)) {
          for (const u of cloud.users) upsertCloudUser(u);
        }

        const cloudLedger: CoinLedgerEntry[] = Array.isArray(cloud.coinLedger)
          ? cloud.coinLedger.map((entry) => ({
              id: `cloud-${entry.id}`,
              txKey: entry.txKey,
              userKey: `id:${entry.tgId}`,
              telegramId: String(entry.tgId),
              username: nextWallets[`id:${entry.tgId}`]?.username || String(entry.tgId),
              delta: entry.delta,
              balanceBefore: entry.balanceBefore,
              balanceAfter: entry.balanceAfter,
              kind: entry.kind,
              refId: entry.refId,
              note: entry.note,
              createdAt: entry.createdAt ? String(entry.createdAt) : new Date().toISOString(),
            }))
          : prev.ledger;

        return {
          wallets: nextWallets,
          ledger: cloudLedger.length > 0 ? cloudLedger : prev.ledger,
        };
      });
    })();

    return () => {
      active = false;
    };
  }, [rawUserProfile.telegramId]);

  // Check Telegram initDataUnsafe after mount (with brief retry for slow Android WebViews)
  useEffect(() => {
    const syncTgUser = (): boolean => {
      const rawTgUser = readTelegramUser();
      if (!hasRealTelegramUser(rawTgUser)) return false;
      const tgUser = extractTelegramUser(rawTgUser);
      setHasTelegramAuth(true);
      setRawUserProfile((prev) => {
        const next: UserProfile = {
          ...prev,
          telegramId: tgUser.telegramId ?? prev.telegramId,
          username: tgUser.username ?? tgUser.telegramId ?? prev.username,
          fullName: tgUser.fullName ?? tgUser.username ?? prev.fullName,
          photoUrl: tgUser.photoUrl ?? prev.photoUrl,
        };
        if (
          next.telegramId === prev.telegramId &&
          next.username === prev.username &&
          next.fullName === prev.fullName &&
          next.photoUrl === prev.photoUrl
        ) {
          return prev;
        }
        return next;
      });
      return true;
    };

    if (syncTgUser()) return;
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      if (syncTgUser() || attempts >= 8) {
        window.clearInterval(timer);
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, []);

  // Persist lightweight tables safely
  useEffect(() => {
    safeSetItem('tg_store_products', JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    safeSetItem('tg_store_orders', JSON.stringify(orders));
  }, [orders]);

  useEffect(() => {
    safeSetItem('tg_store_topup_requests', JSON.stringify(topupRequests));
  }, [topupRequests]);

  useEffect(() => {
    safeSetItem('tg_store_stats', JSON.stringify(stats));
  }, [stats]);

  useEffect(() => {
    safeSetItem('tg_store_owner', String(ownerMode));
  }, [ownerMode]);

  // Dual-persist Wallet DB + Ledger into localStorage AND IndexedDB so coins never mix or vanish
  useEffect(() => {
    safeSetItem(WALLET_STORAGE_KEY, JSON.stringify(walletDb));
    void saveWalletDbSnapshot(walletDb);
  }, [walletDb]);

  // Strip base64 images and never store stale balanceCoins inside shared profile blob
  useEffect(() => {
    const compact: UserProfile = {
      ...rawUserProfile,
      balanceCoins: 0,
      wallpaperImageUrl: stripDataUrlForStorage(rawUserProfile.wallpaperImageUrl),
      loginBgImageUrl: stripDataUrlForStorage(rawUserProfile.loginBgImageUrl),
      storeLogoImageUrl: stripDataUrlForStorage(rawUserProfile.storeLogoImageUrl),
    };
    safeSetItem('tg_store_user_profile', JSON.stringify(compact));
  }, [rawUserProfile]);

  const updateUserProfile = useCallback((updated: Partial<UserProfile>) => {
    setRawUserProfile((prev) => ({ ...prev, ...updated }));

    if ('wallpaperImageUrl' in updated) {
      const val = updated.wallpaperImageUrl ?? '';
      void saveMediaImage('wallpaper', val && val.startsWith('data:') ? val : '');
    }

    if ('loginBgImageUrl' in updated) {
      const val = updated.loginBgImageUrl ?? '';
      void saveMediaImage('login_bg', val && val.startsWith('data:') ? val : '');
    }

    if ('storeLogoImageUrl' in updated) {
      const val = updated.storeLogoImageUrl ?? '';
      void saveMediaImage('shop_logo', val && val.startsWith('data:') ? val : '');
    }
  }, []);

  const saveGlassSettings = useCallback((next: SavedGlassSettings) => {
    setGlassSettings(next);
    safeSetItem('tg_store_glass_settings', JSON.stringify(next));
  }, []);

  const addCoins = useCallback(
    (coins: number, targetUser?: WalletUserIdentity, customTxKey?: string) => {
      const safeCoins = Math.round(Number(coins) || 0);
      if (safeCoins <= 0) return;

      const target: WalletUserIdentity = targetUser ?? {
        telegramId: rawUserProfile.telegramId,
        username: rawUserProfile.username,
        fullName: rawUserProfile.fullName,
      };
      const txKey = customTxKey || `credit:${target.telegramId || target.username}:${Date.now()}`;
      const res = applyAtomicCoinTransaction(walletDbRef.current, {
        target,
        delta: safeCoins,
        txKey,
        kind: 'owner_adjust',
        note: 'Direct coin credit',
      });
      if (res.ok && !res.duplicate) {
        walletDbRef.current = res.state;
        setWalletDb(res.state);
      }
    },
    [rawUserProfile.fullName, rawUserProfile.telegramId, rawUserProfile.username]
  );

  const adjustCoins = useCallback(
    (delta: number, targetUser?: WalletUserIdentity, customTxKey?: string) => {
      const safeDelta = Number.isFinite(delta) ? Math.round(delta) : 0;
      if (safeDelta === 0) return;

      const target: WalletUserIdentity =
        targetUser && (targetUser.telegramId || targetUser.username)
          ? targetUser
          : {
              telegramId: rawUserProfile.telegramId,
              username: rawUserProfile.username,
              fullName: rawUserProfile.fullName,
            };

      const tgId = String(target.telegramId ?? '').trim();
      const cleanUser = String(target.username ?? '').replace(/^@+/, '').trim() || tgId || 'user';
      const isCredit = safeDelta > 0;
      const absCoins = Math.abs(safeDelta);
      const orderNumber = `${isCredit ? 'COIN' : 'ADJ'}-${Math.floor(10000 + Math.random() * 90000)}`;
      const txKey =
        customTxKey || `owner:${tgId || cleanUser}:${orderNumber}:${Date.now()}`;

      const txResult = applyAtomicCoinTransaction(walletDbRef.current, {
        target: { telegramId: tgId, username: cleanUser, fullName: target.fullName },
        delta: safeDelta,
        txKey,
        kind: 'owner_adjust',
        refId: orderNumber,
        allowNegative: true,
        note: isCredit ? 'Owner Added' : 'Owner Deducted',
      });

      if (!txResult.ok || txResult.duplicate) return;

      walletDbRef.current = txResult.state;
      setWalletDb(txResult.state);

      const usdValue = isCredit ? coinsToEstimatedUsd(absCoins) : 0;
      const coinOrder: OrderRecord = {
        id: `ord-coin-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        orderNumber,
        productName: isCredit
          ? `+${absCoins} Coins (Owner Added)`
          : `-${absCoins} Coins (Owner Deducted)`,
        category: 'coin-owner',
        buyerTelegramUsername: cleanUser,
        buyerTelegramId: tgId,
        targetUsernameOrNumber: `@${cleanUser}`,
        amountUsd: usdValue,
        amountTon: 0,
        amountCoins: absCoins,
        paymentMethod: 'coin',
        status: 'completed',
        createdAt: new Date().toISOString(),
        notes: isCredit
          ? 'Owner မှ Coin တိုက်ရိုက် ထည့်သွင်းပေးပြီးပါပြီ။'
          : 'Owner မှ Coin နှုတ်ယူပြင်ဆင်ထားပါသည်။',
      };

      const nextOrders = [coinOrder, ...orders];
      setOrders(nextOrders);
      setStats((prev) =>
        computeUpdatedStatsAfterOrder(prev, nextOrders, usdValue, products.length)
      );

      if (hasTgCloudServerless() && /^\d+$/.test(tgId)) {
        void callTgCloudEndpoint('ownerAction', {
          action: 'adjust_coins',
          targetTgId: Number(tgId),
          delta: safeDelta,
          txKey,
        });
      }
    },
    [orders, products.length, rawUserProfile.fullName, rawUserProfile.telegramId, rawUserProfile.username]
  );

  const deductCoins = useCallback(
    (coins: number, customTxKey?: string, refId?: string): boolean => {
      const safeCoins = Math.round(Number(coins) || 0);
      if (safeCoins <= 0) return false;

      const target: WalletUserIdentity = {
        telegramId: rawUserProfile.telegramId,
        username: rawUserProfile.username,
        fullName: rawUserProfile.fullName,
      };
      const txKey =
        customTxKey || `purchase:${target.telegramId || target.username}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;

      const res = applyAtomicCoinTransaction(walletDbRef.current, {
        target,
        delta: -safeCoins,
        txKey,
        kind: 'purchase',
        refId: refId || '',
        note: 'Store purchase',
      });
      if (!res.ok) return false;
      if (!res.duplicate) {
        walletDbRef.current = res.state;
        setWalletDb(res.state);
      }
      return true;
    },
    [rawUserProfile.fullName, rawUserProfile.telegramId, rawUserProfile.username]
  );

  const submitTopupRequest = useCallback((input: CreateTopupInput): TopupRequest => {
    const req = createPendingTopupRequest(input);
    setTopupRequests((prev) => [req, ...prev]);
    return req;
  }, []);

  const approveTopupRequest = useCallback(
    (requestId: string): boolean => {
      const target = topupRequests.find(
        (req) => req.id === requestId && req.status === 'pending'
      );
      if (!target) return false;

      // Credit ONLY the target buyer's isolated wallet using idempotent key
      const txResult = applyAtomicCoinTransaction(walletDbRef.current, {
        target: {
          telegramId: target.buyerTelegramId,
          username: target.buyerTelegramUsername,
          fullName: target.buyerFullName,
        },
        delta: target.coins,
        txKey: `topup:${target.id}`,
        kind: 'topup_approve',
        refId: target.requestNumber,
        note: `${target.provider} Ref: ${target.transactionRef}`,
      });

      if (!txResult.ok) return false;

      walletDbRef.current = txResult.state;
      setWalletDb(txResult.state);

      if (!txResult.duplicate) {
        const usdValue = coinsToEstimatedUsd(target.coins);
        const topupOrder: OrderRecord = {
          id: `ord-topup-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          orderNumber: target.requestNumber,
          productName: `+${target.coins} Coins (${target.provider.toUpperCase()})`,
          category: 'coin-topup',
          buyerTelegramUsername: target.buyerTelegramUsername,
          buyerTelegramId: target.buyerTelegramId,
          targetUsernameOrNumber: `@${target.buyerTelegramUsername} (${target.priceKyat.toLocaleString()} Ks)`,
          amountUsd: usdValue,
          amountTon: 0,
          amountCoins: target.coins,
          paymentMethod: 'coin',
          status: 'completed',
          createdAt: new Date().toISOString(),
          notes: `Ref: ${target.transactionRef}`,
        };

        const nextOrders = [topupOrder, ...orders];
        setOrders(nextOrders);
        setStats((prev) =>
          computeUpdatedStatsAfterOrder(prev, nextOrders, usdValue, products.length)
        );
      }

      setTopupRequests((prev) => approveTopupInList(prev, requestId).updatedRequests);
      return true;
    },
    [topupRequests, orders, products.length]
  );

  const rejectTopupRequest = useCallback((requestId: string, note?: string) => {
    setTopupRequests((prev) => rejectTopupInList(prev, requestId, note));
  }, []);

  const banUser = useCallback(
    (input: { telegramId?: string; username?: string; fullName?: string; reason?: string }) => {
      setRawUserProfile((prev) => ({
        ...prev,
        bannedUsers: addBannedUser(prev.bannedUsers, input),
      }));
      if (hasTgCloudServerless() && input.telegramId && /^\d+$/.test(input.telegramId.trim())) {
        void callTgCloudEndpoint('ownerAction', {
          action: 'ban_user',
          targetTgId: Number(input.telegramId.trim()),
          reason: input.reason || '',
        });
      }
    },
    []
  );

  const unbanUser = useCallback(
    (target: { id?: string; telegramId?: string; username?: string }) => {
      setRawUserProfile((prev) => ({
        ...prev,
        bannedUsers: removeBannedUser(prev.bannedUsers, target),
      }));
      if (hasTgCloudServerless() && target.telegramId && /^\d+$/.test(target.telegramId.trim())) {
        void callTgCloudEndpoint('ownerAction', {
          action: 'unban_user',
          targetTgId: Number(target.telegramId.trim()),
        });
      }
    },
    []
  );

  const addOrder = useCallback(
    (newOrderData: Omit<OrderRecord, 'id' | 'orderNumber' | 'createdAt' | 'status'>) => {
      const orderNumber = `TG-${Math.floor(10000 + Math.random() * 90000)}`;
      const order: OrderRecord = {
        ...newOrderData,
        id: `ord-${Date.now()}`,
        orderNumber,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      const nextOrders = [order, ...orders];
      setOrders(nextOrders);
      setStats((prev) =>
        computeUpdatedStatsAfterOrder(prev, nextOrders, order.amountUsd, products.length)
      );
      return order;
    },
    [orders, products.length]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderRecord['status'], notes?: string) => {
      const nextOrders = orders.map((ord) =>
        ord.id === orderId ? { ...ord, status, notes: notes ?? ord.notes } : ord
      );
      setOrders(nextOrders);
      setStats((prev) => ({
        ...prev,
        completedRate: computeCompletedRate(nextOrders, prev.completedRate),
      }));
    },
    [orders]
  );

  const addProduct = useCallback((product: Omit<ProductItem, 'id'>) => {
    const item: ProductItem = {
      ...product,
      id: `prod-${Date.now()}`,
    };
    setProducts((prev) => [item, ...prev]);
    setStats((prev) => ({ ...prev, activeProducts: prev.activeProducts + 1 }));
  }, []);

  const updateProduct = useCallback((updated: ProductItem) => {
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  const deleteProduct = useCallback((id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setStats((prev) => ({ ...prev, activeProducts: Math.max(0, prev.activeProducts - 1) }));
  }, []);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        ...buildStoreBackup({ products, orders, topupRequests, stats, userProfile }),
        walletDb,
      },
      null,
      2
    );
  }, [products, orders, topupRequests, stats, userProfile, walletDb]);

  const importBackupJson = useCallback((rawJson: string): boolean => {
    const parsed = parseStoreBackup(rawJson);
    if (!parsed) return false;
    setProducts(parsed.products);
    setOrders(parsed.orders);
    setTopupRequests(parsed.topupRequests);
    setStats(parsed.stats);
    setRawUserProfile((prev) => ({
      ...prev,
      ...parsed.userProfile,
      wallpaperImageUrl: parsed.userProfile.wallpaperImageUrl || prev.wallpaperImageUrl,
      loginBgImageUrl: parsed.userProfile.loginBgImageUrl || prev.loginBgImageUrl,
      storeLogoImageUrl: parsed.userProfile.storeLogoImageUrl || prev.storeLogoImageUrl,
    }));

    try {
      const fullObj = JSON.parse(rawJson) as { walletDb?: WalletDbState };
      if (fullObj?.walletDb?.wallets) {
        setWalletDb({
          wallets: fullObj.walletDb.wallets,
          ledger: Array.isArray(fullObj.walletDb.ledger) ? fullObj.walletDb.ledger : [],
        });
      }
    } catch {
      /* optional walletDb block */
    }
    return true;
  }, []);

  const userWallets = useMemo<UserWalletRecord[]>(
    () =>
      Object.values(walletDb.wallets).sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      ),
    [walletDb.wallets]
  );

  return {
    products,
    orders,
    topupRequests,
    stats,
    hasTelegramAuth,
    glassSettings,
    saveGlassSettings,
    ownerMode,
    setOwnerMode,
    userProfile,
    userWallets,
    coinLedger: walletDb.ledger,
    updateUserProfile,
    addCoins,
    adjustCoins,
    deductCoins,
    submitTopupRequest,
    approveTopupRequest,
    rejectTopupRequest,
    banUser,
    unbanUser,
    addOrder,
    updateOrderStatus,
    addProduct,
    updateProduct,
    deleteProduct,
    exportBackupJson,
    importBackupJson,
  };
}
