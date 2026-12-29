export interface LiquidGlassParams {
  /** Base displacement scale for feDisplacementMap (e.g., 50-80) */
  scale: number;
  /** Width of the refractive rim in CSS pixels (e.g., 16-24) */
  rimWidth: number;
  /** Gaussian blur stdDeviation in px (keep very low 0-3px so bending stays visible) */
  blur: number;
  /** RGB chromatic aberration offset added/subtracted to R and B scales */
  chromaticAberration: number;
  /** Bright angled specular rim intensity (0 to 1) */
  specularIntensity: number;
  /** Saturation boost inside filter (1.0 = normal, 1.4 = vibrant glass) */
  saturation: number;
}

export const DEFAULT_GLASS_PARAMS: LiquidGlassParams = {
  scale: 45,
  rimWidth: 10,
  blur: 1.5,
  chromaticAberration: 24,
  specularIntensity: 0.75,
  saturation: 1.55,
};

export const DEFAULT_LENS_MAGNIFICATION = 0.6;
export const DEFAULT_RIM_DIRECTION: -1 | 1 = -1;

export interface DisplacementMapOptions {
  width: number;
  height: number;
  borderRadius: number;
  rimWidth: number;
  /** 0 = flat center (standard bar/chip/button), >0 = dome magnification in center (lens) */
  lensMagnification?: number;
  /** Direction multiplier: -1 = pull inward (magnifying/convex), 1 = bend rim outward */
  rimDirection?: -1 | 1;
}

export interface ChannelScales {
  r: number;
  g: number;
  b: number;
}

export interface LensDragState {
  /** Clamped horizontal center offset in pixels relative to track left */
  centerX: number;
  /** Snapped tab index [0, tabCount - 1] */
  nearestIndex: number;
  /** Horizontal liquid stretch scale (>= 1) */
  scaleX: number;
  /** Vertical squash scale (<= 1) to preserve area */
  scaleY: number;
}

/**
 * Signed distance function for a rounded rectangle centered at (0, 0).
 * Negative values are inside the shape, positive values are outside, 0 is the exact edge.
 */
export function sdRoundedRect(
  px: number,
  py: number,
  halfW: number,
  halfH: number,
  radius: number
): number {
  const r = Math.max(0, Math.min(radius, halfW, halfH));
  const qx = Math.abs(px) - (halfW - r);
  const qy = Math.abs(py) - (halfH - r);
  const outsideDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const insideDist = Math.min(Math.max(qx, qy), 0);
  return outsideDist + insideDist - r;
}

/**
 * Computes the unit outward normal (nx, ny) of the rounded rectangle SDF at (px, py).
 * Uses central finite differences for smooth, corner-accurate normals.
 */
export function roundedRectNormal(
  px: number,
  py: number,
  halfW: number,
  halfH: number,
  radius: number
): [number, number] {
  const eps = 0.75;
  const dx =
    sdRoundedRect(px + eps, py, halfW, halfH, radius) -
    sdRoundedRect(px - eps, py, halfW, halfH, radius);
  const dy =
    sdRoundedRect(px, py + eps, halfW, halfH, radius) -
    sdRoundedRect(px, py - eps, halfW, halfH, radius);
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [0, 0];
  return [dx / len, dy / len];
}

/**
 * Apple-style convex squircle bezel slope profile.
 * Input `t` is normalized distance from outer edge toward interior:
 *   t = 0 at the glass outer edge (strongest bending)
 *   t = 1 at depth = rimWidth inside the glass (neutral flat center)
 * Returns displacement magnitude in [0, 1].
 */
export function bezelRefractionProfile(t: number): number {
  if (t <= 0) return 1;
  if (t >= 1) return 0;
  // Squircle-inspired height curve: h(t) = (1 - (1 - t)^4)^(1/4)
  // Smooth steep slope near t=0 that flattens smoothly to 0 derivative at t=1.
  const u = 1 - t;
  const u3 = u * u * u;
  const u4 = u3 * u;
  const denom = Math.pow(Math.max(1e-4, 1 - u4), 0.75);
  // Raw derivative diverges near t=0; compress smoothly with tanh to keep displacement strong & bounded.
  const rawSlope = u3 / denom;
  const normalized = Math.tanh(rawSlope * 0.82);
  // Fade cleanly to exact 0 at t=1 so there is zero seam between rim and neutral center.
  const smoothFade = Math.pow(1 - t, 1.35);
  return Math.max(0, Math.min(1, normalized * smoothFade + Math.pow(1 - t, 3) * 0.35));
}

/**
 * Generates an RGBA pixel buffer (Uint8ClampedArray) encoding X displacement in R
 * and Y displacement in G. Neutral zero displacement is encoded as 128.
 * Blue channel encodes rim magnitude (useful for optional edge debugging/masking),
 * Alpha is always 255.
 */
