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
  loadAppDbSnapshot,
  loadMediaImage,
  loadWalletDbSnapshot,
  parseStoreBackup,
  saveAppDbSnapshot,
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
  coinsToMmk,
  computeCompletedRate,
  computeUpdatedStatsAfterOrder,
  removeBannedUser,
} from '../utils/storeConfig';
import {
  applyAtomicCoinTransaction,
  doesRecordBelongToUser,
  ensureUserWalletInMap,
  findWalletEntry,
  resolveUserPersonalSettings,
  resolveWalletUserKey,
  updateUserPersonalSettingsInMap,
  type WalletDbState,
  type WalletUserIdentity,
} from '../utils/userWalletDb';
import {
  changeOwnerPassword,
  verifyOwnerPassword,
  type ChangePasswordResult,
} from '../utils/ownerAuth';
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
  UserPersonalSettings,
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
const USER_PREFS_STORAGE_KEY = 'tg_store_user_prefs_db';
const STORE_CONFIG_STORAGE_KEY = 'tg_store_config';
const OWNER_VERIFIED_KEY_STORAGE = 'tg_store_owner_user_key';

type StoreConfigSlice = Pick<
  UserProfile,
  | 'supportLink'
  | 'supportGroupLink'
  | 'storeName'
  | 'storeLogoEmoji'
  | 'storeLogoImageUrl'
  | 'wallpaperPreset'
  | 'wallpaperImageUrl'
  | 'loginBgPreset'
  | 'loginBgImageUrl'
  | 'ownerPasswordHash'
  | 'ownerStatsItems'
  | 'storeCategories'
  | 'paymentAccounts'
  | 'coinPackages'
  | 'bannedUsers'
>;

interface FullAppDbSnapshot {
  version: number;
  products: ProductItem[];
  orders: OrderRecord[];
  topupRequests: TopupRequest[];
  stats: StoreStats;
  storeConfig: StoreConfigSlice;
  userPrefsByUser: Record<string, UserPersonalSettings>;
  walletDb: WalletDbState;
}

const DEFAULT_STORE_CONFIG: StoreConfigSlice = {
  supportLink: 'https://t.me/myanmar_telegram_store',
  storeName: 'မြန်မာ Telegram စတိုး',
  storeLogoEmoji: '💎',
  storeLogoImageUrl: '',
  wallpaperPreset: 'aurora',
  wallpaperImageUrl: '',
  loginBgPreset: 'aurora',
  loginBgImageUrl: '',
};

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

function loadInitialStoreConfig(): StoreConfigSlice {
  const savedConfig = localStorage.getItem(STORE_CONFIG_STORAGE_KEY);
  if (savedConfig) {
    try {
      const parsed = JSON.parse(savedConfig) as Partial<StoreConfigSlice>;
      if (parsed && typeof parsed === 'object') {
        return { ...DEFAULT_STORE_CONFIG, ...parsed };
      }
    } catch {
      /* fallback */
    }
  }

  // Upgrade cleanly from legacy tg_store_user_profile (keeping store-wide fields ONLY)
  const legacySaved = localStorage.getItem('tg_store_user_profile');
  if (legacySaved) {
    try {
      const parsed = JSON.parse(legacySaved) as Partial<UserProfile>;
      return {
        ...DEFAULT_STORE_CONFIG,
        storeName: parsed.storeName ?? DEFAULT_STORE_CONFIG.storeName,
        storeLogoEmoji: parsed.storeLogoEmoji ?? DEFAULT_STORE_CONFIG.storeLogoEmoji,
        storeLogoImageUrl: parsed.storeLogoImageUrl ?? DEFAULT_STORE_CONFIG.storeLogoImageUrl,
        supportLink: parsed.supportLink ?? DEFAULT_STORE_CONFIG.supportLink,
        supportGroupLink: parsed.supportGroupLink ?? DEFAULT_STORE_CONFIG.supportGroupLink,
        wallpaperPreset: parsed.wallpaperPreset ?? DEFAULT_STORE_CONFIG.wallpaperPreset,
        wallpaperImageUrl: parsed.wallpaperImageUrl ?? DEFAULT_STORE_CONFIG.wallpaperImageUrl,
        loginBgPreset: parsed.loginBgPreset ?? DEFAULT_STORE_CONFIG.loginBgPreset,
        loginBgImageUrl: parsed.loginBgImageUrl ?? DEFAULT_STORE_CONFIG.loginBgImageUrl,
        ownerPasswordHash: parsed.ownerPasswordHash,
        ownerStatsItems: parsed.ownerStatsItems,
        storeCategories: parsed.storeCategories,
        paymentAccounts: parsed.paymentAccounts,
        coinPackages: parsed.coinPackages,
        bannedUsers: parsed.bannedUsers,
      };
    } catch {
      /* fallback */
    }
  }

  return DEFAULT_STORE_CONFIG;
}

