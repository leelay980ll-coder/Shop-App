import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Ban,
  ChevronRight,
  Coins,
  Crown,
  Edit3,
  ExternalLink,
  Globe,
  HelpCircle,
  Home,
  Lock,
  LogOut,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  User,
  Users,
} from 'lucide-react';
import { useStoreData } from './hooks/useStoreData';
import { CheckoutModal } from './components/CheckoutModal';
import { CoinTopupModal } from './components/CoinTopupModal';
import { OwnerDashboard } from './components/OwnerDashboard';
import { LiquidGlassSurface } from './components/LiquidGlassSurface';
import { RefractiveTabBar, type RefractiveTabItem } from './components/RefractiveTabBar';
import { LiquidGlassTestScreen } from './components/LiquidGlassTestScreen';
import { AppWallpaper } from './components/AppWallpaper';
import { UserAvatar } from './components/UserAvatar';
import { LoginPage } from './components/LoginPage';
import { ShopLogo } from './components/ShopLogo';
import { getTranslations } from './utils/i18n';
import {
  getEffectiveStoreCategories,
  isUserBanned,
  normalizeSupportLink,
  resolveLocalizedLabel,
} from './utils/storeConfig';
import type { TelegramWebAppUser } from './utils/telegramUser';
import type { AppLanguage, ProductItem } from './types';

// Declare Telegram WebApp global
declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        disableVerticalSwipes?: () => void;
        lockOrientation?: () => void;
        isVersionAtLeast?: (version: string) => boolean;
        colorScheme?: 'light' | 'dark';
        themeParams?: Record<string, string>;
        initDataUnsafe?: {
          user?: TelegramWebAppUser;
        };
        openTelegramLink?: (url: string) => void;
        openLink?: (url: string) => void;
        BackButton?: {
          show: () => void;
          hide: () => void;
          onClick: (cb: () => void) => void;
          offClick: (cb: () => void) => void;
        };
        HapticFeedback?: {
          impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
          notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
          selectionChanged: () => void;
        };
      };
    };
  }
}

type NavTab = 'store' | 'orders' | 'profile';

