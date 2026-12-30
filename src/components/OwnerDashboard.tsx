import { useMemo, useState } from 'react';
import {
  Ban,
  Bot,
  CheckCircle2,
  Coins,
  Copy,
  Database,
  Download,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type { ChangePasswordResult } from '../utils/ownerAuth';
import { WALLPAPER_PRESETS } from './AppWallpaper';
import { ShopLogo } from './ShopLogo';
import { getTranslations } from '../utils/i18n';
import { compressImageFile } from '../utils/localDb';
import { countPendingTopups } from '../utils/topupLogic';
import {
  COIN_MMK_RATE_COINS,
  COIN_MMK_RATE_VALUE,
  DEFAULT_OWNER_STATS_ITEMS,
  coinsToEstimatedUsd,
  formatMmk,
  getOrderMmk,
  getProductMmk,
  mmkToCoins,
  DEFAULT_PAYMENT_ACCOUNTS,
  DEFAULT_STORE_CATEGORIES,
  getEffectiveCoinPackages,
  getEffectiveOwnerStats,
  getEffectivePaymentAccounts,
  getEffectiveStoreCategories,
  isUserBanned,
  normalizeCategorySlug,
  normalizeSupportLink,
  resolveLocalizedLabel,
  resolveOwnerStatValue,
} from '../utils/storeConfig';
import {
  COIN_PACKAGES,
  type AppLanguage,
  type CoinLedgerEntry,
  type CoinTopupPackage,
  type OrderRecord,
  type PaymentAccountItem,
  type ProductItem,
  type StatAccent,
  type StoreCategoryItem,
  type StoreStats,
  type TopStatItem,
  type TopupRequest,
  type UserProfile,
  type UserWalletRecord,
  type WallpaperPreset,
} from '../types';

interface OwnerDashboardProps {
  products: ProductItem[];
  orders: OrderRecord[];
  topupRequests: TopupRequest[];
  stats: StoreStats;
  userProfile: UserProfile;
  userWallets?: UserWalletRecord[];
  coinLedger?: CoinLedgerEntry[];
  lang?: AppLanguage;
  onChangeLanguage?: (lang: AppLanguage) => void;
  onClose: () => void;
  onUpdateStatus: (orderId: string, status: OrderRecord['status'], notes?: string) => void;
  onApproveTopup: (requestId: string) => boolean;
  onRejectTopup: (requestId: string) => void;
  onAdjustCoins: (
    delta: number,
    targetUser?: { telegramId?: string; username?: string; fullName?: string }
  ) => void;
  onBanUser: (input: { telegramId?: string; username?: string; fullName?: string; reason?: string }) => void;
  onUnbanUser: (target: { id?: string; telegramId?: string; username?: string }) => void;
  onAddProduct: (product: Omit<ProductItem, 'id'>) => void;
  onDeleteProduct: (id: string) => void;
  onUpdateUserProfile: (updated: Partial<UserProfile>) => void;
  onChangeOwnerPassword?: (params: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => ChangePasswordResult;
  onExportBackup: () => string;
  onImportBackup: (rawJson: string) => boolean;
  onOpenGlassTuner?: () => void;
  onLogoutOwner: () => void;
}

const ACCENT_TEXT_CLASS: Record<StatAccent, string> = {
  emerald: 'text-emerald-400',
  cyan: 'text-cyan-300',
  indigo: 'text-indigo-300',
  amber: 'text-amber-300',
  rose: 'text-rose-300',
};

const ACCENT_DOT_CLASS: Record<StatAccent, string> = {
  emerald: 'bg-emerald-400',
  cyan: 'bg-cyan-400',
  indigo: 'bg-indigo-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
};

const ACCENT_OPTIONS: StatAccent[] = ['emerald', 'cyan', 'indigo', 'amber', 'rose'];

export function OwnerDashboard({
  products,
  orders,
  topupRequests,
  stats,
  userProfile,
  userWallets = [],
  coinLedger = [],
  lang = 'my',
  onChangeLanguage,
  onClose,
  onUpdateStatus,
  onApproveTopup,
  onRejectTopup,
  onAdjustCoins,
  onBanUser,
  onUnbanUser,
  onAddProduct,
  onDeleteProduct,
  onUpdateUserProfile,
  onChangeOwnerPassword,
  onExportBackup,
  onImportBackup,
  onOpenGlassTuner,
  onLogoutOwner,
}: OwnerDashboardProps) {
  const t = getTranslations(lang);
  const [activeTab, setActiveTab] = useState<
    'orders' | 'topups' | 'users' | 'products' | 'add' | 'settings'
  >('orders');
  const pendingTopupCount = countPendingTopups(topupRequests);
  const bannedUsers = userProfile.bannedUsers ?? [];
  const [manualCoinInput, setManualCoinInput] = useState('100');
  const [coinTargetTgId, setCoinTargetTgId] = useState(userProfile.telegramId || '');
  const [coinTargetUsername, setCoinTargetUsername] = useState(userProfile.username || '');
  const [banTgIdInput, setBanTgIdInput] = useState('');
  const [banUsernameInput, setBanUsernameInput] = useState('');
  const [banReasonInput, setBanReasonInput] = useState('');
  const [copiedBotUrl, setCopiedBotUrl] = useState(false);
  const [dbFeedback, setDbFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [currentPwInput, setCurrentPwInput] = useState('');
  const [newPwInput, setNewPwInput] = useState('');
  const [confirmPwInput, setConfirmPwInput] = useState('');
  const [pwFeedback, setPwFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Effective stats bar items, store categories, payment accounts & coin packages
  const statsItems = getEffectiveOwnerStats(userProfile.ownerStatsItems);
  const categoryItems = getEffectiveStoreCategories(userProfile.storeCategories);
  const paymentAccounts = getEffectivePaymentAccounts(userProfile.paymentAccounts);
  const coinPackages = getEffectiveCoinPackages(userProfile.coinPackages);

  const knownUsers = useMemo(() => {
    const map = new Map<
      string,
      {
        telegramId: string;
        username: string;
        fullName: string;
        orderCount: number;
        balanceCoins: number;
      }
    >();

    const lookupBalance = (id: string, uname: string): number | undefined => {
      const cleanId = id.trim();
      const cleanUser = uname.replace(/^@+/, '').trim().toLowerCase();
      const matched = userWallets.find(
        (w) =>
          (cleanId && w.telegramId === cleanId) ||
          (cleanUser && w.username.replace(/^@+/, '').trim().toLowerCase() === cleanUser)
      );
      return matched ? matched.balanceCoins : undefined;
    };

    const addEntry = (
      id: string,
      uname: string,
      name: string,
      incrementOrder: boolean,
      explicitCoins?: number
    ) => {
      const cleanId = (id ?? '').trim();
      const cleanUser = (uname ?? '').replace(/^@+/, '').trim();
      if (!cleanId && !cleanUser) return;
      const key = cleanId ? `id:${cleanId}` : `u:${cleanUser.toLowerCase()}`;
      const resolvedBalance =
        explicitCoins !== undefined ? explicitCoins : lookupBalance(cleanId, cleanUser) ?? 0;

      const existing = map.get(key);
      if (existing) {
        if (incrementOrder) existing.orderCount += 1;
        if (!existing.fullName && name) existing.fullName = name;
        if (!existing.username && cleanUser) existing.username = cleanUser;
        if (explicitCoins !== undefined) existing.balanceCoins = explicitCoins;
      } else {
        map.set(key, {
          telegramId: cleanId,
          username: cleanUser || cleanId,
          fullName: (name ?? '').trim() || cleanUser || 'Telegram User',
          orderCount: incrementOrder ? 1 : 0,
          balanceCoins: resolvedBalance,
        });
      }
    };

    for (const w of userWallets) {
      if (w.userKey === 'guest' && !w.telegramId && !w.username) continue;
      addEntry(w.telegramId, w.username, w.fullName, false, w.balanceCoins);
    }
    if (userProfile.telegramId || userProfile.username) {
      addEntry(
        userProfile.telegramId,
        userProfile.username,
        userProfile.fullName,
        false,
        userProfile.balanceCoins
      );
    }
    for (const ord of orders) {
      addEntry(ord.buyerTelegramId, ord.buyerTelegramUsername, ord.buyerTelegramUsername, true);
    }
    for (const req of topupRequests) {
      addEntry(req.buyerTelegramId, req.buyerTelegramUsername, req.buyerFullName, true);
    }
    return Array.from(map.values());
  }, [orders, topupRequests, userProfile.balanceCoins, userProfile.fullName, userProfile.telegramId, userProfile.username, userWallets]);

  // New product form state
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [priceMmk, setPriceMmk] = useState('3500');
  const [priceTon] = useState('2.5');
  const [category, setCategory] = useState<ProductItem['category']>('telegram');
  const [badge, setBadge] = useState('');
  const [description, setDescription] = useState('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Settings state (Shop name, logo emoji, support channel & group links, wallpaper)
  const [supportLinkInput, setSupportLinkInput] = useState(
    userProfile.supportLink || 'https://t.me/myanmar_telegram_store'
  );
  const [supportGroupLinkInput, setSupportGroupLinkInput] = useState(
    userProfile.supportGroupLink || ''
  );
  const [storeNameInput, setStoreNameInput] = useState(
    userProfile.storeName || 'မြန်မာ Telegram စတိုး'
  );
  const [storeLogoEmojiInput, setStoreLogoEmojiInput] = useState(
    userProfile.storeLogoEmoji || '💎'
  );
  const [storeLogoUrlInput, setStoreLogoUrlInput] = useState(
    userProfile.storeLogoImageUrl && !userProfile.storeLogoImageUrl.startsWith('data:')
      ? userProfile.storeLogoImageUrl
      : ''
  );
  const [uploadedLogo, setUploadedLogo] = useState(
    userProfile.storeLogoImageUrl && userProfile.storeLogoImageUrl.startsWith('data:')
      ? userProfile.storeLogoImageUrl
      : ''
  );
  const [logoError, setLogoError] = useState<string | null>(null);
  const [wallpaperPreset, setWallpaperPreset] = useState<WallpaperPreset>(
    userProfile.wallpaperPreset || 'aurora'
  );
  const [wallpaperUrlInput, setWallpaperUrlInput] = useState(
    userProfile.wallpaperImageUrl && !userProfile.wallpaperImageUrl.startsWith('data:')
      ? userProfile.wallpaperImageUrl
      : ''
  );
  const [uploadedWallpaper, setUploadedWallpaper] = useState(
    userProfile.wallpaperImageUrl && userProfile.wallpaperImageUrl.startsWith('data:')
      ? userProfile.wallpaperImageUrl
      : ''
  );
  const [wallpaperError, setWallpaperError] = useState<string | null>(null);

  // Login Page Background state
  const [loginBgPreset, setLoginBgPreset] = useState<WallpaperPreset>(
    userProfile.loginBgPreset || 'aurora'
  );
  const [loginBgUrlInput, setLoginBgUrlInput] = useState(
    userProfile.loginBgImageUrl && !userProfile.loginBgImageUrl.startsWith('data:')
      ? userProfile.loginBgImageUrl
      : ''
  );
  const [uploadedLoginBg, setUploadedLoginBg] = useState(
    userProfile.loginBgImageUrl && userProfile.loginBgImageUrl.startsWith('data:')
      ? userProfile.loginBgImageUrl
      : ''
  );
  const [loginBgError, setLoginBgError] = useState<string | null>(null);

  // New Top Stat item draft inputs
  const [newStatMy, setNewStatMy] = useState('');
  const [newStatEn, setNewStatEn] = useState('');
  const [newStatVal, setNewStatVal] = useState('');
  const [newStatAccent, setNewStatAccent] = useState<StatAccent>('cyan');

  // New Category item draft inputs
  const [newCatMy, setNewCatMy] = useState('');
  const [newCatEn, setNewCatEn] = useState('');

  // New Payment Account draft inputs
  const [newPayProvider, setNewPayProvider] = useState('');
  const [newPayNumber, setNewPayNumber] = useState('');
  const [newPayHolder, setNewPayHolder] = useState('');

  // New Coin Package draft inputs
  const [newPkgCoins, setNewPkgCoins] = useState('');
  const [newPkgKyat, setNewPkgKyat] = useState('');
  const [newPkgBonus, setNewPkgBonus] = useState('');

  const handleUpdateStatItem = (id: string, patch: Partial<TopStatItem>) => {
    const updated = statsItems.map((item) => (item.id === id ? { ...item, ...patch } : item));
    onUpdateUserProfile({ ownerStatsItems: updated });
  };

  const handleAddStatItem = () => {
    if (!newStatMy.trim() && !newStatEn.trim()) return;
    const newItem: TopStatItem = {
      id: `stat-${Date.now().toString(36)}`,
      labelMy: newStatMy.trim() || newStatEn.trim(),
      labelEn: newStatEn.trim() || newStatMy.trim(),
      value: newStatVal.trim() || '0',
      accent: newStatAccent,
    };
    onUpdateUserProfile({ ownerStatsItems: [...statsItems, newItem] });
    setNewStatMy('');
    setNewStatEn('');
    setNewStatVal('');
  };

  const handleDeleteStatItem = (id: string) => {
    const next = statsItems.filter((item) => item.id !== id);
    if (next.length === 0) return;
    onUpdateUserProfile({ ownerStatsItems: next });
  };

  const handleResetStats = () => {
    onUpdateUserProfile({ ownerStatsItems: DEFAULT_OWNER_STATS_ITEMS });
  };

  const handleUpdateCategoryItem = (id: string, patch: Partial<StoreCategoryItem>) => {
    const updated = categoryItems.map((cat) => (cat.id === id ? { ...cat, ...patch } : cat));
    onUpdateUserProfile({ storeCategories: updated });
  };

  const handleAddCategoryItem = () => {
    if (!newCatMy.trim() && !newCatEn.trim()) return;
    const baseSlug = normalizeCategorySlug(newCatEn || newCatMy);
    const uniqueId = categoryItems.some((c) => c.id === baseSlug)
      ? `${baseSlug}-${Date.now().toString(36)}`
      : baseSlug;
    const newCat: StoreCategoryItem = {
      id: uniqueId,
      labelMy: newCatMy.trim() || newCatEn.trim(),
      labelEn: newCatEn.trim() || newCatMy.trim(),
      isBuiltin: false,
    };
    onUpdateUserProfile({ storeCategories: [...categoryItems, newCat] });
    setNewCatMy('');
    setNewCatEn('');
  };

  const handleDeleteCategoryItem = (id: string) => {
    const next = categoryItems.filter((cat) => cat.id !== id || cat.id === 'all');
    onUpdateUserProfile({ storeCategories: next });
  };

  const handleResetCategories = () => {
    onUpdateUserProfile({ storeCategories: DEFAULT_STORE_CATEGORIES });
  };

  const handleUpdatePaymentAccount = (id: string, patch: Partial<PaymentAccountItem>) => {
    const updated = paymentAccounts.map((acc) => (acc.id === id ? { ...acc, ...patch } : acc));
    onUpdateUserProfile({ paymentAccounts: updated });
  };

  const handleAddPaymentAccount = () => {
    const providerName = newPayProvider.trim();
    const accountNumber = newPayNumber.trim();
    const accountName = newPayHolder.trim();
    if (!providerName || !accountNumber) return;
    const slug = normalizeCategorySlug(providerName);
    const uniqueId = paymentAccounts.some((acc) => acc.id === slug)
      ? `${slug}-${Date.now().toString(36)}`
      : slug;
    const nextItem: PaymentAccountItem = {
      id: uniqueId,
      providerName,
      accountNumber,
      accountName,
    };
    onUpdateUserProfile({ paymentAccounts: [...paymentAccounts, nextItem] });
    setNewPayProvider('');
    setNewPayNumber('');
    setNewPayHolder('');
  };

  const handleDeletePaymentAccount = (id: string) => {
    const next = paymentAccounts.filter((acc) => acc.id !== id);
    if (next.length === 0) return;
    onUpdateUserProfile({ paymentAccounts: next });
  };

  const handleResetPaymentAccounts = () => {
    onUpdateUserProfile({ paymentAccounts: DEFAULT_PAYMENT_ACCOUNTS });
  };

  const handleUpdateCoinPackage = (id: string, patch: Partial<CoinTopupPackage>) => {
    const updated = coinPackages.map((pkg) => (pkg.id === id ? { ...pkg, ...patch } : pkg));
    onUpdateUserProfile({ coinPackages: updated });
  };

  const handleAddCoinPackage = () => {
    const coins = Math.round(Number(newPkgCoins));
    const priceKyat = Math.round(Number(newPkgKyat));
    if (!Number.isFinite(coins) || coins <= 0 || !Number.isFinite(priceKyat) || priceKyat <= 0) {
      return;
    }
    const nextPkg: CoinTopupPackage = {
      id: `pkg-${Date.now().toString(36)}`,
      coins,
      priceKyat,
      bonus: newPkgBonus.trim() || undefined,
    };
    onUpdateUserProfile({ coinPackages: [...coinPackages, nextPkg] });
    setNewPkgCoins('');
    setNewPkgKyat('');
    setNewPkgBonus('');
  };

  const handleDeleteCoinPackage = (id: string) => {
    const next = coinPackages.filter((pkg) => pkg.id !== id);
    if (next.length === 0) return;
    onUpdateUserProfile({ coinPackages: next });
  };

  const handleResetCoinPackages = () => {
    onUpdateUserProfile({ coinPackages: COIN_PACKAGES });
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onAddProduct({
      name,
      subtitle: subtitle || 'Official Telegram Asset',
      priceUsd: coinsToEstimatedUsd(Math.max(1, mmkToCoins(Math.round(parseFloat(priceMmk) || COIN_MMK_RATE_VALUE)))),
      priceMmk: Math.max(0, Math.round(parseFloat(priceMmk) || COIN_MMK_RATE_VALUE)),
      priceTon: parseFloat(priceTon) || 2,
      priceCoins: Math.max(1, mmkToCoins(Math.round(parseFloat(priceMmk) || COIN_MMK_RATE_VALUE))),
      category,
      badge: badge.trim() || undefined,
      popular: false,
      imageKeyword: 'telegram_custom_digital_asset',
      description: description || 'High quality digital item delivered instantly via Telegram.',
      features: ['Instant delivery', 'Official guarantee', '24/7 Support'],
    });

    setName('');
    setSubtitle('');
    setBadge('');
    setDescription('');
    setSuccessMsg(t.ownerAddSuccess);
    setTimeout(() => setSuccessMsg(null), 3000);
    setActiveTab('products');
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);
    try {
      const compressed = await compressImageFile(file, 360, 0.85);
      setUploadedLogo(compressed);
      setStoreLogoUrlInput('');
      onUpdateUserProfile({ storeLogoImageUrl: compressed });
    } catch {
      setLogoError(
        lang === 'en'
          ? 'Could not load logo image. Please pick a JPG / PNG / WebP photo.'
          : 'လိုဂိုပုံ ဖွင့်၍မရပါ။ JPG / PNG / WebP ပုံတစ်ခု ရွေးပါ။'
      );
    }
  };

  const handleWallpaperFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setWallpaperError(null);
    try {
      const compressed = await compressImageFile(file, 1080, 0.78);
      setUploadedWallpaper(compressed);
      setWallpaperUrlInput('');
      setWallpaperPreset('custom');
      onUpdateUserProfile({
        wallpaperPreset: 'custom',
        wallpaperImageUrl: compressed,
      });
    } catch {
      setWallpaperError(
        lang === 'en'
          ? 'Could not load image. Please choose a JPG / PNG / WebP photo.'
          : 'ပုံကို ဖွင့်၍မရပါ။ ဓာတ်ပုံဖိုင် (JPG / PNG / WebP) တစ်ခု ရွေးချယ်ပါ။'
      );
    }
  };

  const handleLoginBgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoginBgError(null);
    try {
      const compressed = await compressImageFile(file, 1080, 0.78);
      setUploadedLoginBg(compressed);
      setLoginBgUrlInput('');
      setLoginBgPreset('custom');
      onUpdateUserProfile({
        loginBgPreset: 'custom',
        loginBgImageUrl: compressed,
      });
    } catch {
      setLoginBgError(
        lang === 'en'
          ? 'Could not load image. Please choose a JPG / PNG / WebP photo.'
          : 'ပုံကို ဖွင့်၍မရပါ။ ဓာတ်ပုံဖိုင် (JPG / PNG / WebP) တစ်ခု ရွေးချယ်ပါ။'
      );
    }
  };

  const selectedCoinWallet = useMemo(() => {
    const cleanId = coinTargetTgId.trim();
    const cleanUser = coinTargetUsername.replace(/^@+/, '').trim().toLowerCase();
    if (!cleanId && !cleanUser) {
      return {
        telegramId: userProfile.telegramId,
        username: userProfile.username,
        fullName: userProfile.fullName,
        balanceCoins: userProfile.balanceCoins,
      };
    }
    const found = knownUsers.find(
      (u) =>
        (cleanId && u.telegramId === cleanId) ||
        (cleanUser && u.username.toLowerCase() === cleanUser)
    );
    if (found) return found;
    return {
      telegramId: cleanId,
      username: cleanUser || cleanId,
      fullName: cleanUser || cleanId,
      balanceCoins: 0,
    };
  }, [coinTargetTgId, coinTargetUsername, knownUsers, userProfile.balanceCoins, userProfile.fullName, userProfile.telegramId, userProfile.username]);

  const handleManualCoinAdjust = (sign: 1 | -1) => {
    const amount = Math.abs(Math.round(Number(manualCoinInput) || 0));
    if (amount <= 0) return;
    const targetPayload =
      coinTargetTgId.trim() || coinTargetUsername.trim()
        ? {
            telegramId: coinTargetTgId.trim(),
            username: coinTargetUsername.replace(/^@+/, '').trim(),
            fullName: selectedCoinWallet.fullName,
          }
        : undefined;
    onAdjustCoins(sign * amount, targetPayload);
    const targetDisplay = selectedCoinWallet.username || selectedCoinWallet.telegramId || 'User';
    setSuccessMsg(
      lang === 'en'
        ? `Updated @${targetDisplay} by ${sign > 0 ? '+' : '-'}${amount} Coins.`
        : `@${targetDisplay} ၏ Coin လက်ကျန်ကို ${sign > 0 ? '+' : '-'}${amount} Coins ပြင်ဆင်ပြီးပါပြီ။`
    );
    setTimeout(() => setSuccessMsg(null), 2500);
  };

  const miniAppUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-mini-app-url.example';
  const isPrivatePreviewUrl =
    miniAppUrl.includes('ais-dev-') ||
    miniAppUrl.includes('localhost') ||
    miniAppUrl.includes('127.0.0.1') ||
    !miniAppUrl.startsWith('https://');

  const handleCopyBotUrl = () => {
    try {
      navigator.clipboard?.writeText(miniAppUrl);
      setCopiedBotUrl(true);
      setTimeout(() => setCopiedBotUrl(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tg-store-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = typeof reader.result === 'string' ? onImportBackup(reader.result) : false;
      setDbFeedback({
        ok,
        msg: ok ? t.ownerSettingsDbImported : t.ownerSettingsDbInvalid,
      });
      setTimeout(() => setDbFeedback(null), 3500);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleChangeOwnerPassword = () => {
    if (!onChangeOwnerPassword) return;
    const res = onChangeOwnerPassword({
      currentPassword: currentPwInput,
      newPassword: newPwInput,
      confirmPassword: confirmPwInput,
    });
    if (res.ok) {
      setCurrentPwInput('');
      setNewPwInput('');
      setConfirmPwInput('');
      setPwFeedback({
        ok: true,
        msg:
          lang === 'en'
            ? 'Owner Password updated successfully.'
            : 'Owner Password အသစ် ပြောင်းလဲသိမ်းဆည်းပြီးပါပြီ။',
      });
    } else if (res.error === 'WRONG_CURRENT') {
      setPwFeedback({
        ok: false,
        msg:
          lang === 'en'
            ? 'Current Owner Password is incorrect.'
            : 'လက်ရှိ Owner Password မမှန်ကန်ပါ။',
      });
    } else if (res.error === 'TOO_SHORT') {
      setPwFeedback({
        ok: false,
        msg:
          lang === 'en'
            ? 'New password must be 4–32 characters.'
            : 'Password အသစ်သည် အနည်းဆုံး ၄ လုံးမှ ၃၂ လုံးအတွင်း ရှိရပါမည်။',
      });
    } else {
      setPwFeedback({
        ok: false,
        msg:
          lang === 'en'
            ? 'New passwords do not match.'
            : 'Password အသစ် ၂ ခု တူညီမှုမရှိပါ။',
      });
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = wallpaperUrlInput.trim();
    const finalCustomImage =
      wallpaperPreset === 'custom'
        ? trimmedUrl || uploadedWallpaper
        : trimmedUrl || uploadedWallpaper;
    const finalPreset: WallpaperPreset =
      wallpaperPreset === 'custom' && !finalCustomImage ? 'aurora' : wallpaperPreset;

    const trimmedLoginUrl = loginBgUrlInput.trim();
    const finalLoginImage =
      loginBgPreset === 'custom'
        ? trimmedLoginUrl || uploadedLoginBg
        : trimmedLoginUrl || uploadedLoginBg;
    const finalLoginPreset: WallpaperPreset =
      loginBgPreset === 'custom' && !finalLoginImage ? 'aurora' : loginBgPreset;

    const trimmedLogoUrl = storeLogoUrlInput.trim();
    const finalLogoImage = trimmedLogoUrl || uploadedLogo;

    const normalizedChannel = normalizeSupportLink(supportLinkInput);
    const normalizedGroup = normalizeSupportLink(supportGroupLinkInput);

    onUpdateUserProfile({
      supportLink: normalizedChannel,
      supportGroupLink: normalizedGroup,
      storeName: storeNameInput.trim() || 'မြန်မာ Telegram စတိုး',
      storeLogoEmoji: storeLogoEmojiInput.trim() || '💎',
      storeLogoImageUrl: finalLogoImage,
      wallpaperPreset: finalPreset,
      wallpaperImageUrl: finalCustomImage,
      loginBgPreset: finalLoginPreset,
      loginBgImageUrl: finalLoginImage,
    });
    setSuccessMsg(t.ownerSettingsSavedMsg);
    setTimeout(() => setSuccessMsg(null), 3000);
  };

  const selectableCategories = categoryItems.filter((c) => c.id !== 'all');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label={t.closeAria}
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-md cursor-pointer"
      />

      <div className="relative z-10 w-full max-w-4xl rounded-3xl clear-glass-sheet p-5 sm:p-6 text-slate-100 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4 shrink-0">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500 to-indigo-600 text-white font-bold shadow-lg shadow-amber-500/25">
              👑
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base sm:text-lg font-bold tracking-tight text-white">
                {t.ownerDashTitle}
              </h2>
              <p className="truncate text-xs text-slate-400">{t.ownerDashSub}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {onChangeLanguage && (
              <button
                type="button"
                onClick={() => onChangeLanguage(lang === 'my' ? 'en' : 'my')}
                className="rounded-2xl clear-glass-control px-3 py-2 text-xs font-bold text-cyan-200 hover:text-white cursor-pointer active:scale-95"
              >
                {lang === 'my' ? 'ENG' : 'MY'}
              </button>
            )}
            <button
              type="button"
              data-testid="owner-logout-btn"
              onClick={onLogoutOwner}
              aria-label={t.ownerLogoutBtn}
              title={t.ownerLogoutBtn}
              className="inline-flex items-center gap-1.5 rounded-2xl clear-glass-control px-2.5 sm:px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer transition-all active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.ownerLogoutBtn}</span>
            </button>
            <button
              type="button"
              data-testid="owner-close-btn"
              onClick={onClose}
              aria-label={t.closeAria}
              className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Dynamic Owner-Editable Top Stats Bar */}
        <div
          data-testid="owner-stats-bar"
          className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-4 shrink-0 max-h-[168px] overflow-y-auto pr-0.5"
        >
          {statsItems.map((item) => (
            <div key={item.id} className="rounded-2xl clear-glass-card p-3.5">
              <p className="truncate text-xs text-slate-400">
                {resolveLocalizedLabel(lang, item.labelMy, item.labelEn)}
              </p>
              <p
                className={`mt-1 truncate font-mono text-lg sm:text-xl font-bold tabular-nums ${
                  ACCENT_TEXT_CLASS[item.accent] ?? 'text-cyan-300'
                }`}
              >
                {resolveOwnerStatValue(item, stats, products.length)}
              </p>
            </div>
          ))}
        </div>

        {/* Navigation tabs */}
        <div className="flex gap-2 border-b border-white/10 pb-3 shrink-0 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
              activeTab === 'orders'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25 font-bold'
                : 'clear-glass-control text-slate-300 hover:text-white'
            }`}
          >
            📦 {t.ownerTabOrders} ({orders.length})
          </button>
          <button
            type="button"
            data-testid="owner-tab-topups"
            onClick={() => setActiveTab('topups')}
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
              activeTab === 'topups'
                ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/25 font-bold'
                : 'clear-glass-control text-amber-200 hover:text-white'
            }`}
          >
            💰 {t.ownerTabTopups} ({pendingTopupCount})
          </button>
          <button
            type="button"
            data-testid="owner-tab-users"
            onClick={() => setActiveTab('users')}
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
              activeTab === 'users'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25 font-bold'
                : 'clear-glass-control text-rose-200 hover:text-white'
            }`}
          >
            🚫 {lang === 'en' ? 'Users / Ban' : 'အသုံးပြုသူ / Ban'} ({bannedUsers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
              activeTab === 'products'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25 font-bold'
                : 'clear-glass-control text-slate-300 hover:text-white'
            }`}
          >
            🏷️ {t.ownerTabProducts} ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
              activeTab === 'add'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25 font-bold'
                : 'clear-glass-control text-slate-300 hover:text-white'
            }`}
          >
            ➕ {t.ownerTabAdd}
          </button>
          <button
            type="button"
            data-testid="owner-tab-settings"
            onClick={() => setActiveTab('settings')}
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25 font-bold'
                : 'clear-glass-control text-slate-300 hover:text-white'
            }`}
          >
            ⚙️ {t.ownerTabSettings}
          </button>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4">
          {successMsg && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/40 p-3 text-xs text-emerald-300 flex items-center gap-2 backdrop-blur-md">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-3">
              {orders.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">{t.ownerOrdersEmpty}</p>
              ) : (
                orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-3xl clear-glass-card p-4 transition-all"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-300">{ord.orderNumber}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                            ord.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : ord.status === 'pending'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {ord.status === 'completed' ? t.statusCompleted : t.statusPending}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-white">{ord.productName}</p>
                      <p className="text-xs text-slate-400">
                        {t.ownerBuyerLabel}{' '}
                        <span className="text-cyan-300">@{ord.buyerTelegramUsername}</span> ·{' '}
                        {t.ownerRecipientLabel}{' '}
                        <span className="text-white font-mono">{ord.targetUsernameOrNumber}</span>
                      </p>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="text-left sm:text-right">
                        <p className="font-mono text-sm font-bold text-amber-300">{ord.amountCoins} Coins</p>
                        <p className="font-mono text-xs text-slate-400">{formatMmk(getOrderMmk(ord))}</p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {ord.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(ord.id, 'completed', 'Approved & Delivered')}
                            className="rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 cursor-pointer active:scale-95"
                          >
                            {t.ownerApproveBtn}
                          </button>
                        )}
                        {ord.status !== 'pending' && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(ord.id, 'pending', 'Marked Pending')}
                            className="rounded-xl clear-glass-control px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer active:scale-95"
                          >
                            {t.ownerMarkPendingBtn}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'topups' && (
            <div className="space-y-4">
              {/* Manual Coin Adjust Tool (Strictly Per-User Target) */}
              <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.08] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-amber-200">
                    <Coins className="h-4 w-4 text-amber-300" />
                    {t.ownerManualCoinTitle}
                  </span>
                  <span className="font-mono text-xs font-bold text-white" data-testid="coin-target-balance">
                    @{selectedCoinWallet.username || selectedCoinWallet.telegramId || 'user'}:{' '}
                    {selectedCoinWallet.balanceCoins} Coins
                  </span>
                </div>

                {/* User Picker + Direct Telegram ID / Username Input */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    data-testid="coin-target-select"
                    value={
                      knownUsers.find(
                        (u) =>
                          (coinTargetTgId && u.telegramId === coinTargetTgId) ||
                          (coinTargetUsername &&
                            u.username.toLowerCase() === coinTargetUsername.replace(/^@+/, '').toLowerCase())
                      )?.telegramId ||
                      coinTargetUsername ||
                      ''
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      const picked = knownUsers.find(
                        (u) => u.telegramId === val || u.username === val
                      );
                      if (picked) {
                        setCoinTargetTgId(picked.telegramId);
                        setCoinTargetUsername(picked.username);
                      }
                    }}
                    className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                  >
                    <option value="">
                      {lang === 'en' ? 'Select User...' : 'User ရွေးချယ်ရန်...'}
                    </option>
                    {knownUsers.map((usr) => (
                      <option
                        key={`opt:${usr.telegramId}:${usr.username}`}
                        value={usr.telegramId || usr.username}
                      >
                        @{usr.username} ({usr.balanceCoins} Coins)
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    data-testid="coin-target-id-input"
                    value={coinTargetTgId}
                    onChange={(e) => setCoinTargetTgId(e.target.value)}
                    placeholder="Telegram ID (e.g. 98471022)"
                    className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    data-testid="coin-target-username-input"
                    value={coinTargetUsername}
                    onChange={(e) => setCoinTargetUsername(e.target.value)}
                    placeholder="@username"
                    className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={manualCoinInput}
                    onChange={(e) => setManualCoinInput(e.target.value)}
                    placeholder={t.ownerManualCoinAmountPh}
                    className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 font-mono text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="manual-coin-add-btn"
                    onClick={() => handleManualCoinAdjust(1)}
                    className="rounded-xl bg-emerald-500/25 px-3.5 py-2 text-xs font-bold text-emerald-200 border border-emerald-500/30 hover:bg-emerald-500/35 cursor-pointer active:scale-95"
                  >
                    {t.ownerManualCoinAddBtn}
                  </button>
                  <button
                    type="button"
                    data-testid="manual-coin-sub-btn"
                    onClick={() => handleManualCoinAdjust(-1)}
                    className="rounded-xl bg-rose-500/20 px-3.5 py-2 text-xs font-bold text-rose-200 border border-rose-500/30 hover:bg-rose-500/30 cursor-pointer active:scale-95"
                  >
                    {t.ownerManualCoinSubBtn}
                  </button>
                </div>
              </div>

              {/* Owner-Editable Payment Accounts (KBZ Pay, Wave Pay, Custom) */}
              <div
                data-testid="owner-payment-accounts-card"
                className="space-y-3 rounded-2xl border border-amber-500/25 bg-amber-950/15 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-amber-200">
                    <Wallet className="h-4 w-4 text-amber-300" />
                    {t.ownerSettingsPaymentsTitle}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetPaymentAccounts}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {t.ownerSettingsStatsReset}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {paymentAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          data-testid={`payment-provider-${acc.id}`}
                          value={acc.providerName}
                          onChange={(e) =>
                            handleUpdatePaymentAccount(acc.id, { providerName: e.target.value })
                          }
                          placeholder={t.ownerSettingsPaymentsProviderPh}
                          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white focus:border-amber-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeletePaymentAccount(acc.id)}
                          disabled={paymentAccounts.length <= 1}
                          aria-label="Delete payment account"
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/20 disabled:opacity-30 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          data-testid={`payment-number-${acc.id}`}
                          value={acc.accountNumber}
                          onChange={(e) =>
                            handleUpdatePaymentAccount(acc.id, { accountNumber: e.target.value })
                          }
                          placeholder={t.ownerSettingsPaymentsNumberPh}
                          className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-amber-200 focus:border-amber-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          data-testid={`payment-holder-${acc.id}`}
                          value={acc.accountName}
                          onChange={(e) =>
                            handleUpdatePaymentAccount(acc.id, { accountName: e.target.value })
                          }
                          placeholder={t.ownerSettingsPaymentsHolderPh}
                          className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-dashed border-amber-400/30 bg-white/[0.02] p-2.5 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      data-testid="new-payment-provider"
                      value={newPayProvider}
                      onChange={(e) => setNewPayProvider(e.target.value)}
                      placeholder={t.ownerSettingsPaymentsProviderPh}
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      data-testid="new-payment-number"
                      value={newPayNumber}
                      onChange={(e) => setNewPayNumber(e.target.value)}
                      placeholder={t.ownerSettingsPaymentsNumberPh}
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      data-testid="new-payment-holder"
                      value={newPayHolder}
                      onChange={(e) => setNewPayHolder(e.target.value)}
                      placeholder={t.ownerSettingsPaymentsHolderPh}
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddPaymentAccount}
                      data-testid="add-payment-btn"
                      className="rounded-lg bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/35 cursor-pointer"
                    >
                      {t.ownerSettingsPaymentsAdd}
                    </button>
                  </div>
                </div>
              </div>

              {/* Owner-Editable Coin Package Pricing */}
              <div
                data-testid="owner-coin-packages-card"
                className="space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-950/15 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-emerald-200">
                    <Coins className="h-4 w-4 text-emerald-300" />
                    {lang === 'en'
                      ? 'Coin Prices & Packages (Edit / Add / Delete)'
                      : 'Coin စျေးနှုန်းနှင့် Package များ (ပြင် / ထည့် / ဖျက်ရန်)'}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetCoinPackages}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {t.ownerSettingsStatsReset}
                  </button>
                </div>

                <div className="space-y-2">
                  {coinPackages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
                          <label className="space-y-0.5">
                            <span className="block text-[10px] text-slate-400">Coins</span>
                            <input
                              type="number"
                              min={1}
                              data-testid={`coin-pkg-coins-${pkg.id}`}
                              value={pkg.coins}
                              onChange={(e) => {
                                const val = Math.max(1, Math.round(Number(e.target.value) || 0));
                                handleUpdateCoinPackage(pkg.id, { coins: val });
                              }}
                              className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-amber-200 focus:border-emerald-500 focus:outline-none"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="block text-[10px] text-slate-400">
                              {lang === 'en' ? 'Price (MMK)' : 'စျေးနှုန်း (ကျပ်)'}
                            </span>
                            <input
                              type="number"
                              min={1}
                              data-testid={`coin-pkg-price-${pkg.id}`}
                              value={pkg.priceKyat}
                              onChange={(e) => {
                                const val = Math.max(1, Math.round(Number(e.target.value) || 0));
                                handleUpdateCoinPackage(pkg.id, { priceKyat: val });
                              }}
                              className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-emerald-200 focus:border-emerald-500 focus:outline-none"
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCoinPackage(pkg.id)}
                          disabled={coinPackages.length <= 1}
                          aria-label="Delete coin package"
                          className="mt-4 rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/20 disabled:opacity-30 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={pkg.bonus || ''}
                        onChange={(e) =>
                          handleUpdateCoinPackage(pkg.id, { bonus: e.target.value || undefined })
                        }
                        placeholder={
                          lang === 'en'
                            ? 'Bonus label (optional, e.g. +10% Bonus)'
                            : 'ဘိုးနပ်စ် စာသား (ထည့်ချင်ရင် ထည့်ပါ၊ ဥပမာ ၁၀% ပိုရသည်)'
                        }
                        className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-cyan-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-dashed border-emerald-400/30 bg-white/[0.02] p-2.5 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={1}
                      data-testid="new-coin-pkg-coins"
                      value={newPkgCoins}
                      onChange={(e) => setNewPkgCoins(e.target.value)}
                      placeholder={lang === 'en' ? 'Coins (e.g. 500)' : 'Coin အရေအတွက်'}
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <input
                      type="number"
                      min={1}
                      data-testid="new-coin-pkg-price"
                      value={newPkgKyat}
                      onChange={(e) => setNewPkgKyat(e.target.value)}
                      placeholder={lang === 'en' ? 'Price MMK (e.g. 15000)' : 'စျေးနှုန်း (ကျပ်)'}
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      data-testid="new-coin-pkg-bonus"
                      value={newPkgBonus}
                      onChange={(e) => setNewPkgBonus(e.target.value)}
                      placeholder={lang === 'en' ? 'Bonus (optional)' : 'ဘိုးနပ်စ် (ရှိရင်)'}
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddCoinPackage}
                      data-testid="add-coin-pkg-btn"
                      className="rounded-lg bg-emerald-500/25 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/35 cursor-pointer"
                    >
                      {lang === 'en' ? '+ Add Coin Package' : '+ Coin Package ထည့်မည်'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Pending / Recent Topup Requests */}
              {topupRequests.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">{t.ownerTopupsEmpty}</p>
              ) : (
                <div className="space-y-3">
                  {topupRequests.map((req) => (
                    <div
                      key={req.id}
                      data-testid={`topup-row-${req.requestNumber}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-3xl clear-glass-card p-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-cyan-300">
                            {req.requestNumber}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              req.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : req.status === 'rejected'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {req.status === 'approved'
                              ? t.topupStatusApproved
                              : req.status === 'rejected'
                              ? t.topupStatusRejected
                              : t.topupStatusPending}
                          </span>
                          <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-slate-200 uppercase">
                            {req.provider}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-white">
                          {req.buyerFullName}{' '}
                          <span className="font-mono text-xs font-normal text-cyan-300">
                            @{req.buyerTelegramUsername}
                          </span>
                        </p>
                        <p className="font-mono text-xs text-slate-300">
                          Slip Ref: <span className="text-white">{req.transactionRef}</span> ·{' '}
                          {req.priceKyat.toLocaleString()} {t.topupCurrency}
                        </p>
                      </div>

                      <div className="flex flex-col w-full sm:w-auto sm:items-end gap-2.5 shrink-0 border-t border-white/10 pt-3 sm:border-t-0 sm:pt-0">
                        <p className="font-mono text-base font-bold text-amber-300 whitespace-nowrap">
                          +{req.coins} Coins
                        </p>
                        {req.status === 'pending' && (
                          <div className="flex w-full sm:w-auto items-center gap-2">
                            <button
                              type="button"
                              data-testid={`approve-topup-${req.requestNumber}`}
                              onClick={() => {
                                const ok = onApproveTopup(req.id);
                                if (ok) {
                                  setSuccessMsg(
                                    lang === 'en'
                                      ? `Approved ${req.requestNumber} (+${req.coins} Coins credited).`
                                      : `${req.requestNumber} အတည်ပြုပြီး (+${req.coins} Coins ထည့်ပြီးပါပြီ)။`
                                  );
                                  setTimeout(() => setSuccessMsg(null), 3000);
                                }
                              }}
                              className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500/25 px-3 py-2 text-xs font-bold text-emerald-200 border border-emerald-500/35 hover:bg-emerald-500/35 cursor-pointer active:scale-95"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>{t.ownerTopupApproveBtn}</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`reject-topup-${req.requestNumber}`}
                              onClick={() => onRejectTopup(req.id)}
                              className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-200 border border-rose-500/30 hover:bg-rose-500/30 cursor-pointer active:scale-95"
                            >
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>{t.ownerTopupRejectBtn}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'users' && (
            <div className="space-y-4" data-testid="owner-users-ban-panel">
              {/* Manual Ban Form */}
              <div className="rounded-2xl border border-rose-500/25 bg-rose-950/15 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-rose-200">
                    <ShieldAlert className="h-4 w-4 text-rose-400" />
                    {lang === 'en'
                      ? 'Ban a Telegram User (by ID or @username)'
                      : 'Telegram User ကို Ban မည် (ID သို့ @username ဖြင့်)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    data-testid="ban-tg-id-input"
                    value={banTgIdInput}
                    onChange={(e) => setBanTgIdInput(e.target.value)}
                    placeholder="Telegram ID (e.g. 98471022)"
                    className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    data-testid="ban-username-input"
                    value={banUsernameInput}
                    onChange={(e) => setBanUsernameInput(e.target.value)}
                    placeholder="@username"
                    className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    data-testid="ban-reason-input"
                    value={banReasonInput}
                    onChange={(e) => setBanReasonInput(e.target.value)}
                    placeholder={lang === 'en' ? 'Reason (optional)' : 'အကြောင်းပြချက် (ရှိရင်)'}
                    className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    data-testid="manual-ban-submit-btn"
                    onClick={() => {
                      if (!banTgIdInput.trim() && !banUsernameInput.trim()) return;
                      onBanUser({
                        telegramId: banTgIdInput.trim(),
                        username: banUsernameInput.trim(),
                        reason: banReasonInput.trim(),
                      });
                      setBanTgIdInput('');
                      setBanUsernameInput('');
                      setBanReasonInput('');
                      setSuccessMsg(
                        lang === 'en' ? 'User added to Ban list.' : 'User ကို Ban စာရင်းထဲ ထည့်ပြီးပါပြီ။'
                      );
                      setTimeout(() => setSuccessMsg(null), 2500);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/25 px-4 py-2 text-xs font-bold text-rose-200 border border-rose-500/35 hover:bg-rose-500/35 cursor-pointer active:scale-95"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>{lang === 'en' ? 'Ban User' : 'Ban လုပ်မည်'}</span>
                  </button>
                </div>
              </div>

              {/* Active Banned List with Unban action */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-2.5">
                <p className="flex items-center gap-2 text-xs font-bold text-white">
                  <Ban className="h-4 w-4 text-rose-400" />
                  <span>
                    {lang === 'en'
                      ? `Banned Users (${bannedUsers.length})`
                      : `Ban ထားသော User များ (${bannedUsers.length})`}
                  </span>
                </p>

                {bannedUsers.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    {lang === 'en' ? 'No users are currently banned.' : 'လက်ရှိ Ban ထားသော User မရှိသေးပါ။'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {bannedUsers.map((entry) => (
                      <div
                        key={entry.id}
                        data-testid={`banned-entry-${entry.username || entry.telegramId || entry.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-950/20 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-bold text-rose-200">
                            {entry.username ? `@${entry.username}` : ''}{' '}
                            {entry.telegramId ? `(${entry.telegramId})` : ''}
                          </p>
                          {entry.reason && (
                            <p className="truncate text-[11px] text-slate-300">{entry.reason}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid={`unban-entry-${entry.id}`}
                          onClick={() => onUnbanUser({ id: entry.id })}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500/25 px-3 py-1.5 text-xs font-bold text-emerald-200 border border-emerald-500/35 hover:bg-emerald-500/35 cursor-pointer active:scale-95"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>{lang === 'en' ? 'Unban' : 'Unban လုပ်မည်'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Known Store Users with 1-tap Ban/Unban */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-2.5">
                <p className="flex items-center gap-2 text-xs font-bold text-white">
                  <Users className="h-4 w-4 text-cyan-300" />
                  <span>
                    {lang === 'en'
                      ? `Store Users (${knownUsers.length})`
                      : `စတိုးအသုံးပြုသူများ (${knownUsers.length})`}
                  </span>
                </p>

                {knownUsers.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    {lang === 'en' ? 'No customer records yet.' : 'အသုံးပြုသူ မှတ်တမ်း မရှိသေးပါ။'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {knownUsers.map((usr) => {
                      const banMatch = isUserBanned(
                        { telegramId: usr.telegramId, username: usr.username },
                        bannedUsers
                      );
                      return (
                        <div
                          key={`${usr.telegramId}:${usr.username}`}
                          className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">
                              {usr.fullName}{' '}
                              <span className="font-mono font-normal text-cyan-300">
                                @{usr.username}
                              </span>
                            </p>
                            <p className="font-mono text-[10.5px] text-slate-400">
                              {usr.telegramId ? `ID: ${usr.telegramId} · ` : ''}
                              <span className="text-amber-300 font-bold">
                                {usr.balanceCoins} Coins
                              </span>{' '}
                              ·{' '}
                              {lang === 'en' ? `Orders: ${usr.orderCount}` : `အော်ဒါ: ${usr.orderCount}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onAdjustCoins(100, {
                                  telegramId: usr.telegramId,
                                  username: usr.username,
                                  fullName: usr.fullName,
                                })
                              }
                              className="rounded-xl bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 border border-amber-500/30 hover:bg-amber-500/30 cursor-pointer active:scale-95"
                            >
                              +100 🪙
                            </button>
                            {banMatch ? (
                              <button
                                type="button"
                                onClick={() => onUnbanUser({ id: banMatch.id })}
                                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500/25 px-3 py-1.5 text-xs font-bold text-emerald-200 border border-emerald-500/35 hover:bg-emerald-500/35 cursor-pointer active:scale-95"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>{lang === 'en' ? 'Unban' : 'Unban'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onBanUser({
                                    telegramId: usr.telegramId,
                                    username: usr.username,
                                    fullName: usr.fullName,
                                  })
                                }
                                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 border border-rose-500/30 hover:bg-rose-500/35 cursor-pointer active:scale-95"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                <span>{lang === 'en' ? 'Ban' : 'Ban'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Per-User Coin Ledger Audit Log */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-2.5">
                <p className="flex items-center gap-2 text-xs font-bold text-white">
                  <Database className="h-4 w-4 text-amber-300" />
                  <span>
                    {lang === 'en'
                      ? `Coin Database Ledger (${coinLedger.length})`
                      : `တစ်ဦးချင်း Coin မှတ်တမ်း Ledger (${coinLedger.length})`}
                  </span>
                </p>

                {coinLedger.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-400">
                    {lang === 'en' ? 'No coin transactions recorded yet.' : 'Coin အဝင်အထွက် မှတ်တမ်း မရှိသေးပါ။'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                    {coinLedger.slice(0, 30).map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-white">
                            @{tx.username || tx.telegramId}{' '}
                            <span className="text-slate-400">({tx.refId || tx.kind})</span>
                          </p>
                          <p className="truncate text-[10px] text-slate-400">
                            {tx.balanceBefore} → <span className="text-cyan-300">{tx.balanceAfter} Coins</span>
                            {tx.note ? ` · ${tx.note}` : ''}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-mono font-bold ${
                            tx.delta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} 🪙
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'products' && (
            <div className="space-y-3">
              {products.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-3xl clear-glass-card p-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-300 uppercase">
                        {item.category}
                      </span>
                      {item.badge && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-white truncate">{item.name}</p>
                    <p className="text-xs text-slate-400 truncate">{item.subtitle}</p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="font-mono text-sm font-bold text-amber-300">{item.priceCoins} Coins</p>
                      <p className="font-mono text-xs text-slate-400">{formatMmk(getProductMmk(item))}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteProduct(item.id)}
                      aria-label="Delete"
                      className="rounded-xl p-2 text-rose-400 hover:bg-rose-500/20 cursor-pointer active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'add' && (
            <form onSubmit={handleCreateProduct} className="space-y-4 max-w-xl mx-auto py-2">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">{t.ownerAddNameLabel}</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t.ownerAddNamePh}
                  className="w-full rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">{t.ownerAddPriceLabel}</label>
                  <input
                    type="number"
                    step="100"
                    min="0"
                    required
                    value={priceMmk}
                    onChange={(e) => setPriceMmk(e.target.value)}
                    placeholder="3500"
                    className="w-full rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                  <p className="text-[11px] font-mono text-amber-300/90">≈ {Math.max(1, mmkToCoins(parseFloat(priceMmk) || 0)).toLocaleString('en-US')} Coins ({COIN_MMK_RATE_COINS} Coins = {formatMmk(COIN_MMK_RATE_VALUE)})</p>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">{t.ownerAddCategoryLabel}</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  >
                    {selectableCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {resolveLocalizedLabel(lang, cat.labelMy, cat.labelEn)}
                      </option>
                    ))}
                    <option value="crypto">Crypto & Assets</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">{t.ownerAddBadgeLabel}</label>
                  <input
                    type="text"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    placeholder={t.ownerAddBadgePh}
                    className="w-full rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">{t.ownerAddSubLabel}</label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder={t.ownerAddSubPh}
                    className="w-full rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">{t.ownerAddDescLabel}</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t.ownerAddDescPh}
                  className="w-full rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 py-3.5 text-sm font-bold text-white shadow-lg active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Plus className="h-4 w-4" />
                <span>{t.ownerAddSubmitBtn}</span>
              </button>
            </form>
          )}

          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-4 max-w-xl mx-auto py-2">
              {/* Language Selector */}
              {onChangeLanguage && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <Globe className="h-4 w-4 text-cyan-300" />
                    {t.ownerSettingsLanguage}
                  </span>
                  <div className="inline-flex rounded-xl bg-slate-950/80 p-1 ring-1 ring-white/10">
                    <button
                      type="button"
                      onClick={() => onChangeLanguage('my')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                        lang === 'my' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      မြန်မာ
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLanguage('en')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                        lang === 'en' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      ENG
                    </button>
                  </div>
                </div>
              )}

              {/* Owner Password Change Card */}
              {onChangeOwnerPassword && (
                <div
                  data-testid="owner-password-card"
                  className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-950/15 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-bold text-amber-200">
                      <KeyRound className="h-4 w-4 text-amber-300" />
                      {lang === 'en'
                        ? 'Change Owner Password / PIN'
                        : 'Owner Password / PIN ပြောင်းလဲရန်'}
                    </span>
                    <Lock className="h-3.5 w-3.5 text-amber-300/80" />
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {lang === 'en'
                      ? 'Owner Dashboard is hidden from all users and unlocks only via 5 logo taps + this password.'
                      : 'Owner Dashboard သည် User များဘက်တွင် လုံးဝမပေါ်ဘဲ Logo ၅ ချက်နှိပ်ပြီး ဤ Password ဖြင့်သာ ဝင်ရောက်နိုင်ပါမည်။'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="password"
                      maxLength={32}
                      data-testid="owner-current-pw"
                      value={currentPwInput}
                      onChange={(e) => {
                        setCurrentPwInput(e.target.value);
                        setPwFeedback(null);
                      }}
                      placeholder={lang === 'en' ? 'Current Password' : 'လက်ရှိ Password'}
                      className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <input
                      type="password"
                      maxLength={32}
                      data-testid="owner-new-pw"
                      value={newPwInput}
                      onChange={(e) => {
                        setNewPwInput(e.target.value);
                        setPwFeedback(null);
                      }}
                      placeholder={lang === 'en' ? 'New Password (4+)' : 'Password အသစ် (၄+ လုံး)'}
                      className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <input
                      type="password"
                      maxLength={32}
                      data-testid="owner-confirm-pw"
                      value={confirmPwInput}
                      onChange={(e) => {
                        setConfirmPwInput(e.target.value);
                        setPwFeedback(null);
                      }}
                      placeholder={lang === 'en' ? 'Confirm New Password' : 'Password အသစ် ထပ်ရိုက်ပါ'}
                      className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {pwFeedback ? (
                      <p
                        data-testid="owner-pw-feedback"
                        className={`text-xs font-semibold ${
                          pwFeedback.ok ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {pwFeedback.msg}
                      </p>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {lang === 'en' ? 'Default PIN before change: 7777' : 'မူလ PIN: 7777'}
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="owner-save-pw-btn"
                      onClick={handleChangeOwnerPassword}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer active:scale-95"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>{lang === 'en' ? 'Update Password' : 'Password ပြောင်းမည်'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-white">{t.ownerSettingsShopName}</label>
                <input
                  type="text"
                  required
                  value={storeNameInput}
                  onChange={(e) => setStoreNameInput(e.target.value)}
                  placeholder="မြန်မာ Telegram စတိုး"
                  className="w-full rounded-2xl border border-white/10 bg-slate-900 px-4 py-3 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-white">
                    {lang === 'en' ? 'Shop Logo (Emoji or Image)' : 'စတိုးလိုဂို (Emoji သို့မဟုတ် ပုံ)'}
                  </label>
                  {(uploadedLogo || storeLogoUrlInput.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedLogo('');
                        setStoreLogoUrlInput('');
                        onUpdateUserProfile({ storeLogoImageUrl: '' });
                      }}
                      className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      {t.ownerSettingsRemoveImg}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <ShopLogo
                    emoji={storeLogoEmojiInput}
                    imageUrl={storeLogoUrlInput.trim() || uploadedLogo}
                    alt="Shop logo preview"
                    sizeClass="h-12 w-12"
                    emojiClass="text-2xl"
                    className="ring-1 ring-white/20"
                  />
                  <input
                    type="text"
                    maxLength={4}
                    required
                    value={storeLogoEmojiInput}
                    onChange={(e) => setStoreLogoEmojiInput(e.target.value)}
                    placeholder="💎"
                    aria-label={t.ownerSettingsLogo}
                    className="w-24 rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-center text-base text-white focus:border-cyan-500 focus:outline-none"
                  />
                  <label className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/25 bg-white/5 px-3 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-white/10 cursor-pointer transition-colors">
                    <Upload className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {lang === 'en' ? 'Upload Logo' : 'လိုဂိုပုံ တင်မည်'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      data-testid="owner-logo-upload"
                      onChange={handleLogoFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <input
                  type="url"
                  data-testid="owner-logo-url-input"
                  value={storeLogoUrlInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStoreLogoUrlInput(val);
                    if (val.trim().startsWith('http')) {
                      onUpdateUserProfile({ storeLogoImageUrl: val.trim() });
                    } else if (!val.trim() && !uploadedLogo) {
                      onUpdateUserProfile({ storeLogoImageUrl: '' });
                    }
                  }}
                  placeholder={
                    lang === 'en'
                      ? 'Or paste Logo Image URL (https://...)'
                      : 'သို့မဟုတ် လိုဂိုပုံ URL ထည့်ပါ (https://...)'
                  }
                  className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
                {logoError && <p className="text-[11px] text-rose-400">{logoError}</p>}
              </div>

              <div className="space-y-3 rounded-2xl border border-indigo-500/25 bg-indigo-950/15 p-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-white">
                    {lang === 'en' ? 'Telegram Channel / Support Link' : 'Telegram Channel / အကူအညီ လင့်ခ်'}
                  </label>
                  <input
                    type="text"
                    data-testid="owner-support-channel-input"
                    value={supportLinkInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSupportLinkInput(val);
                      const normalized = normalizeSupportLink(val);
                      if (normalized || !val.trim()) {
                        onUpdateUserProfile({ supportLink: normalized });
                      }
                    }}
                    placeholder="https://t.me/your_channel သို့ @your_channel"
                    className="w-full rounded-xl border border-white/10 bg-slate-900 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-white">
                    {lang === 'en' ? 'Telegram Group Link (Optional)' : 'Telegram Group လင့်ခ် (ထည့်ချင်ရင် ထည့်ပါ)'}
                  </label>
                  <input
                    type="text"
                    data-testid="owner-support-group-input"
                    value={supportGroupLinkInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSupportGroupLinkInput(val);
                      const normalized = normalizeSupportLink(val);
                      if (normalized || !val.trim()) {
                        onUpdateUserProfile({ supportGroupLink: normalized });
                      }
                    }}
                    placeholder="https://t.me/your_group သို့ @your_group"
                    className="w-full rounded-xl border border-white/10 bg-slate-900 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <p className="text-[10.5px] text-slate-400">
                  {lang === 'en'
                    ? 'Tapping Help in Profile auto-opens the link inside Telegram (if both Channel & Group are set, buyers get a 1-tap choice).'
                    : 'Profile ထဲက အကူအညီ ကိုနှိပ်ရင် Telegram ထဲမှာ တိုက်ရိုက် auto ဖွင့်ပေးပါမယ် (၂ ခုလုံးထည့်ထားရင် ၁ ချက်နှိပ်ရွေးချယ်လို့ရအောင် ပေါ်ပါမယ်)။'}
                </p>
              </div>

              {/* Owner-Editable Top Stats Bar Manager */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <TrendingUp className="h-4 w-4 text-emerald-300" />
                    {t.ownerSettingsStatsTitle}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetStats}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {t.ownerSettingsStatsReset}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {statsItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={item.labelMy}
                          onChange={(e) => handleUpdateStatItem(item.id, { labelMy: e.target.value })}
                          placeholder={t.ownerSettingsStatsPhMy}
                          className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={item.labelEn}
                          onChange={(e) => handleUpdateStatItem(item.id, { labelEn: e.target.value })}
                          placeholder={t.ownerSettingsStatsPhEn}
                          className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={item.value ?? ''}
                          onChange={(e) => handleUpdateStatItem(item.id, { value: e.target.value })}
                          placeholder={
                            item.builtinKey
                              ? t.ownerSettingsStatsPhVal
                              : 'Value (e.g. 120+)'
                          }
                          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                        />

                        <div className="flex shrink-0 items-center gap-1">
                          {ACCENT_OPTIONS.map((acc) => (
                            <button
                              key={acc}
                              type="button"
                              aria-label={acc}
                              onClick={() => handleUpdateStatItem(item.id, { accent: acc })}
                              className={`h-4 w-4 rounded-full cursor-pointer transition-transform ${
                                ACCENT_DOT_CLASS[acc]
                              } ${item.accent === acc ? 'ring-2 ring-white scale-110' : 'opacity-45 hover:opacity-80'}`}
                            />
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteStatItem(item.id)}
                          disabled={statsItems.length <= 1}
                          aria-label="Delete stat"
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/20 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add new Stat item row */}
                <div className="rounded-xl border border-dashed border-white/20 bg-white/[0.02] p-2.5 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newStatMy}
                      onChange={(e) => setNewStatMy(e.target.value)}
                      placeholder={t.ownerSettingsStatsPhMy}
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newStatEn}
                      onChange={(e) => setNewStatEn(e.target.value)}
                      placeholder={t.ownerSettingsStatsPhEn}
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newStatVal}
                      onChange={(e) => setNewStatVal(e.target.value)}
                      placeholder="Value (e.g. 24/7)"
                      className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {ACCENT_OPTIONS.map((acc) => (
                        <button
                          key={acc}
                          type="button"
                          aria-label={acc}
                          onClick={() => setNewStatAccent(acc)}
                          className={`h-4 w-4 rounded-full cursor-pointer ${ACCENT_DOT_CLASS[acc]} ${
                            newStatAccent === acc ? 'ring-2 ring-white scale-110' : 'opacity-45'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleAddStatItem}
                      data-testid="add-stat-btn"
                      className="rounded-lg bg-emerald-500/25 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/35 cursor-pointer"
                    >
                      {t.ownerSettingsStatsAdd}
                    </button>
                  </div>
                </div>
              </div>

              {/* Owner-Editable Storefront Category Bar Headings */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <Layers className="h-4 w-4 text-indigo-300" />
                    {t.ownerSettingsCatsTitle}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetCategories}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {t.ownerSettingsStatsReset}
                  </button>
                </div>

                <div className="space-y-2">
                  {categoryItems.map((cat) => (
                    <div key={cat.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={cat.labelMy}
                        onChange={(e) => handleUpdateCategoryItem(cat.id, { labelMy: e.target.value })}
                        placeholder={t.ownerSettingsCatsPhMy}
                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={cat.labelEn}
                        onChange={(e) => handleUpdateCategoryItem(cat.id, { labelEn: e.target.value })}
                        placeholder={t.ownerSettingsCatsPhEn}
                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                      />
                      {cat.id !== 'all' ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteCategoryItem(cat.id)}
                          aria-label="Delete category"
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/20 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <span className="w-6 shrink-0" />
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={newCatMy}
                    onChange={(e) => setNewCatMy(e.target.value)}
                    placeholder={t.ownerSettingsCatsPhMy}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newCatEn}
                    onChange={(e) => setNewCatEn(e.target.value)}
                    placeholder={t.ownerSettingsCatsPhEn}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategoryItem}
                    data-testid="add-cat-btn"
                    className="rounded-lg bg-indigo-500/25 px-3 py-1.5 text-xs font-bold text-indigo-200 hover:bg-indigo-500/35 cursor-pointer shrink-0"
                  >
                    {t.ownerSettingsCatsAdd}
                  </button>
                </div>
              </div>

              {/* App Wallpaper Customization */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <ImageIcon className="h-4 w-4 text-cyan-300" />
                    {t.ownerSettingsWallpaper}
                  </span>
                  {wallpaperPreset === 'custom' && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedWallpaper('');
                        setWallpaperUrlInput('');
                        setWallpaperPreset('aurora');
                        onUpdateUserProfile({ wallpaperPreset: 'aurora', wallpaperImageUrl: '' });
                      }}
                      className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      {t.ownerSettingsRemoveImg}
                    </button>
                  )}
                </div>

                {/* Preset Gradient Swatches */}
                <div className="grid grid-cols-5 gap-2">
                  {WALLPAPER_PRESETS.map((wp) => {
                    const selected = wallpaperPreset === wp.id;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => {
                          setWallpaperPreset(wp.id);
                          onUpdateUserProfile({ wallpaperPreset: wp.id });
                        }}
                        className={`group flex flex-col items-center gap-1 rounded-xl p-1 transition-transform active:scale-95 cursor-pointer ${
                          selected ? 'ring-2 ring-cyan-300 bg-white/10' : 'hover:bg-white/5'
                        }`}
                      >
                        <span
                          className="h-10 w-full rounded-lg shadow-inner"
                          style={{ background: wp.preview }}
                        />
                        <span className="text-[10px] font-medium text-slate-200">{wp.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Upload Custom Wallpaper from Phone */}
                <div className="space-y-2 pt-1">
                  <label className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/25 bg-white/5 py-3 text-xs font-semibold text-cyan-200 hover:bg-white/10 cursor-pointer transition-colors">
                    <Upload className="h-4 w-4" />
                    <span>{t.ownerSettingsUploadImg}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleWallpaperFileChange}
                      className="hidden"
                    />
                  </label>

                  {uploadedWallpaper && wallpaperPreset === 'custom' && (
                    <div className="relative overflow-hidden rounded-xl border border-white/15">
                      <img
                        src={uploadedWallpaper}
                        alt="Custom wallpaper preview"
                        className="h-24 w-full object-cover"
                      />
                    </div>
                  )}

                  <input
                    type="url"
                    value={wallpaperUrlInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWallpaperUrlInput(val);
                      if (val.trim().startsWith('http')) {
                        setWallpaperPreset('custom');
                        onUpdateUserProfile({
                          wallpaperPreset: 'custom',
                          wallpaperImageUrl: val.trim(),
                        });
                      }
                    }}
                    placeholder={t.ownerSettingsImgUrlPh}
                    className="w-full rounded-2xl border border-white/10 bg-slate-900 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />

                  {wallpaperError && <p className="text-[11px] text-rose-400">{wallpaperError}</p>}
                </div>
              </div>

              {/* Login Page Background Customization */}
              <div
                data-testid="owner-login-bg-card"
                className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-white">
                    <ImageIcon className="h-4 w-4 text-fuchsia-300" />
                    {t.ownerSettingsLoginBgTitle}
                  </span>
                  {loginBgPreset === 'custom' && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedLoginBg('');
                        setLoginBgUrlInput('');
                        setLoginBgPreset('aurora');
                        onUpdateUserProfile({ loginBgPreset: 'aurora', loginBgImageUrl: '' });
                      }}
                      className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      {t.ownerSettingsRemoveImg}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {WALLPAPER_PRESETS.map((wp) => {
                    const selected = loginBgPreset === wp.id;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => {
                          setLoginBgPreset(wp.id);
                          onUpdateUserProfile({ loginBgPreset: wp.id });
                        }}
                        className={`group flex flex-col items-center gap-1 rounded-xl p-1 transition-transform active:scale-95 cursor-pointer ${
                          selected ? 'ring-2 ring-fuchsia-300 bg-white/10' : 'hover:bg-white/5'
                        }`}
                      >
                        <span
                          className="h-10 w-full rounded-lg shadow-inner"
                          style={{ background: wp.preview }}
                        />
                        <span className="text-[10px] font-medium text-slate-200">{wp.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/25 bg-white/5 py-3 text-xs font-semibold text-fuchsia-200 hover:bg-white/10 cursor-pointer transition-colors">
                    <Upload className="h-4 w-4" />
                    <span>{t.ownerSettingsLoginBgUpload}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLoginBgFileChange}
                      className="hidden"
                    />
                  </label>

                  {uploadedLoginBg && loginBgPreset === 'custom' && (
                    <div className="relative overflow-hidden rounded-xl border border-white/15">
                      <img
                        src={uploadedLoginBg}
                        alt="Custom login background preview"
                        className="h-24 w-full object-cover"
                      />
                    </div>
                  )}

                  <input
                    type="url"
                    value={loginBgUrlInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLoginBgUrlInput(val);
                      if (val.trim().startsWith('http')) {
                        setLoginBgPreset('custom');
                        onUpdateUserProfile({
                          loginBgPreset: 'custom',
                          loginBgImageUrl: val.trim(),
                        });
                      }
                    }}
                    placeholder="https://... (Login Background URL)"
                    className="w-full rounded-2xl border border-white/10 bg-slate-900 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-fuchsia-400 focus:outline-none"
                  />

                  {loginBgError && <p className="text-[11px] text-rose-400">{loginBgError}</p>}
                </div>
              </div>

              {/* Telegram Bot Connection Guide */}
              <div
                data-testid="owner-bot-guide-card"
                className="space-y-3 rounded-2xl border border-cyan-500/25 bg-cyan-950/20 p-4"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-cyan-200">
                  <Bot className="h-4 w-4 text-cyan-300" />
                  {t.ownerSettingsBotGuideTitle}
                </span>
                <ol className="space-y-1.5 text-xs text-slate-200 list-decimal list-inside leading-relaxed">
                  <li>{t.ownerSettingsBotStep1}</li>
                  <li>{t.ownerSettingsBotStep2}</li>
                  <li>{t.ownerSettingsBotStep3}</li>
                </ol>
                {isPrivatePreviewUrl && (
                  <div
                    data-testid="bot-url-warning"
                    className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] font-medium text-amber-200 leading-relaxed"
                  >
                    {lang === 'en'
                      ? 'Warning: Do NOT paste this private preview/localhost URL into @BotFather (Telegram will show Google 403 or "https is required"). Publish the app first, then paste the public https:// URL (not t.me/...).'
                      : 'သတိပေးချက်: ယခု URL သည် အတွင်းပိုင်း Preview လင့်ခ်ဖြစ်သဖြင့် @BotFather ထဲ တိုက်ရိုက်မထည့်ပါနှင့် (Google 403 / https error ပြပါမည်)။ App ကို အရင် Publish လုပ်ပြီး ရရှိလာသော Public https:// လင့်ခ်ကိုသာ ထည့်ပါ (t.me/... မထည့်ရ)။'}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2">
                  <span className="truncate font-mono text-[11px] text-cyan-200">{miniAppUrl}</span>
                  <button
                    type="button"
                    onClick={handleCopyBotUrl}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/30 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedBotUrl ? t.topupCopiedBtn : t.ownerSettingsCopyUrl}</span>
                  </button>
                </div>
              </div>

              {/* Local IndexedDB + JSON Backup Export / Import */}
              <div
                data-testid="owner-db-backup-card"
                className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-white">
                  <Database className="h-4 w-4 text-emerald-300" />
                  {t.ownerSettingsDbTitle}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500/20 py-2.5 text-xs font-bold text-emerald-200 border border-emerald-500/30 hover:bg-emerald-500/30 cursor-pointer active:scale-95"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.ownerSettingsExportBtn}</span>
                  </button>
                  <label className="flex items-center justify-center gap-2 rounded-xl bg-indigo-500/20 py-2.5 text-xs font-bold text-indigo-200 border border-indigo-500/30 hover:bg-indigo-500/30 cursor-pointer active:scale-95">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t.ownerSettingsImportBtn}</span>
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportBackupFile}
                      className="hidden"
                    />
                  </label>
                </div>
                {dbFeedback && (
                  <p
                    className={`text-xs font-medium ${
                      dbFeedback.ok ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {dbFeedback.msg}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full rounded-2xl bg-cyan-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{t.ownerSettingsSaveBtn}</span>
              </button>

              {onOpenGlassTuner && (
                <button
                  type="button"
                  onClick={onOpenGlassTuner}
                  className="w-full rounded-2xl clear-glass-control py-3 text-xs font-semibold text-cyan-200 hover:text-white active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{t.ownerSettingsTunerBtn}</span>
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

