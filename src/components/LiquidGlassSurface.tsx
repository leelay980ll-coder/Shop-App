import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  computeChannelScales,
  generateDisplacementBuffer,
  supportsSvgBackdropFilter,
  type LiquidGlassParams,
} from '../utils/liquidGlassMath';

export interface LiquidGlassSurfaceProps {
  children: React.ReactNode;
  params: LiquidGlassParams;
  className?: string;
  style?: React.CSSProperties;
  /** Fixed numeric border radius in px, or 'pill' for half of element height */
  borderRadius?: number | 'pill';
  /** 0 = flat center (header/chips/buttons/tab bar), >0 = convex dome magnification (lens) */
  lensMagnification?: number;
  /** -1 = convex rim pulling inward, 1 = concave rim pushing outward */
  rimDirection?: -1 | 1;
  /** Optional subtle surface tint (kept very low so glass stays crystal clear) */
  tint?: string;
  /**
   * 'full' = real SVG feImage + 3-channel RGB feDisplacementMap refraction (use on persistent chrome: header, tab bar, lens).
   * 'lite' = ultra-fast GPU-friendly specular glass with zero SVG filter passes (use on repeated/scrolled chips and buttons for smooth 60-120fps).
   */
  quality?: 'full' | 'lite';
  /** Render as a specific semantic wrapper element */
  as?: 'div' | 'header' | 'nav' | 'section' | 'button';
  id?: string;
  role?: string;
  'aria-label'?: string;
  'data-testid'?: string;
  onClick?: React.MouseEventHandler<HTMLElement>;
  onPointerDown?: React.PointerEventHandler<HTMLElement>;
  onPointerMove?: React.PointerEventHandler<HTMLElement>;
  onPointerUp?: React.PointerEventHandler<HTMLElement>;
  onPointerCancel?: React.PointerEventHandler<HTMLElement>;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  /** Override auto-detection of SVG backdrop-filter support */
  forceSvgFilter?: boolean;
  /** Emit generated data URL (useful for visual map preview in tuner screen) */
  onMapGenerated?: (dataUrl: string, size: { width: number; height: number }) => void;
}

const mapCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 60;

function getOrGenerateDisplacementUrl(
  width: number,
  height: number,
  borderRadius: number,
  rimWidth: number,
  lensMagnification: number,
  rimDirection: -1 | 1
): string {
  const qw = Math.max(8, Math.round(width / 2) * 2);
  const qh = Math.max(8, Math.round(height / 2) * 2);
  // Keep canvas displacement map compact (max 360px) for fast Android memory & rendering
  const scaleFactor = Math.min(1, 360 / Math.max(qw, qh));
  const cw = Math.max(8, Math.round(qw * scaleFactor));
  const ch = Math.max(8, Math.round(qh * scaleFactor));
  const cRadius = borderRadius * scaleFactor;
  const cRim = rimWidth * scaleFactor;

  const key = `${cw}x${ch}|r${cRadius.toFixed(1)}|rim${cRim.toFixed(1)}|mag${lensMagnification.toFixed(2)}|dir${rimDirection}`;
  const cached = mapCache.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const buffer = generateDisplacementBuffer({
    width: cw,
    height: ch,
    borderRadius: cRadius,
    rimWidth: cRim,
    lensMagnification,
    rimDirection,
  });

  const imgData = new ImageData(new Uint8ClampedArray(buffer), cw, ch);
  ctx.putImageData(imgData, 0, 0);
  const url = canvas.toDataURL('image/png');

  if (mapCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = mapCache.keys().next().value;
    if (firstKey) mapCache.delete(firstKey);
  }
  mapCache.set(key, url);
  return url;
}