export function generateDisplacementBuffer(options: DisplacementMapOptions): Uint8ClampedArray {
  const width = Math.max(1, Math.round(options.width));
  const height = Math.max(1, Math.round(options.height));
  const rimWidth = Math.max(1, options.rimWidth);
  const borderRadius = Math.max(0, Math.min(options.borderRadius, width / 2, height / 2));
  const lensMagnification = options.lensMagnification ?? 0;
  const rimDirection = options.rimDirection ?? -1;

  const data = new Uint8ClampedArray(width * height * 4);
  const halfW = width / 2;
  const halfH = height / 2;

  for (let y = 0; y < height; y++) {
    const py = y + 0.5 - halfH;
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - halfW;
      const dist = sdRoundedRect(px, py, halfW, halfH, borderRadius);
      // Depth inside the element: 0 at border, positive moving inward
      const depthInside = -dist;

      let vx = 0;
      let vy = 0;
      let rimStrength = 0;

      // 1. Rim refraction (strong bending within rimWidth px, strictly 0 in center)
      if (depthInside < rimWidth) {
        const t = Math.max(0, depthInside / rimWidth);
        rimStrength = bezelRefractionProfile(t);
        const [nx, ny] = roundedRectNormal(px, py, halfW, halfH, borderRadius);
        // Scale displacement vector along SDF normal
        vx += nx * rimStrength * rimDirection;
        vy += ny * rimStrength * rimDirection;
      }

      // 2. Optional dome magnification for the tab selection lens
      // Sampling closer to center (opposite radial vector) creates optical magnification.
      if (lensMagnification > 0 && depthInside >= 0) {
        const rx = halfW > 0 ? px / halfW : 0;
        const ry = halfH > 0 ? py / halfH : 0;
        // Soft dome curve so text & icons in the middle are magnified cleanly without tearing
        const radialLen = Math.hypot(rx, ry);
        const domeFalloff = Math.max(0, 1 - Math.pow(Math.min(1, radialLen), 2.2) * 0.45);
        vx -= rx * lensMagnification * domeFalloff;
        vy -= ry * lensMagnification * domeFalloff;
      }

      // Clamp to [-1, 1] and encode with 128 as neutral zero displacement
      const clampedX = Math.max(-1, Math.min(1, vx));
      const clampedY = Math.max(-1, Math.min(1, vy));

      const r = Math.max(0, Math.min(255, Math.round(128 + clampedX * 127)));
      const g = Math.max(0, Math.min(255, Math.round(128 + clampedY * 127)));
      const b = Math.max(0, Math.min(255, Math.round(rimStrength * 255)));

      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  return data;
}

/**
 * Computes separate displacement scales for Red, Green, and Blue channels
 * to produce crisp chromatic aberration along the refracting rim.
 */
export function computeChannelScales(baseScale: number, aberration: number): ChannelScales {
  const safeBase = Math.max(0, baseScale);
  const safeAberr = Math.max(0, aberration);
  return {
    r: Number((safeBase + safeAberr).toFixed(2)),
    g: Number(safeBase.toFixed(2)),
    b: Number(Math.max(0, safeBase - safeAberr).toFixed(2)),
  };
}

/**
 * Computes clamped lens position, snapped tab index, and velocity-based liquid stretch.
 */
export function computeLensDragState(
  rawCenterX: number,
  velocityPxPerMs: number,
  trackWidth: number,
  tabCount: number
): LensDragState {
  const count = Math.max(1, tabCount);
  const tabWidth = trackWidth / count;
  const minCenter = tabWidth / 2;
  const maxCenter = trackWidth - tabWidth / 2;
  const centerX = Math.max(minCenter, Math.min(maxCenter, rawCenterX));
  const rawIdx = Math.floor(centerX / tabWidth);
  const nearestIndex = Math.max(0, Math.min(count - 1, rawIdx));

  // Stretch horizontally with finger speed while preserving approximate visual area
  const speed = Math.abs(velocityPxPerMs);
  const stretch = Math.min(0.24, speed * 0.19);
  const scaleX = Number((1 + stretch).toFixed(3));
  const scaleY = Number((1 / Math.sqrt(scaleX)).toFixed(3));

  return {
    centerX,
    nearestIndex,
    scaleX,
    scaleY,
  };
}

/**
 * Resolves the exact target tab index when the user releases the lens.
 * Uses the nearest slot center by default, plus gentle flick bias for quick swipes.
 */
export function resolveSnapTabIndex(
  centerX: number,
  velocityPxPerMs: number,
  trackWidth: number,
  tabCount: number,
  startIndex: number
): number {
  const count = Math.max(1, tabCount);
  const safeStart = Math.max(0, Math.min(count - 1, startIndex));
  const tabWidth = trackWidth / count;
  const rawIdx = Math.floor(Math.max(0, Math.min(trackWidth - 0.001, centerX)) / tabWidth);
  const nearest = Math.max(0, Math.min(count - 1, rawIdx));

  // If user didn't drag past half a tab but gave a crisp flick, advance one slot in flick direction
  if (nearest === safeStart && Math.abs(velocityPxPerMs) >= 0.45) {
    const dir = velocityPxPerMs > 0 ? 1 : -1;
    return Math.max(0, Math.min(count - 1, safeStart + dir));
  }

  return nearest;
}

/**
 * Detects whether the current environment likely supports SVG url() inside backdrop-filter.
 * Android Chromium / Desktop Chromium support it; Safari / iOS WebKit do not.
 */
export function supportsSvgBackdropFilter(userAgent?: string): boolean {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const isIOS = /iP(hone|ad|od)/i.test(ua);
  const isSafariOnly = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/i.test(ua);
  if (isIOS || isSafariOnly) return false;
  return true;
}

/**
 * Generates a readable CSS/config snippet of the current tuned parameters
 * so the user can copy and share their preferred phone values.
 */
export function formatTunedConfig(params: LiquidGlassParams): string {
  const { r, g, b } = computeChannelScales(params.scale, params.chromaticAberration);
  return JSON.stringify(
    {
      scale: params.scale,
      rimWidth: params.rimWidth,
      blur: params.blur,
      chromaticAberration: params.chromaticAberration,
      channelScales: { r, g, b },
      specularIntensity: params.specularIntensity,
      saturation: params.saturation,
    },
    null,
    2
  );
}
