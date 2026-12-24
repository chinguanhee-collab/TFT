import { describe, it, expect } from 'vitest';
import {
  classifyCostBorder,
  computeRgbSignature,
  cosineSimilarity,
  selectHudRois,
  TFT_HUD_ROIS,
  TFT_MOBILE_HUD_ROIS,
} from '../engine/visionScanner';

describe('visionScanner (On-Device PC & Mobile TFT CV Engine)', () => {
  it('classifies TFT shop cost border colors accurately', () => {
    expect(classifyCostBorder(215, 165, 50)).toBe(5); // 5-cost gold
    expect(classifyCostBorder(170, 65, 200)).toBe(4); // 4-cost purple
    expect(classifyCostBorder(45, 115, 210)).toBe(3); // 3-cost blue
    expect(classifyCostBorder(45, 165, 80)).toBe(2);  // 2-cost green
    expect(classifyCostBorder(110, 115, 120)).toBe(1); // 1-cost slate
    expect(classifyCostBorder(12, 10, 18)).toBeNull(); // empty dark slot
  });

  it('produces identical cosine similarity (1.0) for identical RGB buffers', () => {
    const buf = new Uint8ClampedArray(16 * 16 * 4);
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = 180;
      buf[i + 1] = 80;
      buf[i + 2] = 240;
      buf[i + 3] = 255;
    }
    const sigA = computeRgbSignature(buf, 16, 16);
    const sigB = computeRgbSignature(buf, 16, 16);
    expect(sigA.length).toBe(48);
    expect(cosineSimilarity(sigA, sigB)).toBeCloseTo(1.0, 5);
  });

  it('defines normalized PC & Mobile shop and item ROIs within [0, 1]', () => {
    for (const profile of [TFT_HUD_ROIS, TFT_MOBILE_HUD_ROIS]) {
      expect(profile.shopSlots).toHaveLength(5);
      expect(profile.itemSlots).toHaveLength(6);
      for (const r of [...profile.shopSlots, ...profile.itemSlots]) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(1);
        expect(r.y + r.h).toBeLessThanOrEqual(1);
      }
    }
  });

  it('auto-selects Mobile TFT ROIs for ultrawide phone screenshots (19.5:9 / 20:9) and PC ROIs for 16:9', () => {
    expect(selectHudRois(2532, 1170, 'auto')).toBe(TFT_MOBILE_HUD_ROIS); // iPhone 15 landscape
    expect(selectHudRois(2400, 1080, 'auto')).toBe(TFT_MOBILE_HUD_ROIS); // Android 20:9 landscape
    expect(selectHudRois(1920, 1080, 'auto')).toBe(TFT_HUD_ROIS);        // PC 16:9
    expect(selectHudRois(1920, 1080, 'mobile')).toBe(TFT_MOBILE_HUD_ROIS);
    expect(selectHudRois(2532, 1170, 'pc')).toBe(TFT_HUD_ROIS);
  });
});
