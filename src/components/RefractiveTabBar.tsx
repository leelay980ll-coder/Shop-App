import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import {
  computeLensDragState,
  resolveSnapTabIndex,
  type LiquidGlassParams,
} from '../utils/liquidGlassMath';

export interface RefractiveTabItem<T extends string = string> {
  id: T;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface RefractiveTabBarProps<T extends string> {
  items: RefractiveTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  params: LiquidGlassParams;
  lensMagnification?: number;
  rimDirection?: -1 | 1;
  forceSvgFilter?: boolean;
  className?: string;
}

const SNAP_TRANSITION = 'transform 260ms cubic-bezier(0.22, 1.15, 0.36, 1)';

function RefractiveTabBarInner<T extends string>({
  items,
  activeId,
  onSelect,
  params,
  rimDirection = -1,
  forceSvgFilter = false,
  className = '',
}: RefractiveTabBarProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const [trackWidth, setTrackWidth] = useState(320);

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId)
  );

  const [hoverIndex, setHoverIndex] = useState<number>(activeIndex);

  const isDraggingRef = useRef(false);
  const didMoveRef = useRef(false);
  const pointerDownXRef = useRef(0);
  const startIndexRef = useRef(activeIndex);
  const hoverIndexRef = useRef(activeIndex);
  const activeIdRef = useRef(activeId);
  const trackWidthRef = useRef(320);
  const lensLeftRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; t: number; velocity: number }>({
    x: 0,
    t: 0,
    velocity: 0,
  });

  activeIdRef.current = activeId;

  const tabCount = Math.max(1, items.length);
  const tabWidth = trackWidth / tabCount;

  const cancelPendingFrame = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Exact pixel-locked GPU transform writer (tab 0 = 0px, tab 1 = tabWidth, tab 2 = 2 * tabWidth)
  const applyLensTransform = useCallback(
    (leftPx: number, scaleX: number, scaleY: number, animate: boolean) => {
      const el = lensRef.current;
      if (!el) return;
      const tw = trackWidthRef.current;
      const slotW = tw / tabCount;
      const maxLeft = Math.max(0, tw - slotW);
      const clampedLeft = Math.max(0, Math.min(maxLeft, leftPx));
      lensLeftRef.current = clampedLeft;
      el.style.transition = animate ? SNAP_TRANSITION : 'none';
      el.style.transform = `translate3d(${clampedLeft}px, 0, 0) scale(${scaleX}, ${scaleY})`;
      if (!animate) {
        el.dataset.snappedX = '';
      } else {
        el.dataset.snappedX = clampedLeft.toFixed(1);
      }
    },
    [tabCount]
  );

  const snapToIndex = useCallback(
    (index: number, animate: boolean) => {
      cancelPendingFrame();
      const safeIdx = Math.max(0, Math.min(tabCount - 1, index));
      const slotW = trackWidthRef.current / tabCount;
      const targetLeft = safeIdx * slotW;
      hoverIndexRef.current = safeIdx;
      setHoverIndex(safeIdx);
      applyLensTransform(targetLeft, 1, 1, animate);
    },
    [cancelPendingFrame, tabCount, applyLensTransform]
  );

  // Measure track width accurately & keep lens aligned on resize
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) {
        trackWidthRef.current = w;
        setTrackWidth(w);
        if (!isDraggingRef.current) {
          applyLensTransform(activeIndex * (w / tabCount), 1, 1, false);
        }
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeIndex, tabCount, applyLensTransform]);

  // Snap smoothly whenever activeIndex changes externally (tap or programmatic tab switch)
  useEffect(() => {
    if (isDraggingRef.current) return;
    const slotW = trackWidthRef.current / tabCount;
    const targetLeft = activeIndex * slotW;
    const shouldAnimate = Math.abs(targetLeft - lensLeftRef.current) > 1;
    snapToIndex(activeIndex, shouldAnimate);
  }, [activeIndex, tabCount, snapToIndex]);

  useEffect(() => {
    return () => {
      cancelPendingFrame();
    };
  }, [cancelPendingFrame]);

  const computeDragPosition = useCallback(
    (clientX: number, now: number) => {
      const el = trackRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const tw = rect.width || trackWidthRef.current;
      trackWidthRef.current = tw;

      const rawCenter = clientX - rect.left;
      const dt = Math.max(4, now - lastPointerRef.current.t);
      const instantV = (clientX - lastPointerRef.current.x) / dt;
      const smoothedV = instantV * 0.6 + lastPointerRef.current.velocity * 0.4;
      lastPointerRef.current = { x: clientX, t: now, velocity: smoothedV };

      const dragState = computeLensDragState(rawCenter, smoothedV, tw, tabCount);
      const slotW = tw / tabCount;
      const leftPx = dragState.centerX - slotW / 2;

      return {
        ...dragState,
        leftPx,
        velocity: smoothedV,
        trackWidth: tw,
      };
    },
    [tabCount]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only handle primary touch/mouse button
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    cancelPendingFrame();
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore synthetic capture */
      }
    }

    const now = performance.now();
    pointerDownXRef.current = e.clientX;
    didMoveRef.current = false;
    startIndexRef.current = activeIndex;
    lastPointerRef.current = { x: e.clientX, t: now, velocity: 0 };
    isDraggingRef.current = true;

    if (lensRef.current) {
      lensRef.current.dataset.dragging = 'true';
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;

    if (Math.abs(e.clientX - pointerDownXRef.current) > 4) {
      didMoveRef.current = true;
    }
    if (!didMoveRef.current) return;

    const drag = computeDragPosition(e.clientX, performance.now());
    if (!drag) return;

    // Gentle stretch while moving (clamped tight so GPU compositing stays locked at 60-120fps)
    const subtleScaleX = Math.min(1.09, drag.scaleX);
    const subtleScaleY = Number((1 / Math.sqrt(subtleScaleX)).toFixed(3));

    cancelPendingFrame();
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (!isDraggingRef.current) return;
      applyLensTransform(drag.leftPx, subtleScaleX, subtleScaleY, false);
    });

    if (drag.nearestIndex !== hoverIndexRef.current) {
      hoverIndexRef.current = drag.nearestIndex;
      setHoverIndex(drag.nearestIndex);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    // CRITICAL: Cancel any queued drag frame so it can never overwrite the snap animation!
    cancelPendingFrame();

    if (lensRef.current) {
      lensRef.current.dataset.dragging = 'false';
    }

    if (typeof e.currentTarget.hasPointerCapture === 'function') {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore */
      }
    }

    const el = trackRef.current;
    const rect = el?.getBoundingClientRect();
    const tw = rect?.width || trackWidthRef.current;
    trackWidthRef.current = tw;
    const rawCenter = rect ? e.clientX - rect.left : (hoverIndexRef.current + 0.5) * (tw / tabCount);

    let targetIdx: number;
    if (!didMoveRef.current) {
      // Exact tap on a tab column
      const slotW = tw / tabCount;
      targetIdx = Math.max(0, Math.min(tabCount - 1, Math.floor(rawCenter / slotW)));
    } else {
      // Drag release: snap accurately to nearest slot (with gentle flick momentum)
      const velocity = e.type === 'pointercancel' ? 0 : lastPointerRef.current.velocity;
      targetIdx = resolveSnapTabIndex(rawCenter, velocity, tw, tabCount, startIndexRef.current);
    }

    snapToIndex(targetIdx, true);

    const chosen = items[targetIdx];
    if (chosen && chosen.id !== activeIdRef.current) {
      const tg = window.Telegram?.WebApp;
      if (tg?.isVersionAtLeast?.('6.1')) {
        tg.HapticFeedback?.impactOccurred?.('light');
      }
      onSelect(chosen.id);
    }
  };

  const initialLeft = activeIndex * tabWidth;

  return (
    <LiquidGlassSurface
      as="nav"
      aria-label="အောက်ခြေ မီနူးဘား"
      data-testid="refractive-tab-bar"
      params={params}
      borderRadius="pill"
      rimDirection={rimDirection}
      forceSvgFilter={forceSvgFilter}
      tint="rgba(255, 255, 255, 0.05)"
      className={`mx-auto w-full max-w-[400px] p-1.5 select-none ${className}`}
    >
      <div
        ref={trackRef}
        data-testid="tab-bar-track"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="relative grid h-[58px] items-center touch-none cursor-grab active:cursor-grabbing"
        style={{ gridTemplateColumns: `repeat(${tabCount}, minmax(0, 1fr))` }}
      >
        {/* GPU-composited crisp Liquid Glass selection lens (zero nested SVG filter stall, exact 1:1 slot width) */}
        <div
          ref={lensRef}
          aria-hidden="true"
          data-testid="tab-selection-lens"
          data-dragging="false"
          data-active-index={hoverIndex}
          data-snapped-x={initialLeft.toFixed(1)}
          className="pointer-events-none absolute top-0 bottom-0 left-0 z-10 rounded-full will-change-transform"
          style={{
            width: `${tabWidth}px`,
            transform: `translate3d(${initialLeft}px, 0, 0) scale(1, 1)`,
            transformOrigin: 'center center',
            background:
              'linear-gradient(155deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.08) 52%, rgba(255,255,255,0.14) 100%)',
            backdropFilter: 'brightness(1.16) saturate(1.6) contrast(1.06)',
            WebkitBackdropFilter: 'brightness(1.16) saturate(1.6) contrast(1.06)',
            boxShadow: [
              'inset 1.5px 2px 2.5px rgba(255, 255, 255, 0.85)',
              'inset -1px -1.5px 2px rgba(255, 255, 255, 0.35)',
              'inset 0 0 12px rgba(255, 255, 255, 0.14)',
              '0 6px 16px rgba(0, 0, 0, 0.28)',
            ].join(', '),
          }}
        />

        {/* Tab buttons layered crisply above lens */}
        {items.map((item, idx) => {
          const Icon = item.icon;
          const isCurrent = idx === hoverIndex;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => {
                // Only handle keyboard activations (pointer taps & drags are unified above)
                if (e.detail !== 0) return;
                snapToIndex(idx, true);
                if (item.id !== activeIdRef.current) {
                  onSelect(item.id);
                }
              }}
              aria-current={item.id === activeId ? 'page' : undefined}
              className="relative z-20 flex h-full flex-col items-center justify-center gap-0.5 rounded-full bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              <Icon
                className={`h-[20px] w-[20px] transition-transform duration-200 ${
                  isCurrent
                    ? 'text-white scale-[1.15] drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]'
                    : 'text-white/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]'
                }`}
              />
              <span
                className={`text-[10.5px] leading-tight tracking-tight transition-transform duration-200 ${
                  isCurrent
                    ? 'font-extrabold text-white scale-[1.06] drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]'
                    : 'font-semibold text-white/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </LiquidGlassSurface>
  );
}

export const RefractiveTabBar = memo(RefractiveTabBarInner) as typeof RefractiveTabBarInner;
