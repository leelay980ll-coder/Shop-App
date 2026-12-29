import { useState, useEffect, useCallback } from 'react';
import { INITIAL_ORDERS, INITIAL_PRODUCTS, INITIAL_STATS } from '../data/seedStore';
import { extractTelegramUser, type TelegramWebAppUser } from '../utils/telegramUser';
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
import type {
  OrderRecord,
  ProductItem,
  StoreStats,
  TopupRequest,
  UserProfile,
} from '../types';

function readTelegramUser(): TelegramWebAppUser | undefined {
  if (typeof window === 'undefined') return undefined;
  const tg = window.Telegram?.WebApp as
    | { initDataUnsafe?: { user?: TelegramWebAppUser } }
    | undefined;
  return tg?.initDataUnsafe?.user;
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

  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const defaults: UserProfile = {
      telegramId: '98471022',
      username: 'kyaw_zin_win',
      fullName: 'ကျော်ဇင်ဝင်း',
      balanceCoins: 450,
      balanceTon: 5.0,
      balanceStars: 500,
      phone: '+959971234567',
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
        merged = { ...defaults, ...JSON.parse(saved) };
      } catch {
        /* fallback */
      }
    }

    const tgUser = extractTelegramUser(readTelegramUser());
    if (tgUser.telegramId || tgUser.photoUrl || tgUser.username || tgUser.fullName) {
      merged = {
        ...merged,
        telegramId: tgUser.telegramId ?? merged.telegramId,
        username: tgUser.username ?? merged.username,
        fullName: tgUser.fullName ?? merged.fullName,
        photoUrl: tgUser.photoUrl ?? merged.photoUrl,
      };
    }

    return merged;
  });

  // Hydrate large custom images asynchronously from IndexedDB (never bloats localStorage!)
  useEffect(() => {
    let active = true;
    (async () => {
      const [wpData, loginData] = await Promise.all([
        loadMediaImage('wallpaper'),
        loadMediaImage('login_bg'),
      ]);
      if (!active) return;
      if (wpData || loginData) {
        setUserProfile((prev) => ({
          ...prev,
          wallpaperImageUrl: wpData || prev.wallpaperImageUrl,
          loginBgImageUrl: loginData || prev.loginBgImageUrl,
        }));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Re-check Telegram initDataUnsafe once after mount if injected asynchronously
  useEffect(() => {
    const tgUser = extractTelegramUser(readTelegramUser());
    if (!tgUser.telegramId && !tgUser.photoUrl && !tgUser.username && !tgUser.fullName) return;

    setUserProfile((prev) => {
      const next: UserProfile = {
        ...prev,
        telegramId: tgUser.telegramId ?? prev.telegramId,
        username: tgUser.username ?? prev.username,
        fullName: tgUser.fullName ?? prev.fullName,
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
    }));
    return true;
  }, []);

  return {
    products,
    orders,
    topupRequests,
    stats,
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
