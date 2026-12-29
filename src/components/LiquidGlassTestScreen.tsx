import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Eye,
  Home,
  RotateCcw,
  Save,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  User,
} from 'lucide-react';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { RefractiveTabBar, type RefractiveTabItem } from './RefractiveTabBar';
import { ShopLogo } from './ShopLogo';
import type { SavedGlassSettings } from '../hooks/useStoreData';
import {
  computeChannelScales,
  DEFAULT_GLASS_PARAMS,
  DEFAULT_LENS_MAGNIFICATION,
  DEFAULT_RIM_DIRECTION,
  formatTunedConfig,
  supportsSvgBackdropFilter,
  type LiquidGlassParams,
} from '../utils/liquidGlassMath';

type TestTab = 'store' | 'orders' | 'profile' | 'tune';
type BackdropPreset = 'aurora' | 'stripes' | 'sunset';

const TAB_ITEMS: RefractiveTabItem<TestTab>[] = [
  { id: 'store', label: 'စတိုး', icon: Home },
  { id: 'orders', label: 'အော်ဒါ', icon: ShoppingBag },
  { id: 'profile', label: 'ကိုယ်ပိုင်', icon: User },
  { id: 'tune', label: 'ချိန်ညှိ', icon: SlidersHorizontal },
];

const TEST_CHIPS = [
  { id: 'all', label: 'အားလုံး' },
  { id: 'premium', label: 'ပရီမီယံ' },
  { id: 'stars', label: 'Stars' },
  { id: 'ton', label: 'TON' },
  { id: 'boost', label: 'Boost' },
];

interface LiquidGlassTestScreenProps {
  storeName: string;
  storeLogoEmoji: string;
  storeLogoImageUrl?: string;
  balanceCoins: number;
  initialGlassSettings?: SavedGlassSettings;
  onSaveGlassSettings?: (next: SavedGlassSettings) => void;
  onOpenStoreApp: () => void;
}

