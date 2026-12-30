import { describe, it, expect } from 'vitest';
import { getBundledSnapshot } from '../services/tftDataService';
import {
  computeItemTierMap,
  findCompsForAugment,
  findHoldersAndCompsForItem,
  getCompSplashUrl,
  getEnrichedItemStat,
  inferAugmentRarity,
  isRankedEquipItem,
} from '../utils/v6Helpers';

describe('V6 All-Item Tier List & Augment Tier List helpers', () => {
  const snapshot = getBundledSnapshot();

  it('ranks all equippable Set 19 item categories (Craftable, Radiant, Artifact, Emblem, Support) into S-D tiers', () => {
    const ranked = Object.values(snapshot.items).filter(isRankedEquipItem);
    expect(ranked.length).toBeGreaterThanOrEqual(130);

    const tierMap = computeItemTierMap(snapshot.items);
    const sItems = ranked.filter((it) => tierMap[it.id] === 'S');
    const aItems = ranked.filter((it) => tierMap[it.id] === 'A');
    expect(sItems.length).toBeGreaterThanOrEqual(15);
    expect(aItems.length).toBeGreaterThanOrEqual(25);

    // Every ranked item receives a valid tier and non-empty enriched stat
    for (const it of ranked) {
      expect(['S', 'A', 'B', 'C', 'D']).toContain(tierMap[it.id]);
      const stat = getEnrichedItemStat(it, snapshot.items);
      expect(stat.length).toBeGreaterThan(2);
      expect(stat.toLowerCase()).not.toBe(it.name.toLowerCase());
    }
  });

  it('maps Radiant and Craftable items to real Set 19 carriers and comps', () => {
    const edge = snapshot.items['DA_EdgeOfNight'];
    expect(edge).toBeDefined();
    const res = findHoldersAndCompsForItem(edge, snapshot);
    expect(res.holders.length).toBeGreaterThan(0);
    expect(res.comps.length).toBeGreaterThan(0);

    const radiant = Object.values(snapshot.items).find((it) => it.category === 'radiant');
    expect(radiant).toBeDefined();
    const radRes = findHoldersAndCompsForItem(radiant!, snapshot);
    expect(radRes.holders.length).toBeGreaterThan(0);
  });

  it('classifies all 344 Set 19 augments into Silver/Gold/Prismatic and matches synergy comps', () => {
    expect(snapshot.augments.length).toBeGreaterThanOrEqual(300);
    const rarities = new Set<string>();
    for (const aug of snapshot.augments) {
      rarities.add(inferAugmentRarity(aug));
    }
    expect(rarities.has('Prismatic')).toBe(true);
    expect(rarities.has('Gold')).toBe(true);
    expect(rarities.has('Silver')).toBe(true);

    const renegadeCirclet = snapshot.augments.find((a) => a.name.toLowerCase().includes('renegade'));
    expect(renegadeCirclet).toBeDefined();
    const comps = findCompsForAugment(renegadeCirclet!, snapshot);
    expect(comps.length).toBeGreaterThan(0);
    expect(comps[0].name.toLowerCase()).toContain('renegade');
  });

  it('resolves official Data Dragon champion splash URLs for Set 19 meta comps', () => {
    const vayneComp = snapshot.comps.find((c) => c.name.includes('Vayne'));
    expect(vayneComp).toBeDefined();
    expect(getCompSplashUrl(vayneComp!, snapshot.champions)).toContain('Vayne_0.jpg');
  });

  it('provides concrete slam advice, paired items, and augment pick conditions', async () => {
    const { getItemCoaching, getAugmentCoaching } = await import('../utils/v6Helpers');
    const edge = snapshot.items['DA_EdgeOfNight'];
    const itemCoach = getItemCoaching(edge, snapshot);
    expect(itemCoach.whenToSlam.length).toBeGreaterThan(15);
    expect(itemCoach.pairedItems.length).toBeGreaterThan(0);

    for (const aug of snapshot.augments.slice(0, 40)) {
      const augCoach = getAugmentCoaching(aug, snapshot);
      expect(augCoach.bestStages.length).toBeGreaterThan(0);
      expect(augCoach.pickWhen.length).toBeGreaterThan(0);
      expect(augCoach.skipIf.length).toBeGreaterThan(10);
    }
  });
});