const LiquidGlassSurfaceInner = function LiquidGlassSurface({
  children,
  params,
  className = '',
  style,
  borderRadius = 24,
  lensMagnification = 0,
  rimDirection = -1,
  tint = 'rgba(255, 255, 255, 0.045)',
  quality = 'full',
  as: Tag = 'div',
  id,
  role,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  type,
  disabled,
  forceSvgFilter = false,
  onMapGenerated,
}: LiquidGlassSurfaceProps) {
  const rawId = useId();
  const baseFilterId = useMemo(
    () => `lg-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [rawId]
  );
  const hostRef = useRef<HTMLElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const isFullQuality = quality === 'full';

  const [useSvg, setUseSvg] = useState<boolean>(() =>
    isFullQuality ? (forceSvgFilter ? true : supportsSvgBackdropFilter()) : false
  );

  useEffect(() => {
    setUseSvg(isFullQuality ? (forceSvgFilter ? true : supportsSvgBackdropFilter()) : false);
  }, [isFullQuality, forceSvgFilter]);

  useEffect(() => {
    if (!isFullQuality) return;
    const el = hostRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      if (nextW > 0 && nextH > 0) {
        setSize((prev) =>
          Math.abs(prev.width - nextW) > 1 || Math.abs(prev.height - nextH) > 1
            ? { width: nextW, height: nextH }
            : prev
        );
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullQuality]);

  const effectiveRadius = useMemo(() => {
    if (borderRadius === 'pill') {
      return size.height > 0 ? size.height / 2 : 999;
    }
    return borderRadius;
  }, [borderRadius, size.height]);

  const mapUrl = useMemo(() => {
    if (!useSvg || size.width <= 0 || size.height <= 0) return '';
    return getOrGenerateDisplacementUrl(
      size.width,
      size.height,
      effectiveRadius,
      params.rimWidth,
      lensMagnification,
      rimDirection
    );
  }, [useSvg, size.width, size.height, effectiveRadius, params.rimWidth, lensMagnification, rimDirection]);

  useEffect(() => {
    if (onMapGenerated && mapUrl && size.width > 0 && size.height > 0) {
      onMapGenerated(mapUrl, size);
    }
  }, [onMapGenerated, mapUrl, size]);

  const scales = useMemo(
    () => computeChannelScales(params.scale, params.chromaticAberration),
    [params.scale, params.chromaticAberration]
  );

  const hasAberration = params.chromaticAberration > 0.2;

  const filterId = useMemo(() => {
    if (!useSvg) return '';
    const rev = `${Math.round(params.scale)}-${Math.round(params.rimWidth)}-${Math.round(params.blur * 10)}-${Math.round(params.chromaticAberration * 10)}-${Math.round(lensMagnification * 100)}-${rimDirection < 0 ? 'i' : 'o'}-${size.width}x${size.height}`;
    return `${baseFilterId}-${rev}`;
  }, [
    useSvg,
    baseFilterId,
    params.scale,
    params.rimWidth,
    params.blur,
    params.chromaticAberration,
    lensMagnification,
    rimDirection,
    size.width,
    size.height,
  ]);

  const cssRadius = borderRadius === 'pill' ? 9999 : borderRadius;
  const specular = Math.max(0, Math.min(1, params.specularIntensity));

  // 'full' uses real SVG feDisplacementMap; 'lite' uses zero/minimal GPU blur so scrolling stays 60-120fps
  const backdropValue = isFullQuality
    ? useSvg && mapUrl
      ? `url(#${filterId})`
      : `blur(${Math.max(4, params.blur * 2.5)}px) saturate(${Math.round(params.saturation * 100)}%)`
    : undefined;

  const Component = Tag as React.ElementType;

  return (
    <Component
      ref={hostRef}
      id={id}
      role={role}
      aria-label={ariaLabel}
      data-testid={dataTestId}
      data-liquid-quality={quality}
      data-liquid-filter={isFullQuality && useSvg && mapUrl ? filterId : isFullQuality ? 'fallback' : 'lite'}
      data-refraction-ready={Boolean(isFullQuality && useSvg && mapUrl)}
      type={Tag === 'button' ? (type ?? 'button') : undefined}
      disabled={Tag === 'button' ? disabled : undefined}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={`lg-surface relative overflow-hidden ${isFullQuality ? 'lg-gpu' : ''} ${className}`}
      style={{
        borderRadius: cssRadius,
        backgroundColor: tint,
        ...(backdropValue
          ? {
              backdropFilter: backdropValue,
              WebkitBackdropFilter: backdropValue,
            }
          : {}),
        boxShadow: isFullQuality
          ? [
              `inset 1px 1.5px 1px rgba(255, 255, 255, ${(0.58 * specular).toFixed(2)})`,
              `inset -1px -1px 1px rgba(255, 255, 255, ${(0.26 * specular).toFixed(2)})`,
              `inset 0 0 12px rgba(255, 255, 255, ${(0.08 * specular).toFixed(2)})`,
              `0 10px 26px rgba(0, 0, 0, 0.32)`,
            ].join(', ')
          : [
              `inset 1px 1px 0 rgba(255, 255, 255, ${(0.45 * specular).toFixed(2)})`,
              `inset -1px -1px 0 rgba(255, 255, 255, ${(0.18 * specular).toFixed(2)})`,
              `0 4px 14px rgba(0, 0, 0, 0.22)`,
            ].join(', '),
        ...style,
      }}
    >
      {isFullQuality && useSvg && mapUrl && size.width > 0 && size.height > 0 && (
        <svg
          aria-hidden="true"
          width={size.width}
          height={size.height}
          className="pointer-events-none"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
        >
          <defs>
            <filter
              id={filterId}
              x={0}
              y={0}
              width={size.width}
              height={size.height}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={mapUrl}
                x={0}
                y={0}
                width={size.width}
                height={size.height}
                preserveAspectRatio="none"
                result="dispMap"
              />

              {params.blur > 0.05 ? (
                <feGaussianBlur
                  in="SourceGraphic"
                  stdDeviation={params.blur}
                  edgeMode="duplicate"
                  result="softSource"
                />
              ) : (
                <feOffset in="SourceGraphic" dx={0} dy={0} result="softSource" />
              )}

              {hasAberration ? (
                <>
                  <feDisplacementMap
                    in="softSource"
                    in2="dispMap"
                    scale={scales.r}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispR"
                  />
                  <feColorMatrix
                    in="dispR"
                    type="matrix"
                    values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                    result="chanR"
                  />

                  <feDisplacementMap
                    in="softSource"
                    in2="dispMap"
                    scale={scales.g}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispG"
                  />
                  <feColorMatrix
                    in="dispG"
                    type="matrix"
                    values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                    result="chanG"
                  />

                  <feDisplacementMap
                    in="softSource"
                    in2="dispMap"
                    scale={scales.b}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispB"
                  />
                  <feColorMatrix
                    in="dispB"
                    type="matrix"
                    values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                    result="chanB"
                  />

                  <feBlend in="chanR" in2="chanG" mode="screen" result="rg" />
                  <feBlend in="rg" in2="chanB" mode="screen" result="displaced" />
                </>
              ) : (
                <feDisplacementMap
                  in="softSource"
                  in2="dispMap"
                  scale={scales.g}
                  xChannelSelector="R"
                  yChannelSelector="G"
                  result="displaced"
                />
              )}

              <feColorMatrix
                in="displaced"
                type="saturate"
                values={String(params.saturation)}
              />
            </filter>
          </defs>
        </svg>
      )}

      {/* Angled specular rim highlight masked cleanly to the thin outer edge */}
      {specular > 0.02 && (
        <span
          aria-hidden="true"
          className={`pointer-events-none ${isFullQuality ? 'lg-specular-rim' : 'lg-specular-rim-lite'}`}
          style={{
            borderRadius: cssRadius,
            opacity: specular,
          }}
        />
      )}

      {/* Subtle diagonal glass sheen */}
      {isFullQuality && specular > 0.02 && (
        <span
          aria-hidden="true"
          className="lg-surface-sheen pointer-events-none"
          style={{
            borderRadius: cssRadius,
            opacity: specular * 0.55,
          }}
        />
      )}

      {children}
    </Component>
  );
};

export const LiquidGlassSurface = memo(LiquidGlassSurfaceInner);
