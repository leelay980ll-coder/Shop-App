import { useState, useEffect, useCallback } from 'react';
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
  parseStoreBackup,
  saveMediaImage,
  stripDataUrlForStorage,
} from '../utils/localDb';
import {
  applyCoinDelta,
  approveTopupInList,
  createPendingTopupRequest,
  rejectTopupInList,
  type CreateTopupInput,
} from '../utils/topupLogic';
import {
  DEFAULT_GLASS_PARAMS,
  DEFAULT_LENS_MAGNIFICATION,
  DEFAULT_RIM_DIRECTION,
  type LiquidGlassParams,
} from '../utils/liquidGlassMath';
import type {
  OrderRecord,
  ProductItem,
  StoreStats,
  TopupRequest,
  UserProfile,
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

  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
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
          // Strip legacy fake account fields while keeping store settings
          merged = {
            ...defaults,
            storeName: parsed.storeName ?? defaults.storeName,
            storeLogoEmoji: parsed.storeLogoEmoji ?? defaults.storeLogoEmoji,
            supportLink: parsed.supportLink ?? defaults.supportLink,
            wallpaperPreset: parsed.wallpaperPreset ?? defaults.wallpaperPreset,
            wallpaperImageUrl: parsed.wallpaperImageUrl ?? defaults.wallpaperImageUrl,
            loginBgPreset: parsed.loginBgPreset ?? defaults.loginBgPreset,
            loginBgImageUrl: parsed.loginBgImageUrl ?? defaults.loginBgImageUrl,
            language: parsed.language ?? defaults.language,
            ownerStatsItems: parsed.ownerStatsItems,
            storeCategories: parsed.storeCategories,
          };
        } else {
          merged = { ...defaults, ...parsed };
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
      };
    } else {
      // Never leak any cached account details when not opened with a real Telegram account
      merged = {
        ...merged,
        telegramId: '',
        username: '',
        fullName: '',
        photoUrl: undefined,
      };
    }

    return merged;
  });

  // Hydrate large custom images asynchronously from IndexedDB (never bloats localStorage!)
  useEffect(() => {
    let active = true;
    (async () => {
      const [wpData, loginData, logoData] = await Promise.all([
        loadMediaImage('wallpaper'),
        loadMediaImage('login_bg'),
        loadMediaImage('shop_logo'),
      ]);
      if (!active) return;
      if (wpData || loginData || logoData) {
        setUserProfile((prev) => ({
          ...prev,
          wallpaperImageUrl: wpData || prev.wallpaperImageUrl,
          loginBgImageUrl: loginData || prev.loginBgImageUrl,
          storeLogoImageUrl: logoData || prev.storeLogoImageUrl,
        }));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Check Telegram initDataUnsafe after mount (with brief retry for slow Android WebViews)
  useEffect(() => {
    const syncTgUser = (): boolean => {
      const rawTgUser = readTelegramUser();
      if (!hasRealTelegramUser(rawTgUser)) return false;
      const tgUser = extractTelegramUser(rawTgUser);
      setHasTelegramAuth(true);
      setUserProfile((prev) => {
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

  // Strip base64 images from localStorage JSON so serialization stays instant & under 50KB
  useEffect(() => {
    const compact: UserProfile = {
      ...userProfile,
      wallpaperImageUrl: stripDataUrlForStorage(userProfile.wallpaperImageUrl),
      loginBgImageUrl: stripDataUrlForStorage(userProfile.loginBgImageUrl),
      storeLogoImageUrl: stripDataUrlForStorage(userProfile.storeLogoImageUrl),
    };
    safeSetItem('tg_store_user_profile', JSON.stringify(compact));
  }, [userProfile]);

  const updateUserProfile = useCallback((updated: Partial<UserProfile>) => {
    setUserProfile((prev) => ({ ...prev, ...updated }));

    if ('wallpaperImageUrl' in updated) {
      const val = updated.wallpaperImageUrl ?? '';
      if (!val || val.startsWith('data:')) {
        void saveMediaImage('wallpaper', val);
      } else {
        void saveMediaImage('wallpaper', '');
      }
    }

    if ('loginBgImageUrl' in updated) {
      const val = updated.loginBgImageUrl ?? '';
      if (!val || val.startsWith('data:')) {
        void saveMediaImage('login_bg', val);
      } else {
        void saveMediaImage('login_bg', '');
      }
    }

    if ('storeLogoImageUrl' in updated) {
      const val = updated.storeLogoImageUrl ?? '';
      if (!val || val.startsWith('data:')) {
        void saveMediaImage('shop_logo', val);
      } else {
        void saveMediaImage('shop_logo', '');
      }
    }
  }, []);

  const saveGlassSettings = useCallback((next: SavedGlassSettings) => {
    setGlassSettings(next);
    safeSetItem('tg_store_glass_settings', JSON.stringify(next));
  }, []);

  const addCoins = useCallback((coins: number) => {
    setUserProfile((prev) => ({
      ...prev,
      balanceCoins: applyCoinDelta(prev.balanceCoins, coins),
    }));
  }, []);

  const adjustCoins = useCallback((delta: number) => {
    setUserProfile((prev) => ({
      ...prev,
      balanceCoins: applyCoinDelta(prev.balanceCoins, delta),
    }));
  }, []);

  const deductCoins = useCallback(
    (coins: number): boolean => {
      if (userProfile.balanceCoins < coins) return false;
      setUserProfile((prev) => ({
        ...prev,
        balanceCoins: Math.max(0, prev.balanceCoins - coins),
      }));
      return true;
    },
    [userProfile.balanceCoins]
  );

  // Coin top-up requests queue (Buyer submits pending -> Owner approves -> Coins credited)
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

      setTopupRequests((prev) => approveTopupInList(prev, requestId).updatedRequests);
      setUserProfile((prev) => ({
        ...prev,
        balanceCoins: applyCoinDelta(prev.balanceCoins, target.coins),
      }));
      return true;
    },
    [topupRequests]
  );

  const rejectTopupRequest = useCallback((requestId: string, note?: string) => {
    setTopupRequests((prev) => rejectTopupInList(prev, requestId, note));
  }, []);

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

      setOrders((prev) => [order, ...prev]);
      setStats((prev) => ({
        ...prev,
        totalOrders: prev.totalOrders + 1,
        totalRevenueUsd: prev.totalRevenueUsd + order.amountUsd,
      }));
      return order;
    },
    []
  );

  const updateOrderStatus = useCallback(
    (orderId: string, status: OrderRecord['status'], notes?: string) => {
      setOrders((prev) =>
        prev.map((ord) =>
          ord.id === orderId ? { ...ord, status, notes: notes ?? ord.notes } : ord
        )
      );
    },
    []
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
      buildStoreBackup({ products, orders, topupRequests, stats, userProfile }),
      null,
      2
    );
  }, [products, orders, topupRequests, stats, userProfile]);

  const importBackupJson = useCallback((rawJson: string): boolean => {
    const parsed = parseStoreBackup(rawJson);
    if (!parsed) return false;
    setProducts(parsed.products);
    setOrders(parsed.orders);
    setTopupRequests(parsed.topupRequests);
    setStats(parsed.stats);
    setUserProfile((prev) => ({
      ...prev,
      ...parsed.userProfile,
      // Preserve locally loaded IndexedDB images unless backup carries a URL
      wallpaperImageUrl: parsed.userProfile.wallpaperImageUrl || prev.wallpaperImageUrl,
      loginBgImageUrl: parsed.userProfile.loginBgImageUrl || prev.loginBgImageUrl,
      storeLogoImageUrl: parsed.userProfile.storeLogoImageUrl || prev.storeLogoImageUrl,
    }));
    return true;
  }, []);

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
    updateUserProfile,
    addCoins,
    adjustCoins,
    deductCoins,
    submitTopupRequest,
    approveTopupRequest,
    rejectTopupRequest,
    addOrder,
    updateOrderStatus,
    addProduct,
    updateProduct,
    deleteProduct,
    exportBackupJson,
    importBackupJson,
  };
}