export default function App() {
  const {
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
    coinLedger,
    updateUserProfile,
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
    deleteProduct,
    exportBackupJson,
    importBackupJson,
  } = useStoreData();

  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('tg_store_logged_in') === '1';
    } catch {
      return false;
    }
  });

  const lang: AppLanguage = userProfile.language === 'en' ? 'en' : 'my';
  const t = useMemo(() => getTranslations(lang), [lang]);

  const navItems: RefractiveTabItem<NavTab>[] = useMemo(
    () => [
      { id: 'store', label: t.navStore, icon: Home },
      { id: 'orders', label: t.navOrders, icon: ShoppingBag },
      { id: 'profile', label: t.navProfile, icon: User },
    ],
    [t.navStore, t.navOrders, t.navProfile]
  );

  const storeCategories = useMemo(
    () => getEffectiveStoreCategories(userProfile.storeCategories),
    [userProfile.storeCategories]
  );

  const [screenMode, setScreenMode] = useState<'store' | 'tuner'>('store');
  const [currentTab, setCurrentTab] = useState<NavTab>('store');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [checkoutProduct, setCheckoutProduct] = useState<ProductItem | null>(null);
  const [topupModalOpen, setTopupModalOpen] = useState(false);

  // Profile edit & support chooser modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [supportSheetOpen, setSupportSheetOpen] = useState(false);
  const [editUsername, setEditUsername] = useState(userProfile.username);
  const [editFullName, setEditFullName] = useState(userProfile.fullName);
  const [editPhone, setEditPhone] = useState(userProfile.phone);

  // Owner dashboard modal & PIN prompt (HIDDEN from buyers completely)
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [ownerPinInput, setOwnerPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  // Secret tap counter on header logo for owner access
  const [secretTapCount, setSecretTapCount] = useState(0);

  // Ensure selectedCategory stays valid if owner deletes a custom category
  useEffect(() => {
    if (!storeCategories.some((c) => c.id === selectedCategory)) {
      setSelectedCategory('all');
    }
  }, [storeCategories, selectedCategory]);

  // Memoized saved Liquid Glass params so filters only rebuild when owner saves new tuned settings
  const fullGlassParams = glassSettings.params;
  const liteGlassParams = useMemo(
    () => ({ ...glassSettings.params, rimWidth: Math.min(glassSettings.params.rimWidth, 8) }),
    [glassSettings.params]
  );

  // Initialize Telegram WebApp, lock portrait orientation, and prevent long-press context menus
  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      try {
        tg.ready();
        tg.expand();
        if (tg.isVersionAtLeast?.('8.0')) {
          tg.lockOrientation?.();
        }
      } catch {
        /* ignore outside Telegram */
      }
    }

    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      orientation?.lock?.('portrait')?.catch(() => {
        /* ignore unsupported orientation lock */
      });
    } catch {
      /* ignore unsupported Screen Orientation API */
    }

    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target.isContentEditable) return;
      e.preventDefault();
    };
    document.addEventListener('contextmenu', handleContextMenu);
    return () => document.removeEventListener('contextmenu', handleContextMenu);
  }, []);

  // Wire Telegram native BackButton when modals or secondary tabs are open (v6.1+ only)
  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    const backBtn = tg?.BackButton;
    if (!backBtn || !tg?.isVersionAtLeast?.('6.1')) return;

    const anyModalOpen =
      Boolean(checkoutProduct) ||
      topupModalOpen ||
      editModalOpen ||
      supportSheetOpen ||
      ownerModalOpen ||
      pinPromptOpen;
    const shouldShow = anyModalOpen || screenMode === 'tuner' || currentTab !== 'store';

    const handleBack = () => {
      if (checkoutProduct) setCheckoutProduct(null);
      else if (topupModalOpen) setTopupModalOpen(false);
      else if (editModalOpen) setEditModalOpen(false);
      else if (supportSheetOpen) setSupportSheetOpen(false);
      else if (pinPromptOpen) setPinPromptOpen(false);
      else if (ownerModalOpen) setOwnerModalOpen(false);
      else if (screenMode === 'tuner') setScreenMode('store');
      else if (currentTab !== 'store') setCurrentTab('store');
    };

    try {
      if (shouldShow) {
        backBtn.show();
        backBtn.onClick(handleBack);
      } else {
        backBtn.hide();
      }
    } catch {
      /* ignore unsupported BackButton */
    }

    return () => {
      try {
        backBtn.offClick(handleBack);
      } catch {
        /* ignore */
      }
    };
  }, [checkoutProduct, topupModalOpen, editModalOpen, supportSheetOpen, ownerModalOpen, pinPromptOpen, screenMode, currentTab]);

  const triggerHaptic = useCallback((style: 'light' | 'medium' | 'heavy' = 'light') => {
    try {
      const tg = window.Telegram?.WebApp;
      if (tg?.isVersionAtLeast?.('6.1')) {
        tg.HapticFeedback?.impactOccurred?.(style);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const handleChangeLanguage = useCallback(
    (nextLang: AppLanguage) => {
      triggerHaptic('light');
      updateUserProfile({ language: nextLang });
    },
    [triggerHaptic, updateUserProfile]
  );

  const openTopup = useCallback(() => {
    triggerHaptic('light');
    setTopupModalOpen(true);
  }, [triggerHaptic]);

  const openOwner = useCallback(() => {
    triggerHaptic('medium');
    setOwnerModalOpen(true);
  }, [triggerHaptic]);

  const handleSelectTab = useCallback((tab: NavTab) => {
    setCurrentTab(tab);
  }, []);

  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return item.name.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
      }
      return true;
    });
  }, [products, selectedCategory, searchQuery]);

  const handleSecretOwnerTrigger = () => {
    triggerHaptic('medium');
    const next = secretTapCount + 1;
    setSecretTapCount(next);
    if (next >= 5) {
      setSecretTapCount(0);
      if (ownerMode) {
        setOwnerModalOpen(true);
      } else {
        setPinPromptOpen(true);
        setOwnerPinInput('');
        setPinError(false);
      }
    }
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (ownerPinInput === '7777') {
      triggerHaptic('heavy');
      setOwnerMode(true);
      setPinPromptOpen(false);
      setOwnerModalOpen(true);
    } else {
      triggerHaptic('light');
      setPinError(true);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic('light');
    updateUserProfile({
      username: editUsername.replace(/^@/, '').trim() || userProfile.username,
      fullName: editFullName.trim() || userProfile.fullName,
      phone: editPhone.trim() || userProfile.phone,
    });
    setEditModalOpen(false);
  };

  const openTelegramTarget = (rawLink: string) => {
    const link = normalizeSupportLink(rawLink);
    if (!link) return;
    const tg = window.Telegram?.WebApp;
    const isTgUrl = /^https:\/\/(t\.me|telegram\.me)\//i.test(link);
    try {
      if (tg && typeof tg.openTelegramLink === 'function' && isTgUrl) {
        tg.openTelegramLink(link);
        return;
      }
      if (tg && typeof tg.openLink === 'function') {
        tg.openLink(link);
        return;
      }
    } catch {
      /* fall through to browser navigation */
    }
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  const resolvedChannelLink = normalizeSupportLink(
    userProfile.supportLink || 'https://t.me/myanmar_telegram_store'
  );
  const resolvedGroupLink = normalizeSupportLink(userProfile.supportGroupLink);

  const handleOpenSupport = () => {
    triggerHaptic('light');
    if (resolvedChannelLink && resolvedGroupLink) {
      setSupportSheetOpen(true);
      return;
    }
    if (resolvedChannelLink) {
      openTelegramTarget(resolvedChannelLink);
    } else if (resolvedGroupLink) {
      openTelegramTarget(resolvedGroupLink);
    }
  };

  const buyerOrders = useMemo(() => {
    return orders.filter(
      (ord) =>
        ord.buyerTelegramId === userProfile.telegramId ||
        ord.buyerTelegramUsername.toLowerCase() === userProfile.username.toLowerCase()
    );
  }, [orders, userProfile]);

  const storeName = userProfile.storeName || 'မြန်မာ Telegram စတိုး';
  const storeLogoEmoji = userProfile.storeLogoEmoji || '💎';

  const handleEnterStore = useCallback(() => {
    if (!hasTelegramAuth) return;
    triggerHaptic('medium');
    try {
      sessionStorage.setItem('tg_store_logged_in', '1');
    } catch {
      /* ignore */
    }
    setIsLoggedIn(true);
  }, [hasTelegramAuth, triggerHaptic]);

  const handleLogoutToLogin = useCallback(() => {
    triggerHaptic('light');
    try {
      sessionStorage.removeItem('tg_store_logged_in');
    } catch {
      /* ignore */
    }
    setIsLoggedIn(false);
  }, [triggerHaptic]);

  if (!hasTelegramAuth || !isLoggedIn) {
    return (
      <LoginPage
        userProfile={userProfile}
        hasTelegramAuth={hasTelegramAuth}
        lang={lang}
        onChangeLanguage={handleChangeLanguage}
        onEnterStore={handleEnterStore}
      />
    );
  }

  const activeBan = isUserBanned(userProfile, userProfile.bannedUsers);
  if (activeBan && !ownerMode) {
    return (
      <div
        data-testid="banned-user-screen"
        className="relative flex min-h-screen flex-col items-center justify-center overflow-x-clip bg-[#060914] px-4 py-8 text-slate-100"
      >
        <AppWallpaper
          preset={userProfile.loginBgPreset || userProfile.wallpaperPreset}
          customImageUrl={userProfile.loginBgImageUrl || userProfile.wallpaperImageUrl}
        />
        <div className="relative z-10 w-full max-w-sm rounded-[32px] clear-glass-sheet p-6 text-center space-y-4">
          <button
            type="button"
            onClick={handleSecretOwnerTrigger}
            aria-label="Account status"
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40 cursor-pointer"
          >
            <Ban className="h-8 w-8" />
          </button>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-white">
              {lang === 'en' ? 'Account Suspended' : 'အကောင့် ယာယီပိတ်ထားပါသည်'}
            </h1>
            <p className="text-xs leading-relaxed text-slate-300">
              {lang === 'en'
                ? 'Your Telegram account has been banned from this store by the owner.'
                : 'သင့် Telegram အကောင့်ကို စတိုးပိုင်ရှင်မှ ဝင်ရောက်ခွင့် ပိတ်ထားပါသည် (Banned)။'}
            </p>
            {activeBan.reason && (
              <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200 ring-1 ring-rose-500/30">
                {lang === 'en' ? 'Reason: ' : 'အကြောင်းပြချက်: '}
                {activeBan.reason}
              </p>
            )}
            <p className="font-mono text-[11px] text-slate-400">
              @{userProfile.username} · ID: {userProfile.telegramId}
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleOpenSupport}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-cyan-500 py-3 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer active:scale-95"
            >
              <HelpCircle className="h-4 w-4" />
              <span>{t.supportLabel}</span>
            </button>
            <button
              type="button"
              onClick={handleLogoutToLogin}
              className="w-full rounded-2xl clear-glass-control py-2.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              {t.logoutToLoginBtn}
            </button>
          </div>
        </div>

        {/* Support Channel/Group chooser & Owner PIN rescue */}
        {supportSheetOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
            <button type="button" aria-label={t.closeAria} onClick={() => setSupportSheetOpen(false)} className="fixed inset-0 bg-black/75 backdrop-blur-md cursor-pointer" />
            <div className="relative z-10 w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl clear-glass-sheet p-6 text-slate-100 space-y-2.5">
              {resolvedChannelLink && (
                <button type="button" onClick={() => { setSupportSheetOpen(false); openTelegramTarget(resolvedChannelLink); }} className="flex w-full items-center justify-between rounded-2xl bg-cyan-500/20 px-4 py-3 text-sm font-bold text-cyan-100 cursor-pointer">
                  <span>{lang === 'en' ? 'Open Telegram Channel' : 'Telegram Channel ဖွင့်မည်'}</span>
                  <ExternalLink className="h-4 w-4" />
                </button>
              )}
              {resolvedGroupLink && (
                <button type="button" onClick={() => { setSupportSheetOpen(false); openTelegramTarget(resolvedGroupLink); }} className="flex w-full items-center justify-between rounded-2xl bg-indigo-500/20 px-4 py-3 text-sm font-bold text-indigo-100 cursor-pointer">
                  <span>{lang === 'en' ? 'Open Telegram Group' : 'Telegram Group ဖွင့်မည်'}</span>
                  <ExternalLink className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
        {pinPromptOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <button type="button" aria-label={t.closeAria} onClick={() => setPinPromptOpen(false)} className="fixed inset-0 bg-black/75 backdrop-blur-md cursor-pointer" />
            <div className="relative z-10 w-full max-w-sm rounded-3xl clear-glass-sheet p-6 text-slate-100 shadow-2xl">
              <form onSubmit={handleVerifyPin} className="space-y-4">
                <p className="text-center text-sm font-bold text-white">{t.pinTitle}</p>
                <input
                  type="password"
                  maxLength={6}
                  value={ownerPinInput}
                  onChange={(e) => { setOwnerPinInput(e.target.value); setPinError(false); }}
                  placeholder={t.pinPlaceholder}
                  autoFocus
                  className="w-full rounded-2xl border border-white/15 bg-slate-950 px-4 py-3 text-center font-mono text-lg tracking-widest text-white"
                />
                {pinError && <p className="text-center text-xs text-rose-400">{t.pinError}</p>}
                <button type="submit" className="w-full rounded-2xl bg-cyan-500 py-3 text-xs font-bold text-slate-950">{t.confirmBtn}</button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (screenMode === 'tuner') {
    return (
      <LiquidGlassTestScreen
        storeName={storeName}
        storeLogoEmoji={storeLogoEmoji}
        storeLogoImageUrl={userProfile.storeLogoImageUrl}
        balanceCoins={userProfile.balanceCoins}
        initialGlassSettings={glassSettings}
        onSaveGlassSettings={saveGlassSettings}
        onOpenStoreApp={() => setScreenMode('store')}
      />
    );
  }

  return (
    <div
      data-lang={lang}
      className="relative min-h-screen overflow-x-clip bg-[#060914] text-slate-100 font-sans selection:bg-cyan-500 selection:text-slate-950 pb-32"
    >
      {/* GPU-friendly Owner-customizable App Wallpaper (ZERO slow blur filters!) */}
      <AppWallpaper
        preset={userProfile.wallpaperPreset}
        customImageUrl={userProfile.wallpaperImageUrl}
      />

      {/* Floating Compact 1-Row Liquid Glass Header (FULL SVG Refraction) */}
      <div className="sticky top-0 z-30 px-3 pt-[max(10px,env(safe-area-inset-top))] pb-2">
        <LiquidGlassSurface
          as="header"
          quality="full"
          data-testid="store-header"
          params={fullGlassParams}
          borderRadius="pill"
          rimDirection={glassSettings.rimDirection}
          tint="rgba(255, 255, 255, 0.055)"
          className="mx-auto flex h-[56px] max-w-5xl items-center justify-between gap-2 px-3"
        >
          <button
            type="button"
            onClick={handleSecretOwnerTrigger}
            className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer group active:scale-[0.98] transition-transform"
          >
            <ShopLogo
              emoji={storeLogoEmoji}
              imageUrl={userProfile.storeLogoImageUrl}
              alt={storeName}
              sizeClass="h-9 w-9"
              emojiClass="text-lg"
            />
            <div className="min-w-0">
              <h1 className="truncate text-sm sm:text-base font-bold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
                {storeName}
              </h1>
              <p className="truncate text-[10.5px] font-medium text-cyan-200/90 font-mono">
                @{userProfile.username}
              </p>
            </div>
          </button>

          {/* Language Toggle, Coin Balance Pill & Hidden Owner Trigger */}
          <div className="flex shrink-0 items-center gap-1.5">
            <LiquidGlassSurface
              as="button"
              type="button"
              quality="lite"
              data-testid="header-lang-toggle"
              onClick={() => handleChangeLanguage(lang === 'my' ? 'en' : 'my')}
              aria-label="Switch language"
              params={liteGlassParams}
              borderRadius="pill"
              tint="rgba(56, 189, 248, 0.16)"
              className="inline-flex h-9 items-center gap-1 px-2.5 text-[11px] font-bold text-cyan-100 cursor-pointer active:scale-95 transition-transform"
            >
              <Globe className="h-3.5 w-3.5 text-cyan-300" />
              <span>{t.langToggleLabel}</span>
            </LiquidGlassSurface>

            <LiquidGlassSurface
              as="button"
              type="button"
              quality="lite"
              onClick={openTopup}
              aria-label={t.topupAria}
              params={liteGlassParams}
              borderRadius="pill"
              tint="rgba(251, 191, 36, 0.16)"
              className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-bold text-amber-200 cursor-pointer active:scale-95 transition-transform"
            >
              <Coins className="h-3.5 w-3.5 text-amber-300" />
              <span className="font-mono">{userProfile.balanceCoins}</span>
              <span className="text-[11px] font-extrabold text-amber-300">+</span>
            </LiquidGlassSurface>

            {ownerMode && (
              <LiquidGlassSurface
                as="button"
                type="button"
                quality="lite"
                onClick={openOwner}
                aria-label={t.ownerAria}
                params={liteGlassParams}
                borderRadius="pill"
                tint="rgba(245, 158, 11, 0.2)"
                className="inline-flex h-9 items-center gap-1 px-3 text-xs font-semibold text-amber-200 cursor-pointer active:scale-95 transition-transform"
              >
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden sm:inline">{t.ownerShort}</span>
              </LiquidGlassSurface>
            )}
          </div>
        </LiquidGlassSurface>
      </div>

      {/* Main Content View scrolling smoothly at 60-120fps behind header & floating capsule tab bar */}
      <main className="relative z-10 mx-auto w-full max-w-5xl px-4 pt-3 pb-6 space-y-5">
        {currentTab === 'store' && (
          <>
            {/* Compact Hero Card (zero backdrop-blur for fast scroll performance) */}
            <section className="relative overflow-hidden rounded-[28px] bg-[#080d1b]/72 p-5 sm:p-7 shadow-xl ring-1 ring-white/10">
              <div className="relative z-10 max-w-2xl space-y-3.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 px-3 py-1 text-[11px] font-semibold text-amber-200">
                  <Coins className="h-3.5 w-3.5 text-amber-300" />
                  <span>{t.heroBadge}</span>
                </div>

                <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white leading-snug">
                  {t.heroTitleStart}{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-cyan-300 to-fuchsia-300">
                    {t.heroTitleAccent}
                  </span>
                </h2>

                <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
                  {t.heroGreeting}{' '}
                  <span className="text-white font-semibold">{userProfile.fullName}</span> (@
                  {userProfile.username}). {t.heroBalancePrefix}{' '}
                  <span className="text-amber-300 font-mono font-bold">
                    {userProfile.balanceCoins} {t.coinsLabel}
                  </span>{' '}
                  {t.heroBalanceSuffix}
                </p>

                <div className="pt-1">
                  <LiquidGlassSurface
                    as="button"
                    type="button"
                    quality="lite"
                    onClick={openTopup}
                    params={liteGlassParams}
                    borderRadius="pill"
                    tint="rgba(251, 191, 36, 0.2)"
                    className="inline-flex h-11 items-center gap-2 px-5 text-xs sm:text-sm font-bold text-amber-100 cursor-pointer active:scale-95 transition-transform"
                  >
                    <Coins className="h-4 w-4 text-amber-300" />
                    <span>{t.heroCta}</span>
                  </LiquidGlassSurface>
                </div>
              </div>
            </section>

            {/* Fast Specular Owner-Editable Category Chips & Search Field */}
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div
                data-testid="store-category-bar"
                className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none"
              >
                {storeCategories.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <LiquidGlassSurface
                      key={cat.id}
                      as="button"
                      type="button"
                      quality="lite"
                      onClick={() => {
                        triggerHaptic('light');
                        setSelectedCategory(cat.id);
                      }}
                      params={liteGlassParams}
                      borderRadius="pill"
                      tint={active ? 'rgba(56, 189, 248, 0.28)' : 'rgba(10, 16, 30, 0.45)'}
                      className={`shrink-0 px-4 py-2 text-xs font-bold cursor-pointer active:scale-95 transition-transform ${
                        active ? 'text-white' : 'text-slate-200'
                      }`}
                    >
                      <span>{resolveLocalizedLabel(lang, cat.labelMy, cat.labelEn)}</span>
                    </LiquidGlassSurface>
                  );
                })}
              </div>

              <LiquidGlassSurface
                quality="lite"
                params={liteGlassParams}
                borderRadius="pill"
                tint="rgba(10, 16, 30, 0.48)"
                className="relative flex min-w-[220px] items-center px-3.5"
              >
                <Search className="relative z-10 h-4 w-4 shrink-0 text-slate-300" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label={t.searchPlaceholder}
                  className="relative z-10 w-full bg-transparent py-2.5 pl-2.5 pr-1 text-sm text-white placeholder:text-slate-300/75 focus:outline-none"
                />
              </LiquidGlassSurface>
            </div>

            {/* Product Catalog Grid (zero backdrop-blur on cards for buttery 60-120fps scrolling) */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.length === 0 ? (
                <div className="col-span-full rounded-[28px] bg-[#080d1b]/74 py-16 text-center ring-1 ring-white/10">
                  <p className="text-base font-medium text-slate-200">{t.emptySearchTitle}</p>
                  <p className="mt-1 text-xs text-slate-400">{t.emptySearchSub}</p>
                </div>
              ) : (
                filteredProducts.map((item) => (
                  <article
                    key={item.id}
                    className="relative flex flex-col justify-between rounded-[26px] bg-[#080d1b]/74 p-5 shadow-lg ring-1 ring-white/10 transition-transform duration-150 active:scale-[0.99]"
                    style={{ contain: 'layout style' }}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-cyan-400/15 px-3 py-1 font-mono text-[10.5px] font-semibold text-cyan-200 uppercase">
                          {item.category}
                        </span>
                        {item.badge && (
                          <span className="rounded-full bg-amber-400/18 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-200">
                            {item.badge}
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-white">{item.name}</h3>
                        <p className="mt-0.5 text-xs text-slate-300/85">{item.subtitle}</p>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-200/85 line-clamp-2">
                        {item.description}
                      </p>

                      <ul className="space-y-1.5 pt-0.5">
                        {item.features.slice(0, 2).map((feat, idx) => (
                          <li key={idx} className="flex items-center gap-2 text-[11px] text-slate-300">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                      <div>
                        <p className="flex items-center gap-1 font-mono text-lg font-bold text-amber-300">
                          <Coins className="h-4 w-4" /> {item.priceCoins}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {t.coinsLabel} (${item.priceUsd.toFixed(2)})
                        </p>
                      </div>

                      <LiquidGlassSurface
                        as="button"
                        type="button"
                        quality="lite"
                        onClick={() => {
                          triggerHaptic('medium');
                          setCheckoutProduct(item);
                        }}
                        params={liteGlassParams}
                        borderRadius="pill"
                        tint="rgba(251, 191, 36, 0.2)"
                        className="inline-flex h-10 items-center gap-1.5 px-5 text-xs font-bold text-amber-100 cursor-pointer active:scale-95 transition-transform"
                      >
                        <ShoppingBag className="h-3.5 w-3.5 text-amber-200" />
                        <span>{t.buyNow}</span>
                      </LiquidGlassSurface>
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}

        {currentTab === 'orders' && (
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="rounded-[28px] bg-[#080d1b]/74 p-6 shadow-xl ring-1 ring-white/10">
              <h3 className="flex items-center gap-2 text-lg font-bold text-white">
                <ShoppingBag className="h-5 w-5 text-cyan-300" />
                <span>{t.ordersTitle}</span>
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                {t.ordersAccountPrefix}{' '}
                <span className="font-mono text-cyan-300">@{userProfile.username}</span>{' '}
                {t.ordersAccountSuffix}
              </p>
            </div>

            {buyerOrders.length === 0 ? (
              <div className="rounded-[28px] bg-[#080d1b]/74 py-16 text-center ring-1 ring-white/10">
                <p className="text-sm font-medium text-slate-300">{t.ordersEmpty}</p>
              </div>
            ) : (
              buyerOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex flex-col justify-between gap-3 rounded-[26px] bg-[#080d1b]/76 p-5 shadow-lg ring-1 ring-white/10 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-cyan-300">{ord.orderNumber}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          ord.status === 'completed'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : ord.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {ord.status === 'completed'
                          ? t.statusCompleted
                          : ord.status === 'pending'
                          ? t.statusPending
                          : t.statusCancelled}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-white">{ord.productName}</p>
                    <p className="text-xs text-slate-300">
                      {t.ordersDeliverTo}{' '}
                      <span className="font-mono text-white">{ord.targetUsernameOrNumber}</span>
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="flex items-center justify-end gap-1 font-mono text-sm font-bold text-amber-300">
                      <Coins className="h-3.5 w-3.5" /> {ord.amountCoins} {t.coinsLabel}
                    </p>
                    <p className="font-mono text-xs text-slate-400">${ord.amountUsd.toFixed(2)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {currentTab === 'profile' && (
          <div className="mx-auto max-w-lg space-y-4">
            <div className="space-y-6 rounded-[28px] bg-[#080d1b]/76 p-6 shadow-2xl ring-1 ring-white/10">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3.5">
                  {/* Auto-loaded Telegram User Profile Photo */}
                  <UserAvatar
                    fullName={userProfile.fullName}
                    photoUrl={userProfile.photoUrl}
                    sizeClass="h-16 w-16"
                    textClass="text-xl"
                  />
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-bold text-white">{userProfile.fullName}</h3>
                    <p className="truncate font-mono text-xs text-cyan-300">@{userProfile.username}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Telegram ID: {userProfile.telegramId}
                    </p>
                  </div>
                </div>

                <LiquidGlassSurface
                  as="button"
                  type="button"
                  quality="lite"
                  onClick={() => {
                    triggerHaptic('light');
                    setEditUsername(userProfile.username);
                    setEditFullName(userProfile.fullName);
                    setEditPhone(userProfile.phone);
                    setEditModalOpen(true);
                  }}
                  params={liteGlassParams}
                  borderRadius="pill"
                  tint="rgba(255, 255, 255, 0.08)"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 px-4 text-xs font-semibold text-white cursor-pointer active:scale-95 transition-transform"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{t.editBtn}</span>
                </LiquidGlassSurface>
              </div>

              {/* Coin Balance ONLY (TON and Stars intentionally hidden) */}
              <div className="flex items-center justify-between rounded-2xl bg-amber-500/14 p-4 shadow-inner">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                    <Coins className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-200/90">{t.coinBalanceLabel}</p>
                    <p className="font-mono text-xl font-bold text-amber-300">
                      {userProfile.balanceCoins} {t.coinsLabel}
                    </p>
                  </div>
                </div>
                <LiquidGlassSurface
                  as="button"
                  type="button"
                  quality="lite"
                  onClick={openTopup}
                  params={liteGlassParams}
                  borderRadius="pill"
                  tint="rgba(251, 191, 36, 0.24)"
                  className="inline-flex h-10 items-center px-4 text-xs font-bold text-amber-100 cursor-pointer active:scale-95 transition-transform"
                >
                  {t.topupShortBtn}
                </LiquidGlassSurface>
              </div>

              {/* Account info, Language switcher & Support Channel/Group link */}
              <div className="divide-y divide-white/10 overflow-hidden rounded-2xl bg-white/[0.04]">
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-slate-100">
                  <span className="flex items-center gap-2.5">
                    <Globe className="h-4 w-4 text-cyan-300" /> {t.languageLabel}
                  </span>
                  <div className="inline-flex rounded-xl bg-slate-950/75 p-1 ring-1 ring-white/10">
                    <button
                      type="button"
                      data-testid="profile-lang-my"
                      onClick={() => handleChangeLanguage('my')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                        lang === 'my'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      မြန်မာ
                    </button>
                    <button
                      type="button"
                      data-testid="profile-lang-en"
                      onClick={() => handleChangeLanguage('en')}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                        lang === 'en'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      ENG
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between px-4 py-3.5 text-sm text-slate-100">
                  <span className="flex items-center gap-2.5">
                    <Smartphone className="h-4 w-4 text-cyan-300" /> {t.phoneLabel}
                  </span>
                  <span className="font-mono text-xs text-slate-300">{userProfile.phone}</span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm text-slate-100">
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />{' '}
                    {t.accountStatusLabel}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-emerald-300">
                    {t.accountVerified}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleOpenSupport}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm text-slate-100 transition-colors hover:bg-white/5 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <HelpCircle className="h-4 w-4 text-indigo-300" /> {t.supportLabel}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-slate-300">
                    <ExternalLink className="h-4 w-4" />
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="logout-to-login-btn"
                  onClick={handleLogoutToLogin}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm text-rose-200 transition-colors hover:bg-rose-500/10 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <LogOut className="h-4 w-4 text-rose-300" /> {t.logoutToLoginLabel}
                  </span>
                  <span className="text-xs font-semibold text-rose-300">{t.logoutToLoginBtn}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Floating Capsule Tab Bar (FULL SVG Refraction + Direct rAF Drag Lens) */}
      <div className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-[max(14px,env(safe-area-inset-bottom))] pt-2 pointer-events-none">
        <div className="pointer-events-auto">
          <RefractiveTabBar
            items={navItems}
            activeId={currentTab}
            onSelect={handleSelectTab}
            params={fullGlassParams}
            lensMagnification={glassSettings.lensMagnification}
            rimDirection={glassSettings.rimDirection}
          />
        </div>
      </div>

      {/* Checkout Modal */}
      <CheckoutModal
        product={checkoutProduct}
        userProfile={userProfile}
        lang={lang}
        onClose={() => setCheckoutProduct(null)}
        onDeductCoins={deductCoins}
        onCompleteOrder={addOrder}
      />

      {/* Coin Topup Modal */}
      {topupModalOpen && (
        <CoinTopupModal
          userProfile={userProfile}
          topupRequests={topupRequests}
          lang={lang}
          onClose={() => setTopupModalOpen(false)}
          onSubmitTopupRequest={submitTopupRequest}
        />
      )}

      {/* Profile Edit Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label={t.closeAria}
            onClick={() => setEditModalOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-md cursor-pointer"
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl clear-glass-sheet p-6 text-slate-100 shadow-2xl">
            <div className="mb-4 flex items-center gap-3">
              <UserAvatar
                fullName={editFullName || userProfile.fullName}
                photoUrl={userProfile.photoUrl}
                sizeClass="h-12 w-12"
                textClass="text-base"
              />
              <div>
                <h3 className="text-base font-bold text-white">{t.editModalTitle}</h3>
                <p className="text-[11px] text-slate-400">{t.editModalSub}</p>
              </div>
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">{t.fullNameLabel}</label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full rounded-2xl border border-white/10 bg-slate-950 px-4 py-3 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">{t.usernameLabel}</label>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full rounded-2xl border border-white/10 bg-slate-950 px-4 py-3 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-300">{t.phoneLabel}</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full rounded-2xl border border-white/10 bg-slate-950 px-4 py-3 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="w-1/2 rounded-2xl clear-glass-control py-3 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer active:scale-95"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="w-1/2 rounded-2xl bg-cyan-500 py-3 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer shadow-lg active:scale-95"
                >
                  {t.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Support Channel & Group Quick-Open Sheet (shown when both are configured) */}
      {supportSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          data-testid="support-links-sheet"
        >
          <button
            type="button"
            aria-label={t.closeAria}
            onClick={() => setSupportSheetOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-md cursor-pointer"
          />
          <div className="relative z-10 w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl clear-glass-sheet p-6 text-slate-100 shadow-2xl space-y-3">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-cyan-300" />
              <span>{t.supportLabel}</span>
            </h3>
            <p className="text-xs text-slate-300">
              {lang === 'en'
                ? 'Choose Channel or Group to open inside Telegram.'
                : 'Telegram ထဲမှာ ဖွင့်လိုတဲ့ Channel သို့မဟုတ် Group ကို ရွေးပါ။'}
            </p>
            <div className="space-y-2.5 pt-1">
              {resolvedChannelLink && (
                <button
                  type="button"
                  onClick={() => {
                    setSupportSheetOpen(false);
                    openTelegramTarget(resolvedChannelLink);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl bg-cyan-500/20 px-4 py-3.5 text-left text-sm font-bold text-cyan-100 ring-1 ring-cyan-400/35 hover:bg-cyan-500/30 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <span className="flex items-center gap-2.5">
                    <Send className="h-4 w-4 text-cyan-300" />
                    <span>{lang === 'en' ? 'Open Telegram Channel' : 'Telegram Channel ဖွင့်မည်'}</span>
                  </span>
                  <ExternalLink className="h-4 w-4 text-cyan-300" />
                </button>
              )}
              {resolvedGroupLink && (
                <button
                  type="button"
                  onClick={() => {
                    setSupportSheetOpen(false);
                    openTelegramTarget(resolvedGroupLink);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl bg-indigo-500/20 px-4 py-3.5 text-left text-sm font-bold text-indigo-100 ring-1 ring-indigo-400/35 hover:bg-indigo-500/30 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <span className="flex items-center gap-2.5">
                    <Users className="h-4 w-4 text-indigo-300" />
                    <span>{lang === 'en' ? 'Open Telegram Group' : 'Telegram Group ဖွင့်မည်'}</span>
                  </span>
                  <ExternalLink className="h-4 w-4 text-indigo-300" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSupportSheetOpen(false)}
              className="w-full rounded-2xl clear-glass-control py-2.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              {t.cancelBtn}
            </button>
          </div>
        </div>
      )}

      {/* Owner Dashboard Modal (Strictly hidden from buyers; opened via 5 taps on logo + PIN 7777) */}
      {ownerModalOpen && (
        <OwnerDashboard
          products={products}
          orders={orders}
          topupRequests={topupRequests}
          stats={stats}
          userProfile={userProfile}
          userWallets={userWallets}
          coinLedger={coinLedger}
          lang={lang}
          onChangeLanguage={handleChangeLanguage}
          onClose={() => setOwnerModalOpen(false)}
          onUpdateStatus={updateOrderStatus}
          onApproveTopup={approveTopupRequest}
          onRejectTopup={rejectTopupRequest}
          onAdjustCoins={adjustCoins}
          onBanUser={banUser}
          onUnbanUser={unbanUser}
          onAddProduct={addProduct}
          onDeleteProduct={deleteProduct}
          onUpdateUserProfile={updateUserProfile}
          onExportBackup={exportBackupJson}
          onImportBackup={importBackupJson}
          onOpenGlassTuner={() => {
            setOwnerModalOpen(false);
            setScreenMode('tuner');
          }}
          onLogoutOwner={() => {
            setOwnerMode(false);
            setOwnerModalOpen(false);
          }}
        />
      )}

      {/* Owner PIN Prompt Modal */}
      {pinPromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label={t.closeAria}
            onClick={() => setPinPromptOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-md cursor-pointer"
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl clear-glass-sheet p-6 text-slate-100 shadow-2xl">
            <div className="space-y-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl clear-glass-control text-amber-400">
                <Lock className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-white">{t.pinTitle}</h3>
              <p className="text-xs text-slate-400">{t.pinSub}</p>
            </div>

            <form onSubmit={handleVerifyPin} className="mt-5 space-y-4">
              <input
                type="password"
                maxLength={6}
                value={ownerPinInput}
                onChange={(e) => {
                  setOwnerPinInput(e.target.value);
                  setPinError(false);
                }}
                placeholder={t.pinPlaceholder}
                autoFocus
                className="w-full rounded-2xl border border-white/15 bg-slate-950 px-4 py-3 text-center font-mono text-lg tracking-widest text-white placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
              />

              {pinError && <p className="text-center text-xs text-rose-400">{t.pinError}</p>}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPinPromptOpen(false)}
                  className="w-1/2 rounded-2xl clear-glass-control py-3 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer active:scale-95"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="w-1/2 rounded-2xl bg-cyan-500 py-3 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer shadow-lg active:scale-95"
                >
                  {t.confirmBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

