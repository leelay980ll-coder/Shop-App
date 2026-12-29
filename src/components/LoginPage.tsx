import { useEffect, useState } from 'react';
import { ArrowRight, Globe, Loader2, ShieldCheck } from 'lucide-react';
import { AppWallpaper } from './AppWallpaper';
import { UserAvatar } from './UserAvatar';
import { getTranslations } from '../utils/i18n';
import type { AppLanguage, UserProfile, WallpaperPreset } from '../types';

interface LoginPageProps {
  userProfile: UserProfile;
  lang: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onEnterStore: (profilePatch: { fullName: string; username: string }) => void;
}

export function LoginPage({
  userProfile,
  lang,
  onChangeLanguage,
  onEnterStore,
}: LoginPageProps) {
  const t = getTranslations(lang);
  const [progress, setProgress] = useState(0);
  const [fullName, setFullName] = useState(userProfile.fullName);
  const [username, setUsername] = useState(userProfile.username);

  useEffect(() => {
    setFullName(userProfile.fullName);
    setUsername(userProfile.username);
  }, [userProfile.fullName, userProfile.username]);

  // Smooth GPU-friendly 0% -> 100% progress animation before unlocking entry
  useEffect(() => {
    let rafId = 0;
    const durationMs = 1500;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const ratio = Math.min(1, Math.max(0, elapsed / durationMs));
      // Smooth ease-out curve for crisp premium loading feel
      const eased = 1 - Math.pow(1 - ratio, 2.2);
      const pct = Math.min(100, Math.max(0, Math.round(eased * 100)));
      setProgress(pct);
      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const isReady = progress >= 100;
  const bgPreset: WallpaperPreset = userProfile.loginBgPreset || userProfile.wallpaperPreset || 'aurora';
  const bgImageUrl =
    userProfile.loginBgPreset === 'custom'
      ? userProfile.loginBgImageUrl
      : !userProfile.loginBgPreset
      ? userProfile.loginBgImageUrl || userProfile.wallpaperImageUrl
      : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReady) return;
    onEnterStore({
      fullName: fullName.trim() || userProfile.fullName,
      username: username.replace(/^@/, '').trim() || userProfile.username,
    });
  };

  return (
    <div
      data-testid="login-page"
      data-lang={lang}
      data-ready={isReady}
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#060914] px-4 py-8 text-slate-100"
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
        className="relative z-10 w-full max-w-sm rounded-[32px] bg-[#070c1a]/72 p-6 sm:p-7 shadow-2xl ring-1 ring-white/20 backdrop-blur-xl space-y-5"
      >
        {/* Store Identity */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/12 text-3xl shadow-inner ring-1 ring-white/25">
            {userProfile.storeLogoEmoji || '💎'}
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              {userProfile.storeName || 'မြန်မာ Telegram စတိုး'}
            </h1>
            <p className="mt-1 text-xs text-slate-300/90">{t.loginSubtitle}</p>
          </div>
        </div>

        {/* Auto-detected Telegram Avatar Preview */}
        <div className="flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3 ring-1 ring-white/10">
          <UserAvatar
            fullName={fullName || userProfile.fullName}
            photoUrl={userProfile.photoUrl}
            sizeClass="h-12 w-12"
            textClass="text-base"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-white">
              {fullName || userProfile.fullName}
            </p>
            <p className="truncate font-mono text-xs text-cyan-300">
              @{username.replace(/^@/, '') || userProfile.username}
            </p>
          </div>
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
        </div>

        {/* Quick Name / Username Fields */}
        <div className="space-y-3">
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={t.loginNamePh}
            aria-label={t.fullNameLabel}
            className="w-full rounded-2xl border border-white/15 bg-slate-950/65 px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={t.loginUsernamePh}
            aria-label={t.usernameLabel}
            className="w-full rounded-2xl border border-white/15 bg-slate-950/65 px-4 py-3 font-mono text-sm text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
          />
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

        {/* Unlockable Enter Store Button (active ONLY when progress reaches 100%) */}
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
      </form>
    </div>
  );
}
