import type { Champion, OwnedUnit, ScanDetectionResult, SetSnapshot, TftItem } from '../types/tft';

/**
 * On-Device TFT Computer Vision Scanner (100% Vanguard-safe — zero memory reading).
 * Inspects screen/window frames or uploaded screenshots using calibrated 16:9 TFT HUD ROIs:
 *  - 5 Shop Card slots (bottom bar) -> cost-border classifier + RGB thumbnail signature match
 *  - Item Bench slots (left rack) -> RGB signature match against Data Dragon component icons
 *  - Works in Browser (`getDisplayMedia` / file drop) and Electron (`desktopCapturer`).
 */

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type HudLayoutProfile = 'auto' | 'pc' | 'mobile';

// Calibrated normalized coordinates for standard 16:9 PC TFT desktop client
export const TFT_HUD_ROIS = {
  // 5 shop champion portrait slots across bottom bar
  shopSlots: [
    { x: 0.251, y: 0.862, w: 0.095, h: 0.112 },
    { x: 0.355, y: 0.862, w: 0.095, h: 0.112 },
    { x: 0.459, y: 0.862, w: 0.095, h: 0.112 },
    { x: 0.563, y: 0.862, w: 0.095, h: 0.112 },
    { x: 0.667, y: 0.862, w: 0.095, h: 0.112 },
  ] as NormalizedRect[],
  // Left item bench slots (up to 6 visible rack positions)
  itemSlots: [
    { x: 0.155, y: 0.642, w: 0.024, h: 0.042 },
    { x: 0.168, y: 0.674, w: 0.024, h: 0.042 },
    { x: 0.181, y: 0.706, w: 0.024, h: 0.042 },
    { x: 0.194, y: 0.738, w: 0.024, h: 0.042 },
    { x: 0.207, y: 0.770, w: 0.024, h: 0.042 },
    { x: 0.142, y: 0.610, w: 0.024, h: 0.042 },
  ] as NormalizedRect[],
  stageBanner: { x: 0.435, y: 0.008, w: 0.065, h: 0.036 } as NormalizedRect,
  goldBadge: { x: 0.460, y: 0.818, w: 0.060, h: 0.036 } as NormalizedRect,
};

// Calibrated normalized coordinates for Mobile TFT (19.5:9 / 20:9 landscape iOS & Android)
export const TFT_MOBILE_HUD_ROIS = {
  // Mobile TFT 5-card shop drawer (top-center when opened on iOS/Android)
  shopSlots: [
    { x: 0.168, y: 0.048, w: 0.128, h: 0.195 },
    { x: 0.304, y: 0.048, w: 0.128, h: 0.195 },
    { x: 0.440, y: 0.048, w: 0.128, h: 0.195 },
    { x: 0.576, y: 0.048, w: 0.128, h: 0.195 },
    { x: 0.712, y: 0.048, w: 0.128, h: 0.195 },
  ] as NormalizedRect[],
  // Mobile TFT left collapsible item column
  itemSlots: [
    { x: 0.018, y: 0.215, w: 0.044, h: 0.088 },
    { x: 0.018, y: 0.315, w: 0.044, h: 0.088 },
    { x: 0.018, y: 0.415, w: 0.044, h: 0.088 },
    { x: 0.018, y: 0.515, w: 0.044, h: 0.088 },
    { x: 0.018, y: 0.615, w: 0.044, h: 0.088 },
    { x: 0.018, y: 0.715, w: 0.044, h: 0.088 },
  ] as NormalizedRect[],
  stageBanner: { x: 0.415, y: 0.010, w: 0.095, h: 0.055 } as NormalizedRect,
  goldBadge: { x: 0.875, y: 0.052, w: 0.075, h: 0.068 } as NormalizedRect,
};

export function selectHudRois(width: number, height: number, profile: HudLayoutProfile = 'auto') {
  if (profile === 'mobile') return TFT_MOBILE_HUD_ROIS;
  if (profile === 'pc') return TFT_HUD_ROIS;
  const aspect = height > 0 ? width / height : 1.77;
  // Modern phones are typically 19.5:9 to 21:9 (>= 1.92 aspect)
  return aspect >= 1.92 ? TFT_MOBILE_HUD_ROIS : TFT_HUD_ROIS;
}

/**
 * Downsamples an RGBA pixel buffer to a compact normalized 4x4 RGB vector (48 floats).
 */
export function computeRgbSignature(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const grid = 4;
  const vec = new Float32Array(grid * grid * 3);
  if (width <= 0 || height <= 0) return vec;

  const cellW = width / grid;
  const cellH = height / grid;

  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      const startX = Math.floor(gx * cellW);
      const endX = Math.max(startX + 1, Math.floor((gx + 1) * cellW));
      const startY = Math.floor(gy * cellH);
      const endY = Math.max(startY + 1, Math.floor((gy + 1) * cellH));

      for (let y = startY; y < endY; y++) {
        for (let x = startX; x < endX; x++) {
          const idx = (y * width + x) * 4;
          r += rgba[idx];
          g += rgba[idx + 1];
          b += rgba[idx + 2];
          count++;
        }
      }

      const outIdx = (gy * grid + gx) * 3;
      if (count > 0) {
        vec[outIdx] = r / (count * 255);
        vec[outIdx + 1] = g / (count * 255);
        vec[outIdx + 2] = b / (count * 255);
      }
    }
  }

  return vec;
}

/**
 * Cosine similarity in [0, 1] between two equal-length RGB signatures.
 */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

/**
 * Classifies TFT shop card border RGB into champion cost tier (1..5) or null if dark/empty.
 */
