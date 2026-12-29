import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sdRoundedRect,
  roundedRectNormal,
  bezelRefractionProfile,
  generateDisplacementBuffer,
  computeChannelScales,
  computeLensDragState,
  resolveSnapTabIndex,
  supportsSvgBackdropFilter,
  formatTunedConfig,
  DEFAULT_GLASS_PARAMS,
} from './liquidGlassMath';

test('sdRoundedRect returns negative inside, ~0 on edge, positive outside', () => {
  const center = sdRoundedRect(0, 0, 50, 20, 20);
  assert.ok(center < 0, `expected center < 0, got ${center}`);

  const rightEdge = sdRoundedRect(50, 0, 50, 20, 20);
  assert.ok(Math.abs(rightEdge) < 1e-6, `expected rightEdge ~= 0, got ${rightEdge}`);

  const outside = sdRoundedRect(60, 0, 50, 20, 20);
  assert.ok(outside > 0, `expected outside > 0, got ${outside}`);
});

test('roundedRectNormal points outward on all four edges', () => {
  const [rx, ry] = roundedRectNormal(48, 0, 50, 25, 16);
  assert.ok(rx > 0.9 && Math.abs(ry) < 0.1);

  const [lx, ly] = roundedRectNormal(-48, 0, 50, 25, 16);
  assert.ok(lx < -0.9 && Math.abs(ly) < 0.1);

  const [bx, by] = roundedRectNormal(0, 23, 50, 25, 16);
  assert.ok(by > 0.9 && Math.abs(bx) < 0.1);

  const [tx, ty] = roundedRectNormal(0, -23, 50, 25, 16);
  assert.ok(ty < -0.9 && Math.abs(tx) < 0.1);
});

test('bezelRefractionProfile is strongest at rim edge (0) and exact 0 inside (>= 1)', () => {
  const edge = bezelRefractionProfile(0);
  const mid = bezelRefractionProfile(0.5);
  const inner = bezelRefractionProfile(1);

  assert.equal(edge, 1);
  assert.ok(mid > 0 && mid < edge, `expected 0 < mid < 1, got ${mid}`);
  assert.equal(inner, 0);
});

test('generateDisplacementBuffer is neutral (128,128) in center and bends at rim', () => {
  const width = 120;
  const height = 60;
  const buf = generateDisplacementBuffer({
    width,
    height,
    borderRadius: 30,
    rimWidth: 16,
    lensMagnification: 0,
    rimDirection: -1,
  });

  assert.equal(buf.length, width * height * 4);

  // Center pixel should be exact neutral (128, 128)
  const centerIdx = (30 * width + 60) * 4;
  assert.equal(buf[centerIdx], 128);
  assert.equal(buf[centerIdx + 1], 128);
  assert.equal(buf[centerIdx + 2], 0);
  assert.equal(buf[centerIdx + 3], 255);

  // Right rim pixel should bend strongly leftward (R < 128 with rimDirection = -1)
  const rightRimIdx = (30 * width + 117) * 4;
  assert.ok(buf[rightRimIdx] < 100, `expected strong left bend (<100), got ${buf[rightRimIdx]}`);
  assert.ok(buf[rightRimIdx + 2] > 100, `expected high rim mask in B channel, got ${buf[rightRimIdx + 2]}`);

  // Left rim pixel should bend strongly rightward (R > 128 with rimDirection = -1)
  const leftRimIdx = (30 * width + 2) * 4;
  assert.ok(buf[leftRimIdx] > 156, `expected strong right bend (>156), got ${buf[leftRimIdx]}`);
});

test('generateDisplacementBuffer adds radial magnification when lensMagnification > 0', () => {
  const width = 100;
  const height = 60;
  const buf = generateDisplacementBuffer({
    width,
    height,
    borderRadius: 30,
    rimWidth: 12,
    lensMagnification: 0.35,
  });

  // Interior pixel right of center (still well outside rimWidth) should pull inward (R < 128)
  const rightInteriorIdx = (30 * width + 70) * 4;
  assert.ok(
    buf[rightInteriorIdx] < 120,
    `expected inward lens pull (<120), got ${buf[rightInteriorIdx]}`
  );
  // Symmetric interior pixel left of center should pull rightward (R > 128)
  const leftInteriorIdx = (30 * width + 29) * 4;
  assert.ok(
    buf[leftInteriorIdx] > 136,
    `expected inward lens pull (>136), got ${buf[leftInteriorIdx]}`
  );
});

test('computeChannelScales offsets R and B symmetrically around G', () => {
  const scales = computeChannelScales(70, 8);
  assert.equal(scales.r, 78);
  assert.equal(scales.g, 70);
  assert.equal(scales.b, 62);

  // Blue scale never goes negative
  const clamped = computeChannelScales(5, 12);
  assert.equal(clamped.b, 0);
});

test('computeLensDragState clamps, snaps, and stretches proportionally to velocity', () => {
  const rest = computeLensDragState(150, 0, 300, 3);
  assert.equal(rest.nearestIndex, 1);
  assert.equal(rest.scaleX, 1);
  assert.equal(rest.scaleY, 1);

  const fast = computeLensDragState(999, 1.0, 300, 3);
  assert.equal(fast.centerX, 250);
  assert.equal(fast.nearestIndex, 2);
  assert.ok(fast.scaleX > 1.15 && fast.scaleX <= 1.24);
  assert.ok(fast.scaleY < 1);
});

test('resolveSnapTabIndex snaps accurately to nearest slot and respects quick flicks', () => {
  // Slow drag stays on nearest slot
  assert.equal(resolveSnapTabIndex(140, 0.05, 300, 3, 0), 1);
  assert.equal(resolveSnapTabIndex(210, 0, 300, 3, 1), 2);
  assert.equal(resolveSnapTabIndex(80, 0, 300, 3, 1), 0);

  // Quick flick right from tab 0 advances to tab 1 even before crossing halfway
  assert.equal(resolveSnapTabIndex(70, 0.8, 300, 3, 0), 1);
  // Quick flick left from tab 2 returns to tab 1
  assert.equal(resolveSnapTabIndex(235, -0.75, 300, 3, 2), 1);

  // Always clamped to [0, tabCount - 1]
  assert.equal(resolveSnapTabIndex(-40, -1.5, 300, 3, 0), 0);
  assert.equal(resolveSnapTabIndex(380, 1.5, 300, 3, 2), 2);
});

test('supportsSvgBackdropFilter detects Android Chromium vs iOS Safari', () => {
  assert.equal(
    supportsSvgBackdropFilter('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'),
    true
  );
  assert.equal(
    supportsSvgBackdropFilter('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'),
    false
  );
  assert.equal(
    supportsSvgBackdropFilter('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15'),
    false
  );
});

test('formatTunedConfig produces valid JSON matching approved tuned params', () => {
  const json = JSON.parse(formatTunedConfig(DEFAULT_GLASS_PARAMS));
  assert.equal(json.scale, 45);
  assert.equal(json.rimWidth, 10);
  assert.equal(json.blur, 1.5);
  assert.equal(json.chromaticAberration, 24);
  assert.deepEqual(json.channelScales, { r: 69, g: 45, b: 21 });
  assert.equal(json.specularIntensity, 0.75);
  assert.equal(json.saturation, 1.55);
});