export function LiquidGlassTestScreen({
  storeName,
  storeLogoEmoji,
  storeLogoImageUrl,
  balanceCoins,
  initialGlassSettings,
  onSaveGlassSettings,
  onOpenStoreApp,
}: LiquidGlassTestScreenProps) {
  const [params, setParams] = useState<LiquidGlassParams>(
    initialGlassSettings?.params ?? DEFAULT_GLASS_PARAMS
  );
  const [lensMagnification, setLensMagnification] = useState(
    initialGlassSettings?.lensMagnification ?? DEFAULT_LENS_MAGNIFICATION
  );
  const [rimDirection, setRimDirection] = useState<-1 | 1>(
    initialGlassSettings?.rimDirection ?? DEFAULT_RIM_DIRECTION
  );
  const [activeTab, setActiveTab] = useState<TestTab>('tune');
  const [activeChip, setActiveChip] = useState('premium');
  const [backdrop, setBackdrop] = useState<BackdropPreset>('stripes');
  const [showMap, setShowMap] = useState(false);
  const [previewMapUrl, setPreviewMapUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [svgSupported] = useState(() => supportsSvgBackdropFilter());

  useEffect(() => {
    const tg = window.Telegram?.WebApp as
      | (NonNullable<Window['Telegram']>['WebApp'] & { isVersionAtLeast?: (v: string) => boolean })
      | undefined;
    try {
      tg?.ready?.();
      tg?.expand?.();
      if (tg?.isVersionAtLeast?.('7.7')) {
        tg?.disableVerticalSwipes?.();
      }
    } catch {
      /* ignore outside Telegram */
    }
  }, []);

  const scales = computeChannelScales(params.scale, params.chromaticAberration);

  const handleMapGenerated = useCallback((url: string) => {
    setPreviewMapUrl(url);
  }, []);

  const handleCopy = async () => {
    const payload = formatTunedConfig(params) + `\n// lensMagnification: ${lensMagnification}, rimDirection: ${rimDirection}`;
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      /* ignore clipboard error on restricted WebView */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = () => {
    onSaveGlassSettings?.({
      params,
      lensMagnification,
      rimDirection,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleReset = () => {
    setParams(DEFAULT_GLASS_PARAMS);
    setLensMagnification(DEFAULT_LENS_MAGNIFICATION);
    setRimDirection(DEFAULT_RIM_DIRECTION);
    onSaveGlassSettings?.({
      params: DEFAULT_GLASS_PARAMS,
      lensMagnification: DEFAULT_LENS_MAGNIFICATION,
      rimDirection: DEFAULT_RIM_DIRECTION,
    });
  };

  const updateParam = <K extends keyof LiquidGlassParams>(key: K, value: LiquidGlassParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="relative min-h-screen overflow-x-clip text-white font-sans pb-32 select-none">
      {/* High-contrast colorful backdrop layer behind everything so refraction bends unmistakably */}
      <div
        aria-hidden="true"
        data-testid="backdrop-layer"
        data-preset={backdrop}
        className={`fixed inset-0 z-0 overflow-hidden ${
          backdrop === 'stripes'
            ? 'bg-[#090d1a]'
            : backdrop === 'sunset'
            ? 'bg-[#1a0918]'
            : 'bg-[#060918]'
        }`}
      >
        {backdrop === 'aurora' && (
          <>
            <div className="absolute -top-24 -left-16 h-[380px] w-[380px] rounded-full bg-gradient-to-br from-fuchsia-500 via-pink-500 to-orange-400 opacity-90" />
            <div className="absolute top-[18%] -right-24 h-[400px] w-[400px] rounded-full bg-gradient-to-bl from-cyan-300 via-sky-500 to-blue-700 opacity-90" />
            <div className="absolute top-[48%] -left-20 h-[360px] w-[360px] rounded-full bg-gradient-to-tr from-emerald-300 via-teal-400 to-cyan-500 opacity-85" />
            <div className="absolute bottom-[-80px] right-[8%] h-[360px] w-[360px] rounded-full bg-gradient-to-tl from-amber-300 via-orange-500 to-rose-600 opacity-90" />
            <div
              className="absolute inset-0 opacity-35"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(125deg, rgba(255,255,255,0.6) 0px, rgba(255,255,255,0.6) 3px, transparent 3px, transparent 28px)',
              }}
            />
          </>
        )}

        {backdrop === 'stripes' && (
          <>
            {/* Vibrant diagonal rainbow bars + crisp optical grid lines */}
            <div
              className="absolute -inset-[20%]"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(135deg, #ff2d78 0px, #ff2d78 36px, #ff8a00 36px, #ff8a00 72px, #ffe600 72px, #ffe600 108px, #00e5a0 108px, #00e5a0 144px, #00b8ff 144px, #00b8ff 180px, #6c5ce7 180px, #6c5ce7 216px)',
                opacity: 0.92,
              }}
            />
            <div
              className="absolute inset-0 opacity-50"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.9) 2px, transparent 2px), linear-gradient(to bottom, rgba(255,255,255,0.9) 2px, transparent 2px)',
                backgroundSize: '36px 36px',
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/40" />
          </>
        )}

        {backdrop === 'sunset' && (
          <>
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 20% 15%, #ffda3a 0%, #ff6b35 32%, #d62872 62%, #24144b 100%)',
              }}
            />
            <div className="absolute top-[12%] right-[8%] h-48 w-48 rounded-full bg-gradient-to-b from-cyan-300 to-blue-600 shadow-2xl" />
            <div className="absolute top-[42%] left-[6%] h-40 w-40 rounded-3xl rotate-12 bg-gradient-to-br from-lime-300 to-emerald-500" />
            <div className="absolute bottom-[18%] right-[12%] h-52 w-52 rounded-full bg-gradient-to-tr from-yellow-200 via-pink-500 to-violet-600" />
            <div
              className="absolute inset-0 opacity-45"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(0deg, rgba(255,255,255,0.55) 0px, rgba(255,255,255,0.55) 2px, transparent 2px, transparent 24px)',
              }}
            />
          </>
        )}
      </div>

      {/* Sticky Refractive Liquid Glass Header */}
      <div className="sticky top-0 z-30 px-3 pt-3 pb-2">
        <LiquidGlassSurface
          as="header"
          data-testid="glass-header"
          params={params}
          borderRadius="pill"
          rimDirection={rimDirection}
          onMapGenerated={handleMapGenerated}
          tint="rgba(255, 255, 255, 0.06)"
          className="mx-auto flex h-[56px] max-w-lg items-center justify-between gap-2 px-3"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <ShopLogo
              emoji={storeLogoEmoji}
              imageUrl={storeLogoImageUrl}
              alt={storeName}
              sizeClass="h-9 w-9"
              emojiClass="text-lg"
              className="bg-black/25"
            />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                {storeName}
              </h1>
              <p className="truncate text-[10px] font-medium text-white/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                Liquid Glass စမ်းသပ်ခွက်
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1.5 font-mono text-[11px] font-bold text-amber-200">
              <Coins className="h-3.5 w-3.5 text-amber-300" />
              {balanceCoins}
            </span>
            <button
              type="button"
              onClick={onOpenStoreApp}
              aria-label="စတိုးသို့ သွားရန်"
              className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-1.5 text-[11px] font-semibold text-white active:scale-95 transition-transform cursor-pointer"
            >
              <Store className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">စတိုး</span>
            </button>
          </div>
        </LiquidGlassSurface>
      </div>

      {/* Scrollable foreground content passing right under the header & floating tab bar */}
      <main className="relative z-10 mx-auto max-w-lg space-y-5 px-4 pt-3">
        {/* Refractive Category Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
          {TEST_CHIPS.map((chip) => {
            const active = activeChip === chip.id;
            return (
              <LiquidGlassSurface
                key={chip.id}
                as="button"
                type="button"
                onClick={() => setActiveChip(chip.id)}
                params={{
                  ...params,
                  rimWidth: Math.min(params.rimWidth, 16),
                }}
                borderRadius="pill"
                rimDirection={rimDirection}
                tint={active ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.05)'}
                className="shrink-0 px-4 py-2 text-xs font-bold text-white cursor-pointer active:scale-95 transition-transform"
              >
                <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">{chip.label}</span>
              </LiquidGlassSurface>
            );
          })}
        </div>

        {/* Main Refractive Action Buttons Row */}
        <div className="grid grid-cols-2 gap-3">
          <LiquidGlassSurface
            as="button"
            type="button"
            onClick={() => setBackdrop((b) => (b === 'stripes' ? 'aurora' : b === 'aurora' ? 'sunset' : 'stripes'))}
            params={params}
            borderRadius={26}
            rimDirection={rimDirection}
            tint="rgba(255, 255, 255, 0.08)"
            className="flex h-14 items-center justify-center gap-2 px-4 text-sm font-bold text-white cursor-pointer active:scale-95 transition-transform"
          >
            <Sparkles className="h-4 w-4 text-amber-200 drop-shadow" />
            <span className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]">နောက်ခံပြောင်း</span>
          </LiquidGlassSurface>

          <LiquidGlassSurface
            as="button"
            type="button"
            onClick={() => setShowMap((v) => !v)}
            params={params}
            borderRadius={26}
            rimDirection={rimDirection}
            tint="rgba(255, 255, 255, 0.08)"
            className="flex h-14 items-center justify-center gap-2 px-4 text-sm font-bold text-white cursor-pointer active:scale-95 transition-transform"
          >
            <Eye className="h-4 w-4 text-cyan-200 drop-shadow" />
            <span className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]">
              {showMap ? 'Map ဖျောက်' : 'Map ကြည့်'}
            </span>
          </LiquidGlassSurface>
        </div>

        {/* Optional Displacement Map Preview */}
        {showMap && previewMapUrl && (
          <div className="rounded-3xl bg-black/55 p-4 backdrop-blur-md space-y-2 shadow-2xl">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Canvas Displacement Map (R=X, G=Y, B=Rim)</span>
              <span className="font-mono text-cyan-300">neutral = 128</span>
            </div>
            <img
              src={previewMapUrl}
              alt="Generated displacement map"
              className="h-16 w-full rounded-full object-fill bg-black/40"
            />
          </div>
        )}

        {/* High-contrast Tuning Panel */}
        <section
          aria-label="Liquid Glass ချိန်ညှိကိရိယာ"
          className="rounded-[30px] bg-slate-950/72 p-5 shadow-2xl space-y-4 backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">ဖန်သားကွေးညွှတ်မှု ချိန်ညှိရန်</h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {svgSupported
                  ? 'SVG feDisplacementMap + RGB Chromatic Aberration အသက်ဝင်နေသည်'
                  : 'iOS Fallback: Blur + Saturate mode (Android Chrome တွင် ဖွင့်ပါ)'}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 font-mono text-[10px] font-bold text-cyan-200">
              R{scales.r} G{scales.g} B{scales.b}
            </span>
          </div>

          {/* Scale Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-scale" className="font-semibold text-white">
                Refraction Scale (ကွေးအား)
              </label>
              <span data-testid="readout-scale" className="font-mono font-bold text-cyan-300">
                {params.scale}
              </span>
            </div>
            <input
              id="slider-scale"
              type="range"
              min={0}
              max={150}
              step={1}
              value={params.scale}
              onChange={(e) => updateParam('scale', Number(e.target.value))}
              className="lg-slider w-full"
            />
          </div>

          {/* Rim Width Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-rim" className="font-semibold text-white">
                Rim Width (အနားဘောင်အကျယ်)
              </label>
              <span data-testid="readout-rim" className="font-mono font-bold text-cyan-300">
                {params.rimWidth}px
              </span>
            </div>
            <input
              id="slider-rim"
              type="range"
              min={4}
              max={40}
              step={1}
              value={params.rimWidth}
              onChange={(e) => updateParam('rimWidth', Number(e.target.value))}
              className="lg-slider w-full"
            />
          </div>

          {/* Blur Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-blur" className="font-semibold text-white">
                Blur (မှုန်ဝါးမှု · 1–3px အကြံပြု)
              </label>
              <span data-testid="readout-blur" className="font-mono font-bold text-cyan-300">
                {params.blur.toFixed(2)}px
              </span>
            </div>
            <input
              id="slider-blur"
              type="range"
              min={0}
              max={6}
              step={0.25}
              value={params.blur}
              onChange={(e) => updateParam('blur', Number(e.target.value))}
              className="lg-slider w-full"
            />
          </div>

          {/* Chromatic Aberration Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-aberration" className="font-semibold text-white">
                Chromatic Aberration (RGB အရောင်ကွဲ)
              </label>
              <span data-testid="readout-aberration" className="font-mono font-bold text-pink-300">
                {params.chromaticAberration}
              </span>
            </div>
            <input
              id="slider-aberration"
              type="range"
              min={0}
              max={24}
              step={1}
              value={params.chromaticAberration}
              onChange={(e) => updateParam('chromaticAberration', Number(e.target.value))}
              className="lg-slider w-full"
            />
          </div>

          {/* Specular Intensity Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-specular" className="font-semibold text-white">
                Specular Rim (အလင်းပြန်တောက်ပမှု)
              </label>
              <span className="font-mono font-bold text-amber-300">
                {Math.round(params.specularIntensity * 100)}%
              </span>
            </div>
            <input
              id="slider-specular"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={params.specularIntensity}
              onChange={(e) => updateParam('specularIntensity', Number(e.target.value))}
              className="lg-slider w-full"
            />
          </div>

          {/* Lens Magnification Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-lens" className="font-semibold text-white">
                Tab Lens Magnify (မှန်ဘီလူး ချဲ့အား)
              </label>
              <span className="font-mono font-bold text-emerald-300">
                {Math.round(lensMagnification * 100)}%
              </span>
            </div>
            <input
              id="slider-lens"
              type="range"
              min={0}
              max={0.6}
              step={0.02}
              value={lensMagnification}
              onChange={(e) => setLensMagnification(Number(e.target.value))}
              className="lg-slider w-full"
            />
          </div>

          {/* Backdrop Preset & Rim Direction Toggles */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="flex rounded-2xl bg-white/10 p-1">
              <button
                type="button"
                onClick={() => setRimDirection(-1)}
                className={`flex-1 rounded-xl py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                  rimDirection === -1 ? 'bg-white text-slate-950' : 'text-white/75'
                }`}
              >
                Convex
              </button>
              <button
                type="button"
                onClick={() => setRimDirection(1)}
                className={`flex-1 rounded-xl py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                  rimDirection === 1 ? 'bg-white text-slate-950' : 'text-white/75'
                }`}
              >
                Concave
              </button>
            </div>

            <div className="flex rounded-2xl bg-white/10 p-1">
              {(['stripes', 'aurora', 'sunset'] as BackdropPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBackdrop(preset)}
                  className={`flex-1 rounded-xl py-1.5 text-[10px] font-bold capitalize transition-colors cursor-pointer ${
                    backdrop === preset ? 'bg-white text-slate-950' : 'text-white/75'
                  }`}
                >
                  {preset === 'stripes' ? 'Grid' : preset === 'aurora' ? 'Glow' : 'Warm'}
                </button>
              ))}
            </div>
          </div>

          {/* Save / Copy / Reset Actions */}
          <div className="space-y-2 pt-1">
            {onSaveGlassSettings && (
              <button
                type="button"
                data-testid="glass-save-btn"
                onClick={handleSave}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-300 to-indigo-400 px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg shadow-cyan-500/20 active:scale-[0.98] transition-transform cursor-pointer"
              >
                {savedNotice ? <Check className="h-4 w-4 text-emerald-800" /> : <Save className="h-4 w-4" />}
                <span>
                  {savedNotice
                    ? 'သိမ်းဆည်းပြီးပါပြီ! App တစ်ခုလုံး သုံးနေပါပြီ'
                    : 'သိမ်းဆည်းပြီး App တစ်ခုလုံး သုံးမည်'}
                </span>
              </button>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-white/12 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 active:scale-95 transition-all cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-white px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'တန်ဖိုးများ ကူးပြီးပါပြီ!' : 'တန်ဖိုးများ Copy ကူးမည်'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Scrollable Test Strips & Cards so user can scroll vivid shapes directly under the header & tab bar */}
        <section className="space-y-3 pb-10">
          <p className="text-center text-xs font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
            ↑ အပေါ်/အောက် Scroll ဆွဲပြီး Header နဲ့ Tab Bar အနားဘောင် ကွေးညွှတ်မှုကို ကြည့်ပါ ↓
          </p>

          {[
            {
              title: 'Telegram Premium (၁၂ လ)',
              meta: '400 Coins · အလွန်မြန်ဆန်သည်',
              grad: 'from-violet-600 via-fuchsia-500 to-amber-400',
            },
            {
              title: 'Telegram Stars (1,000)',
              meta: '350 Coins · တရားဝင်လက်ဆောင်',
              grad: 'from-amber-400 via-orange-500 to-rose-500',
            },
            {
              title: 'TON Crystal (10 TON)',
              meta: '1,200 Coins · ချက်ချင်းလွှဲပေးမည်',
              grad: 'from-cyan-400 via-blue-500 to-indigo-600',
            },
          ].map((card) => (
            <div
              key={card.title}
              className={`flex items-center justify-between rounded-3xl bg-gradient-to-r ${card.grad} p-4 shadow-xl`}
            >
              <div>
                <p className="text-sm font-extrabold text-white drop-shadow">{card.title}</p>
                <p className="text-xs font-medium text-white/90">{card.meta}</p>
              </div>
              <span className="rounded-full bg-white/25 px-3 py-1 font-mono text-xs font-bold text-white backdrop-blur-sm">
                TEST
              </span>
            </div>
          ))}
        </section>
      </main>

      {/* Fixed Floating Capsule Tab Bar with Draggable, Magnifying, Stretching Lens */}
      <div className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-[max(14px,env(safe-area-inset-bottom))] pt-2 pointer-events-none">
        <div className="pointer-events-auto">
          <RefractiveTabBar
            items={TAB_ITEMS}
            activeId={activeTab}
            onSelect={setActiveTab}
            params={params}
            lensMagnification={lensMagnification}
            rimDirection={rimDirection}
          />
        </div>
      </div>
    </div>
  );
}
