import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, Globe, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { AppWallpaper } from './AppWallpaper';
import { UserAvatar } from './UserAvatar';
import { ShopLogo } from './ShopLogo';
import { getTranslations } from '../utils/i18n';
import { normalizeSupportLink } from '../utils/storeConfig';
import type { AppLanguage, UserProfile, WallpaperPreset } from '../types';

interface LoginPageProps {
  userProfile: UserProfile;
  hasTelegramAuth: boolean;
  lang: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onEnterStore: () => void;
}

export function LoginPage({
  userProfile,
  hasTelegramAuth,
  lang,
  onChangeLanguage,
  onEnterStore,
}: LoginPageProps) {
  const t = getTranslations(lang);
  const [progress, setProgress] = useState(0);

  // Smooth GPU-friendly 0% -> 100% progress animation ONLY when a real Telegram account is verified
  useEffect(() => {
    if (!hasTelegramAuth) {
      setProgress(0);
      return;
    }

    let rafId = 0;
    const durationMs = 1500;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const ratio = Math.min(1, Math.max(0, elapsed / durationMs));
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      const pct = Math.min(100, Math.max(0, Math.round(eased * 100)));
      setProgress(pct);
      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hasTelegramAuth]);

  const isReady = hasTelegramAuth && progress >= 100;
  const bgPreset: WallpaperPreset = userProfile.loginBgPreset || userProfile.wallpaperPreset || 'aurora';
  const bgImageUrl =
    userProfile.loginBgPreset === 'custom'
      ? userProfile.loginBgImageUrl
      : !userProfile.loginBgPreset
      ? userProfile.loginBgImageUrl || userProfile.wallpaperImageUrl
      : '';

  const normalizedSupport = normalizeSupportLink(userProfile.supportLink);
  const supportBotLink = normalizedSupport.startsWith('https://t.me/') ? normalizedSupport : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReady) return;
    onEnterStore();
  };

  return (
    <div
      data-testid="login-page"
      data-lang={lang}
      data-tg-auth={hasTelegramAuth}
      data-ready={isReady}
      className="relative flex min-h-screen flex-col items-center justify-center overflow-x-clip overflow-y-auto bg-[#060914] px-4 py-8 text-slate-100"
    >
      {/* Owner-customizable Login Page background (zero slow blur layers) */}
      <AppWallpaper preset={bgPreset} customImageUrl={bgImageUrl} />

      {/* Top right compact language toggle */}
      <div className="fixed top-[max(14px,env(safe-area-inset-top))] right-4 z-20">
        <button
          type="button"
          data-testid="login-lang-toggle"
          onClick={() => onChangeLanguage(lang === 'my' ? 'en' : 'my')}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-xs font-bold text-cyan-100 ring-1 ring-white/25 backdrop-blur-md cursor-pointer active:scale-95 transition-transform"
        >
          <Globe className="h-3.5 w-3.5 text-cyan-300" />
          <span>{t.langToggleLabel}</span>
        </button>
      </div>

      {/* Main Liquid Glass Login Card */}
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-sm rounded-[32px] bg-[#070c1a]/75 p-6 sm:p-7 shadow-2xl ring-1 ring-white/20 backdrop-blur-xl space-y-5"
      >
        {/* Store Identity */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <ShopLogo
            emoji={userProfile.storeLogoEmoji}
            imageUrl={userProfile.storeLogoImageUrl}
            alt={userProfile.storeName || 'Shop logo'}
            sizeClass="h-16 w-16"
            emojiClass="text-3xl"
            className="rounded-3xl ring-1 ring-white/25"
          />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              {userProfile.storeName || 'မြန်မာ Telegram စတိုး'}
            </h1>
            <p className="mt-1 text-xs text-slate-300/90">{t.loginSubtitle}</p>
          </div>
        </div>

        {!hasTelegramAuth ? (
          /* Strict Telegram-only gate: NO fake account, NO avatar, NO inputs shown */
          <div
            data-testid="login-tg-required-panel"
            className="space-y-4 rounded-2xl border border-amber-400/30 bg-amber-500/[0.08] p-4 text-center"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-white">{t.loginTgRequiredTitle}</p>
              <p className="text-xs leading-relaxed text-slate-300">{t.loginTgRequiredSub}</p>
            </div>
            {supportBotLink && (
              <a
                href={supportBotLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 text-sm font-extrabold text-slate-950 shadow-lg shadow-cyan-500/20 active:scale-[0.98] transition-transform"
              >
                <span>{t.loginTgOpenBtn}</span>
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
        ) : (
          /* Real Telegram account verified -> show real profile & run 0% -> 100% gate */
          <>
            <div
              data-testid="login-real-user-card"
              className="flex items-center gap-3 rounded-2xl bg-white/[0.07] p-3.5 ring-1 ring-emerald-400/30"
            >
              <UserAvatar
                fullName={userProfile.fullName}
                photoUrl={userProfile.photoUrl}
                sizeClass="h-14 w-14"
                textClass="text-lg"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{userProfile.fullName}</p>
                {userProfile.username && (
                  <p className="truncate font-mono text-xs text-cyan-300">
                    @{userProfile.username}
                  </p>
                )}
                <p className="mt-0.5 flex items-center gap-1 text-[10.5px] font-semibold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.loginTgVerifiedBadge}</span>
                </p>
              </div>
            </div>

            {/* GPU-Smooth 0% -> 100% Progress Gate */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-slate-200">
                  {!isReady && <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />}
                  <span>{isReady ? t.loginReadyLabel : t.loginLoadingLabel}</span>
                </span>
                <span
                  data-testid="login-progress-text"
                  className="font-mono text-sm font-bold text-cyan-300 tabular-nums"
                >
                  {progress}%
                </span>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10 ring-1 ring-white/15">
                <div
                  data-testid="login-progress-bar"
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-fuchsia-400 will-change-transform"
                  style={{
                    transform: `scaleX(${progress / 100})`,
                  }}
                />
              </div>
            </div>

            {/* Unlockable Enter Store Button (active ONLY when real TG auth + 100%) */}
            <button
              type="submit"
              data-testid="login-enter-btn"
              disabled={!isReady}
              className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold transition-transform duration-150 ${
                isReady
                  ? 'bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 text-slate-950 shadow-lg shadow-cyan-500/25 cursor-pointer active:scale-[0.98]'
                  : 'bg-white/10 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span>{isReady ? t.loginEnterBtn : `${t.loginWaitBtn} (${progress}%)`}</span>
              {isReady && <ArrowRight className="h-4 w-4" />}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