function loadInitialUserPrefsDb(): Record<string, UserPersonalSettings> {
  const saved = localStorage.getItem(USER_PREFS_STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as Record<string, UserPersonalSettings>;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch {
      /* fallback */
    }
  }

  // Migrate ONLY non-demo single-user prefs cleanly
  const legacySaved = localStorage.getItem('tg_store_user_profile');
  if (legacySaved) {
    try {
      const legacy = JSON.parse(legacySaved) as Partial<UserProfile>;
      const legacyTgId = String(legacy.telegramId ?? '').trim();
      const legacyUsername = String(legacy.username ?? '').trim();
      const isLegacyDemoAccount =
        legacyTgId === '98471022' ||
        legacyUsername.toLowerCase() === 'kyaw_zin_win' ||
        legacy.fullName === 'ကျော်ဇင်ဝင်း';
      if (!isLegacyDemoAccount && (legacyTgId || legacyUsername)) {
        return updateUserPersonalSettingsInMap(
          {},
          { telegramId: legacyTgId, username: legacyUsername, fullName: legacy.fullName },
          {
            phone: legacy.phone || '',
            language: legacy.language || 'my',
            photoUrl: legacy.photoUrl,
          }
        );
      }
    } catch {
      /* ignore */
    }
  }

  return {};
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

  const [storeConfig, setStoreConfig] = useState<StoreConfigSlice>(() => loadInitialStoreConfig());
  const [userPrefsByUser, setUserPrefsByUser] = useState<Record<string, UserPersonalSettings>>(() =>
    loadInitialUserPrefsDb()
  );

  // Active Telegram identity (kept isolated from storeConfig)
  const [activeIdentity, setActiveIdentity] = useState<WalletUserIdentity & { photoUrl?: string }>(
    () => {
      const rawTgUser = readTelegramUser();
      if (hasRealTelegramUser(rawTgUser)) {
        const tgUser = extractTelegramUser(rawTgUser);
        return {
          telegramId: tgUser.telegramId ?? '',
          username: tgUser.username ?? tgUser.telegramId ?? '',
          fullName: tgUser.fullName ?? tgUser.username ?? 'Telegram User',
          photoUrl: tgUser.photoUrl,
        };
      }
      return { telegramId: '', username: '', fullName: '', photoUrl: undefined };
    }
  );

  const activeUserKey = useMemo(
    () => resolveWalletUserKey(activeIdentity),
    [activeIdentity.telegramId, activeIdentity.username]
  );

  // Bind Owner unlock strictly to the exact Telegram user key who verified the Owner Password
  const [ownerVerifiedUserKey, setOwnerVerifiedUserKey] = useState<string>(() => {
    return localStorage.getItem(OWNER_VERIFIED_KEY_STORAGE) || '';
  });

  const ownerMode = useMemo(
    () =>
      activeUserKey !== 'guest' &&
      ownerVerifiedUserKey !== '' &&
      ownerVerifiedUserKey === activeUserKey,
    [activeUserKey, ownerVerifiedUserKey]
  );

  const setOwnerMode = useCallback(
    (enabled: boolean) => {
      if (enabled && activeUserKey !== 'guest') {
        setOwnerVerifiedUserKey(activeUserKey);
        safeSetItem(OWNER_VERIFIED_KEY_STORAGE, activeUserKey);
      } else {
        setOwnerVerifiedUserKey('');
        safeSetItem(OWNER_VERIFIED_KEY_STORAGE, '');
      }
    },
    [activeUserKey]
  );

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

  // Ensure the active Telegram user has BOTH an isolated wallet AND isolated personal settings record
  useEffect(() => {
    if (!activeIdentity.telegramId && !activeIdentity.username) return;

    setWalletDb((prev) => {
      const existing = findWalletEntry(prev.wallets, activeIdentity);
      if (
        existing &&
        existing.telegramId === activeIdentity.telegramId &&
        existing.username === activeIdentity.username &&
        existing.fullName === activeIdentity.fullName
      ) {
        return prev;
      }
      const ensured = ensureUserWalletInMap(prev.wallets, activeIdentity);
      return { ...prev, wallets: ensured.wallets };
    });

    setUserPrefsByUser((prev) => {
      const existing = prev[activeUserKey];
      if (
        existing &&
        existing.telegramId === String(activeIdentity.telegramId ?? '') &&
        existing.username === String(activeIdentity.username ?? '') &&
        existing.fullName === String(activeIdentity.fullName ?? '') &&
        (!activeIdentity.photoUrl || existing.photoUrl === activeIdentity.photoUrl)
      ) {
        return prev;
      }
      return updateUserPersonalSettingsInMap(prev, activeIdentity, {
        fullName: String(activeIdentity.fullName ?? '').trim() || undefined,
        username: String(activeIdentity.username ?? '').trim() || undefined,
        photoUrl: activeIdentity.photoUrl,
      });
    });
  }, [activeIdentity, activeUserKey]);

  // Unified view for current active user ONLY (wallet balance + personal prefs + store config)
  const userProfile = useMemo<UserProfile>(() => {
    const wallet = findWalletEntry(walletDb.wallets, activeIdentity);
    const personal = resolveUserPersonalSettings(userPrefsByUser, activeIdentity, 'my');

    return {
      ...storeConfig,
      telegramId: personal.telegramId,
      username: personal.username,
      fullName: personal.fullName,
      photoUrl: personal.photoUrl ?? activeIdentity.photoUrl,
      phone: personal.phone,
      language: personal.language,
      balanceCoins: wallet ? wallet.balanceCoins : 0,
      balanceTon: wallet ? wallet.balanceTon : 0,
      balanceStars: wallet ? wallet.balanceStars : 0,
      isOwner: ownerMode,
    };
  }, [activeIdentity, ownerMode, storeConfig, userPrefsByUser, walletDb.wallets]);

  // Strictly isolated per-user views for Buyer UI
  const buyerOrders = useMemo(
    () => orders.filter((ord) => doesRecordBelongToUser(ord, activeIdentity)),
    [orders, activeIdentity]
  );

  const buyerTopupRequests = useMemo(
    () => topupRequests.filter((req) => doesRecordBelongToUser(req, activeIdentity)),
    [topupRequests, activeIdentity]
  );

  const buyerCoinLedger = useMemo(
    () =>
      walletDb.ledger.filter(
        (entry) =>
          activeUserKey !== 'guest' &&
          (entry.userKey === activeUserKey ||
            (Boolean(activeIdentity.telegramId) &&
              entry.telegramId === String(activeIdentity.telegramId)))
      ),
    [walletDb.ledger, activeUserKey, activeIdentity.telegramId]
  );

  // Hydrate large custom images + backup IndexedDB state on boot
  useEffect(() => {
    let active = true;
    (async () => {
      const [wpData, loginData, logoData, idbWallet, idbFull] = await Promise.all([
        loadMediaImage('wallpaper'),
        loadMediaImage('login_bg'),
        loadMediaImage('shop_logo'),
        loadWalletDbSnapshot<WalletDbState>(),
        loadAppDbSnapshot<FullAppDbSnapshot>(),
      ]);
      if (!active) return;

      if (wpData || loginData || logoData) {
        setStoreConfig((prev) => ({
          ...prev,
          wallpaperImageUrl: wpData || prev.wallpaperImageUrl,
          loginBgImageUrl: loginData || prev.loginBgImageUrl,
          storeLogoImageUrl: logoData || prev.storeLogoImageUrl,
        }));
      }

      if (idbFull) {
        if (
          Object.keys(walletDbRef.current.wallets).length === 0 &&
          idbFull.walletDb?.wallets
        ) {
          setWalletDb(idbFull.walletDb);
        }
        if (
          Object.keys(userPrefsByUser).length === 0 &&
          idbFull.userPrefsByUser &&
          Object.keys(idbFull.userPrefsByUser).length > 0
        ) {
          setUserPrefsByUser(idbFull.userPrefsByUser);
        }
      } else if (
        idbWallet &&
        idbWallet.wallets &&
        Object.keys(walletDbRef.current.wallets).length === 0
      ) {
        setWalletDb({
          wallets: idbWallet.wallets,
          ledger: Array.isArray(idbWallet.ledger) ? idbWallet.ledger : [],
        });
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync live per-user database from Telegram Serverless (`tgcloud`) when inside Bot Mini App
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
        orders?: Array<{
          id: number;
          orderNumber: string;
          buyerTgId: number;
          buyerUsername?: string;
          productName: string;
          category: string;
          amountCoins: number;
          amountUsd: number;
          targetInfo: string;
          status: OrderRecord['status'];
          notes?: string;
          createdAt?: string;
        }>;
      }

      const res = await callTgCloudEndpoint<CloudStatePayload>('getStoreState', {});
      if (!active || !res.ok || !res.data) return;

      const cloud = res.data;
      setWalletDb((prev) => {
        const nextWallets = { ...prev.wallets };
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

      if (Array.isArray(cloud.orders) && cloud.orders.length > 0) {
        setOrders((prev) => {
          const existingNumbers = new Set(prev.map((o) => o.orderNumber));
          const mergedFromCloud: OrderRecord[] = cloud.orders!
            .filter((co) => !existingNumbers.has(co.orderNumber))
            .map((co) => ({
              id: `cloud-ord-${co.id}`,
              orderNumber: co.orderNumber,
              productName: co.productName,
              category: co.category,
              buyerUserKey: `id:${co.buyerTgId}`,
              buyerTelegramId: String(co.buyerTgId),
              buyerTelegramUsername: co.buyerUsername || String(co.buyerTgId),
              targetUsernameOrNumber: co.targetInfo || '',
              amountUsd: Number(co.amountUsd) || 0,
              amountMmk: coinsToMmk(Number(co.amountCoins) || 0),
              amountTon: 0,
              amountCoins: Number(co.amountCoins) || 0,
              paymentMethod: 'coin',
              status: co.status || 'pending',
              createdAt: co.createdAt ? String(co.createdAt) : new Date().toISOString(),
              notes: co.notes || '',
            }));
          return mergedFromCloud.length > 0 ? [...mergedFromCloud, ...prev] : prev;
        });
      }
    })();

    return () => {
      active = false;
    };
  }, [activeIdentity.telegramId]);

  // Check Telegram initDataUnsafe after mount (with brief retry for slow Android WebViews)
  useEffect(() => {
    const syncTgUser = (): boolean => {
      const rawTgUser = readTelegramUser();
      if (!hasRealTelegramUser(rawTgUser)) return false;
      const tgUser = extractTelegramUser(rawTgUser);
      setHasTelegramAuth(true);
      setActiveIdentity((prev) => {
        const nextId = tgUser.telegramId ?? prev.telegramId;
        const nextUsername = tgUser.username ?? tgUser.telegramId ?? prev.username;
        const nextFullName = tgUser.fullName ?? tgUser.username ?? prev.fullName;
        const nextPhoto = tgUser.photoUrl ?? prev.photoUrl;
        if (
          nextId === prev.telegramId &&
          nextUsername === prev.username &&
          nextFullName === prev.fullName &&
          nextPhoto === prev.photoUrl
        ) {
          return prev;
        }
        return {
          telegramId: nextId,
          username: nextUsername,
          fullName: nextFullName,
          photoUrl: nextPhoto,
        };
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

  // Persist tables in localStorage & IndexedDB atomically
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
    safeSetItem(USER_PREFS_STORAGE_KEY, JSON.stringify(userPrefsByUser));
  }, [userPrefsByUser]);

  useEffect(() => {
    safeSetItem(WALLET_STORAGE_KEY, JSON.stringify(walletDb));
    void saveWalletDbSnapshot(walletDb);
  }, [walletDb]);

  useEffect(() => {
    const compactConfig: StoreConfigSlice = {
      ...storeConfig,
      wallpaperImageUrl: stripDataUrlForStorage(storeConfig.wallpaperImageUrl),
      loginBgImageUrl: stripDataUrlForStorage(storeConfig.loginBgImageUrl),
      storeLogoImageUrl: stripDataUrlForStorage(storeConfig.storeLogoImageUrl),
    };
    safeSetItem(STORE_CONFIG_STORAGE_KEY, JSON.stringify(compactConfig));

    void saveAppDbSnapshot({
      version: 3,
      products,
      orders,
      topupRequests,
      stats,
      storeConfig: compactConfig,
      userPrefsByUser,
      walletDb,
    });
  }, [orders, products, stats, storeConfig, topupRequests, userPrefsByUser, walletDb]);

  // Split personal profile updates from store-wide Owner config updates so users never overwrite each other
  const updateUserProfile = useCallback(
    (updated: Partial<UserProfile>) => {
      const personalPatch: Partial<UserPersonalSettings> = {};
      if ('phone' in updated && updated.phone !== undefined) personalPatch.phone = updated.phone;
      if ('language' in updated && updated.language !== undefined) {
        personalPatch.language = updated.language;
      }
      if ('fullName' in updated && updated.fullName !== undefined) {
        personalPatch.fullName = updated.fullName;
      }
      if ('username' in updated && updated.username !== undefined) {
        personalPatch.username = updated.username;
      }
      if ('photoUrl' in updated) {
        personalPatch.photoUrl = updated.photoUrl;
      }

      if (Object.keys(personalPatch).length > 0) {
        setUserPrefsByUser((prev) =>
          updateUserPersonalSettingsInMap(prev, activeIdentity, personalPatch)
        );
        if (personalPatch.fullName || personalPatch.username) {
          setActiveIdentity((prev) => ({
            ...prev,
            fullName: personalPatch.fullName ?? prev.fullName,
            username: personalPatch.username ?? prev.username,
          }));
        }
      }

      const configKeys: Array<keyof StoreConfigSlice> = [
        'supportLink',
        'supportGroupLink',
        'storeName',
        'storeLogoEmoji',
        'storeLogoImageUrl',
        'wallpaperPreset',
        'wallpaperImageUrl',
        'loginBgPreset',
        'loginBgImageUrl',
        'ownerPasswordHash',
        'ownerStatsItems',
        'storeCategories',
        'paymentAccounts',
        'coinPackages',
        'bannedUsers',
      ];
      const configPatch: Partial<StoreConfigSlice> = {};
      for (const k of configKeys) {
        if (k in updated) {
          (configPatch as Record<string, unknown>)[k] = updated[k];
        }
      }
      if (Object.keys(configPatch).length > 0) {
        setStoreConfig((prev) => ({ ...prev, ...configPatch }));
      }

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
    },
    [activeIdentity]
  );

  const verifyAndUnlockOwner = useCallback(
    (passwordInput: string): boolean => {
      if (!verifyOwnerPassword(passwordInput, storeConfig.ownerPasswordHash)) {
        return false;
      }
      setOwnerMode(true);
      return true;
    },
    [setOwnerMode, storeConfig.ownerPasswordHash]
  );

  const updateOwnerPassword = useCallback(
    (params: {
      currentPassword: string;
      newPassword: string;
      confirmPassword: string;
    }): ChangePasswordResult => {
      const result = changeOwnerPassword({
        ...params,
        storedHash: storeConfig.ownerPasswordHash,
      });
      if (result.ok && result.nextHash) {
        setStoreConfig((prev) => ({ ...prev, ownerPasswordHash: result.nextHash }));
      }
      return result;
    },
    [storeConfig.ownerPasswordHash]
  );

  const saveGlassSettings = useCallback((next: SavedGlassSettings) => {
    setGlassSettings(next);
    safeSetItem('tg_store_glass_settings', JSON.stringify(next));
  }, []);

  const addCoins = useCallback(
    (coins: number, targetUser?: WalletUserIdentity, customTxKey?: string) => {
      const safeCoins = Math.round(Number(coins) || 0);
      if (safeCoins <= 0) return;

      const target: WalletUserIdentity = targetUser ?? activeIdentity;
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
    [activeIdentity]
  );

  const adjustCoins = useCallback(
    (delta: number, targetUser?: WalletUserIdentity, customTxKey?: string) => {
      const safeDelta = Number.isFinite(delta) ? Math.round(delta) : 0;
      if (safeDelta === 0) return;

      const target: WalletUserIdentity =
        targetUser && (targetUser.telegramId || targetUser.username)
          ? targetUser
          : activeIdentity;

      const tgId = String(target.telegramId ?? '').trim();
      const cleanUser = String(target.username ?? '').replace(/^@+/, '').trim() || tgId || 'user';
      const targetKey = resolveWalletUserKey({ telegramId: tgId, username: cleanUser });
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
      const mmkValue = isCredit ? coinsToMmk(absCoins) : 0;
      const coinOrder: OrderRecord = {
        id: `ord-coin-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        orderNumber,
        productName: isCredit
          ? `+${absCoins} Coins (Owner Added)`
          : `-${absCoins} Coins (Owner Deducted)`,
        category: 'coin-owner',
        buyerUserKey: targetKey,
        buyerTelegramUsername: cleanUser,
        buyerTelegramId: tgId,
        targetUsernameOrNumber: `@${cleanUser}`,
        amountUsd: usdValue,
        amountMmk: mmkValue,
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
        computeUpdatedStatsAfterOrder(prev, nextOrders, usdValue, products.length, mmkValue)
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
    [activeIdentity, orders, products.length]
  );

  const deductCoins = useCallback(
    (coins: number, customTxKey?: string, refId?: string): boolean => {
      const safeCoins = Math.round(Number(coins) || 0);
      if (safeCoins <= 0) return false;

      const txKey =
        customTxKey ||
        `purchase:${activeIdentity.telegramId || activeIdentity.username}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;

      const res = applyAtomicCoinTransaction(walletDbRef.current, {
        target: activeIdentity,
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
    [activeIdentity]
  );

  const submitTopupRequest = useCallback(
    (input: CreateTopupInput): TopupRequest => {
      const baseReq = createPendingTopupRequest(input);
      const req: TopupRequest = {
        ...baseReq,
        buyerUserKey: resolveWalletUserKey({
          telegramId: input.buyerTelegramId || activeIdentity.telegramId,
          username: input.buyerTelegramUsername || activeIdentity.username,
        }),
      };
      setTopupRequests((prev) => [req, ...prev]);
      return req;
    },
    [activeIdentity]
  );

  const approveTopupRequest = useCallback(
    (requestId: string): boolean => {
      const target = topupRequests.find(
        (req) => req.id === requestId && req.status === 'pending'
      );
      if (!target) return false;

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
          buyerUserKey:
            target.buyerUserKey ||
            resolveWalletUserKey({
              telegramId: target.buyerTelegramId,
              username: target.buyerTelegramUsername,
            }),
          buyerTelegramUsername: target.buyerTelegramUsername,
          buyerTelegramId: target.buyerTelegramId,
          targetUsernameOrNumber: `@${target.buyerTelegramUsername} (${target.priceKyat.toLocaleString()} Ks)`,
          amountUsd: usdValue,
          amountMmk: Math.round(target.priceKyat || coinsToMmk(target.coins)),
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
          computeUpdatedStatsAfterOrder(prev, nextOrders, usdValue, products.length, Math.round(target.priceKyat || coinsToMmk(target.coins)))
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
      setStoreConfig((prev) => ({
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
      setStoreConfig((prev) => ({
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
      const buyerKey =
        newOrderData.buyerUserKey ||
        resolveWalletUserKey({
          telegramId: newOrderData.buyerTelegramId || activeIdentity.telegramId,
          username: newOrderData.buyerTelegramUsername || activeIdentity.username,
        });
      const order: OrderRecord = {
        ...newOrderData,
        buyerUserKey: buyerKey,
        id: `ord-${Date.now()}`,
        orderNumber,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      const nextOrders = [order, ...orders];
      setOrders(nextOrders);
      setStats((prev) =>
        computeUpdatedStatsAfterOrder(prev, nextOrders, order.amountUsd, products.length, order.amountMmk && order.amountMmk > 0 ? Math.round(order.amountMmk) : coinsToMmk(order.amountCoins))
      );
      return order;
    },
    [activeIdentity.telegramId, activeIdentity.username, orders, products.length]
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
        storeConfig,
        userPrefsByUser,
        walletDb,
      },
      null,
      2
    );
  }, [orders, products, stats, storeConfig, topupRequests, userPrefsByUser, userProfile, walletDb]);

  const importBackupJson = useCallback((rawJson: string): boolean => {
    const parsed = parseStoreBackup(rawJson);
    if (!parsed) return false;
    setProducts(parsed.products);
    setOrders(parsed.orders);
    setTopupRequests(parsed.topupRequests);
    setStats(parsed.stats);

    try {
      const fullObj = JSON.parse(rawJson) as {
        walletDb?: WalletDbState;
        userPrefsByUser?: Record<string, UserPersonalSettings>;
        storeConfig?: Partial<StoreConfigSlice>;
      };
      if (fullObj?.storeConfig) {
        setStoreConfig((prev) => ({ ...prev, ...fullObj.storeConfig }));
      }
      if (fullObj?.userPrefsByUser) {
        setUserPrefsByUser(fullObj.userPrefsByUser);
      }
      if (fullObj?.walletDb?.wallets) {
        setWalletDb({
          wallets: fullObj.walletDb.wallets,
          ledger: Array.isArray(fullObj.walletDb.ledger) ? fullObj.walletDb.ledger : [],
        });
      }
    } catch {
      /* optional blocks */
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
    buyerOrders,
    topupRequests,
    buyerTopupRequests,
    stats,
    hasTelegramAuth,
    glassSettings,
    saveGlassSettings,
    ownerMode,
    setOwnerMode,
    verifyAndUnlockOwner,
    updateOwnerPassword,
    userProfile,
    userWallets,
    coinLedger: walletDb.ledger,
    buyerCoinLedger,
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