export function classifyCostBorder(r: number, g: number, b: number): number | null {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum < 32) return null; // Empty / bought shop slot

  // 5-cost gold/amber border
  if (r > 170 && g > 125 && b < 95 && r - b > 85) return 5;
  // 4-cost magenta/purple border
  if (r > 120 && b > 140 && g < 115 && (r + b) / 2 - g > 45) return 4;
  // 3-cost bright blue border
  if (b > 130 && b - r > 45 && b >= g) return 3;
  // 2-cost emerald green border
  if (g > 115 && g - r > 30 && g - b > 20) return 2;
  // 1-cost neutral steel/grey border
  if (max - min < 42 && lum >= 55) return 1;

  return null;
}

// Reference template cache populated lazily from Data Dragon icons
const champTemplates = new Map<string, Float32Array>();
const componentTemplates = new Map<string, Float32Array>();
let templatesWarmed = false;

async function loadImageSignature(url: string): Promise<Float32Array | null> {
  if (typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;
        resolve(computeRgbSignature(data, 32, 32));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function warmVisionTemplates(snapshot: SetSnapshot): Promise<number> {
  if (templatesWarmed || typeof document === 'undefined') {
    return champTemplates.size + componentTemplates.size;
  }
  templatesWarmed = true;

  const components = Object.values(snapshot.items).filter((i: TftItem) => i.category === 'component');
  const champs = Object.values(snapshot.champions) as Champion[];

  await Promise.all([
    ...components.map(async (item) => {
      const sig = await loadImageSignature(item.icon);
      if (sig) componentTemplates.set(item.id, sig);
    }),
    ...champs.map(async (champ) => {
      const sig = await loadImageSignature(champ.icon);
      if (sig) champTemplates.set(champ.id, sig);
    }),
  ]);

  return champTemplates.size + componentTemplates.size;
}

/**
 * Analyzes an HTMLVideoElement or HTMLImageElement frame from live TFT capture or PC/Mobile screenshot drop.
 */
export async function scanGameFrame(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  snapshot: SetSnapshot,
  profile: HudLayoutProfile = 'auto'
): Promise<ScanDetectionResult> {
  const t0 = performance.now();
  await warmVisionTemplates(snapshot);

  const width =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth
        : source.width;
  const height =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight
        : source.height;

  if (width === 0 || height === 0) {
    return {
      confidence: 0,
      detectedComponents: [],
      detectedShop: [null, null, null, null, null],
      detectedUnits: [],
      frameWidth: 0,
      frameHeight: 0,
      durationMs: Math.round(performance.now() - t0),
    };
  }

  const rois = selectHudRois(width, height, profile);
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(width, 1280);
  canvas.height = Math.round((canvas.width / width) * height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      confidence: 0,
      detectedComponents: [],
      detectedShop: [null, null, null, null, null],
      detectedUnits: [],
      frameWidth: width,
      frameHeight: height,
      durationMs: Math.round(performance.now() - t0),
    };
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  const detectedShop: (string | null)[] = [];
  let totalSim = 0;
  let hits = 0;

  // 1. Scan 5 Shop Slots
  for (const roi of rois.shopSlots) {
    const rx = Math.floor(roi.x * canvas.width);
    const ry = Math.floor(roi.y * canvas.height);
    const rw = Math.max(8, Math.floor(roi.w * canvas.width));
    const rh = Math.max(8, Math.floor(roi.h * canvas.height));

    const imgData = ctx.getImageData(rx, ry, rw, rh).data;

    // Sample bottom strip for cost border color
    let br = 0;
    let bg = 0;
    let bb = 0;
    let bCount = 0;
    for (let y = Math.floor(rh * 0.85); y < rh; y++) {
      for (let x = 2; x < rw - 2; x++) {
        const idx = (y * rw + x) * 4;
        br += imgData[idx];
        bg += imgData[idx + 1];
        bb += imgData[idx + 2];
        bCount++;
      }
    }
    const costGuess = bCount > 0 ? classifyCostBorder(br / bCount, bg / bCount, bb / bCount) : null;
    const sig = computeRgbSignature(imgData, rw, rh);

    let bestId: string | null = null;
    let bestScore = 0.86;
    for (const [champId, tpl] of champTemplates.entries()) {
      const champ = snapshot.champions[champId];
      if (costGuess && champ && champ.cost !== costGuess) continue;
      const sim = cosineSimilarity(sig, tpl);
      if (sim > bestScore) {
        bestScore = sim;
        bestId = champId;
      }
    }
    detectedShop.push(bestId);
    if (bestId) {
      totalSim += bestScore;
      hits++;
    }
  }

  // 2. Scan Left Item Bench Slots
  const detectedComponents: string[] = [];
  for (const roi of rois.itemSlots) {
    const rx = Math.floor(roi.x * canvas.width);
    const ry = Math.floor(roi.y * canvas.height);
    const rw = Math.max(8, Math.floor(roi.w * canvas.width));
    const rh = Math.max(8, Math.floor(roi.h * canvas.height));
    const imgData = ctx.getImageData(rx, ry, rw, rh).data;
    const sig = computeRgbSignature(imgData, rw, rh);

    let bestId: string | null = null;
    let bestScore = 0.90;
    for (const [itemId, tpl] of componentTemplates.entries()) {
      const sim = cosineSimilarity(sig, tpl);
      if (sim > bestScore) {
        bestScore = sim;
        bestId = itemId;
      }
    }
    if (bestId) {
      detectedComponents.push(bestId);
      totalSim += bestScore;
      hits++;
    }
  }

  const detectedUnits: OwnedUnit[] = [];
  const confidence = hits > 0 ? Math.min(98, Math.round((totalSim / hits) * 100)) : 0;

  return {
    confidence,
    detectedComponents,
    detectedShop,
    detectedUnits,
    frameWidth: width,
    frameHeight: height,
    durationMs: Math.round(performance.now() - t0),
  };
}
