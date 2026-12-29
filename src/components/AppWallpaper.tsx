import { memo } from 'react';
import type { WallpaperPreset } from '../types';

export interface WallpaperOption {
  id: Exclude<WallpaperPreset, 'custom'>;
  label: string;
  preview: string;
}

export const WALLPAPER_PRESETS: WallpaperOption[] = [
  {
    id: 'aurora',
    label: 'Aurora',
    preview:
      'radial-gradient(circle at 18% 12%, #d946ef 0%, transparent 45%), radial-gradient(circle at 86% 24%, #06b6d4 0%, transparent 48%), radial-gradient(circle at 20% 68%, #10b981 0%, transparent 45%), radial-gradient(circle at 82% 88%, #f59e0b 0%, transparent 48%), #060914',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    preview:
      'radial-gradient(circle at 15% 15%, #fbbf24 0%, transparent 46%), radial-gradient(circle at 85% 28%, #f43f5e 0%, transparent 48%), radial-gradient(circle at 30% 80%, #8b5cf6 0%, transparent 50%), radial-gradient(circle at 85% 88%, #f97316 0%, transparent 45%), #14081c',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    preview:
      'radial-gradient(circle at 20% 18%, #38bdf8 0%, transparent 48%), radial-gradient(circle at 82% 22%, #6366f1 0%, transparent 48%), radial-gradient(circle at 18% 82%, #0d9488 0%, transparent 46%), radial-gradient(circle at 84% 78%, #2563eb 0%, transparent 48%), #040a18',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    preview:
      'radial-gradient(circle at 18% 16%, #34d399 0%, transparent 45%), radial-gradient(circle at 85% 30%, #14b8a6 0%, transparent 48%), radial-gradient(circle at 24% 84%, #84cc16 0%, transparent 44%), radial-gradient(circle at 82% 85%, #0ea5e9 0%, transparent 48%), #041310',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    preview:
      'radial-gradient(circle at 20% 14%, #6366f1 0%, transparent 44%), radial-gradient(circle at 82% 26%, #ec4899 0%, transparent 44%), radial-gradient(circle at 50% 85%, #3b82f6 0%, transparent 48%), #05070f',
  },
];

interface AppWallpaperProps {
  preset?: WallpaperPreset;
  customImageUrl?: string;
}

function isSafeWallpaperSrc(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const AppWallpaper = memo(function AppWallpaper({
  preset = 'aurora',
  customImageUrl,
}: AppWallpaperProps) {
  const showCustom = preset === 'custom' && isSafeWallpaperSrc(customImageUrl);
  const activePreset =
    WALLPAPER_PRESETS.find((item) => item.id === preset) ?? WALLPAPER_PRESETS[0];

  return (
    <div
      aria-hidden="true"
      data-testid="app-wallpaper"
      data-preset={showCustom ? 'custom' : activePreset.id}
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      style={{
        transform: 'translateZ(0)',
        background: showCustom ? '#050814' : activePreset.preview,
      }}
    >
      {showCustom && (
        <>
          <img
            src={customImageUrl}
            alt=""
            decoding="async"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/25 to-black/45" />
        </>
      )}

      {/* Subtle architectural grid lines for clean Liquid Glass refraction feedback (zero blur cost) */}
      <div
        className="absolute inset-0"
        style={{
          opacity: showCustom ? 0.04 : 0.075,
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />
    </div>
  );
});
