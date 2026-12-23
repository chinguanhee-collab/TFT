import { describe, it, expect } from 'vitest';
import {
  combineComponents,
  computeCarouselPriority,
  findBestSlams,
  getCraftableFromComponents,
} from '../engine/itemSolver';
import { getBundledSnapshot } from '../services/tftDataService';

const snapshot = getBundledSnapshot();

describe('itemSolver (Set 19 recipes & Slam-Now engine)', () => {
  it('resolves Set 19 updated item recipes accurately', () => {
    expect(combineComponents('DA_Component_RecurveBow', 'DA_Component_NegatronCloak')).toBe(
      'DA_KrakensFury'
    );
    expect(combineComponents('DA_Component_RecurveBow', 'DA_Component_TearOfTheGoddess')).toBe(
      'DA_VoidStaff'
    );
    expect(combineComponents('DA_Component_GiantsBelt', 'DA_Component_SparringGloves')).toBe(
      'DA_StrikersFlail'
    );
    expect(combineComponents('DA_Component_GiantsBelt', 'DA_Component_TearOfTheGoddess')).toBe(
      'DA_SpiritVisage'
    );
    // Order-independent lookup
    expect(combineComponents('DA_Component_NeedlesslyLargeRod', 'DA_Component_RecurveBow')).toBe(
      'DA_GuinsoosRageblade'
    );
  });

  it('resolves Set 19 Spatula and Frying Pan emblems', () => {
    expect(combineComponents('DA_Component_BFSword', 'DA_Component_Spatula')).toBe(
      'DA_Pentakill19_Emblem'
    );
    expect(combineComponents('DA_Component_SparringGloves', 'DA_Component_FryingPan')).toBe(
      'DA_Renegade19_Emblem'
    );
  });

  it('computes all unique craftable items from loose components', () => {
    const craftable = getCraftableFromComponents(
      [
        'DA_Component_BFSword',
        'DA_Component_ChainVest',
        'DA_Component_SparringGloves',
      ],
      snapshot.items
    );
    const ids = craftable.map((c) => c.itemId);
    expect(ids).toContain('DA_EdgeOfNight');
    expect(ids).toContain('DA_InfinityEdge');
    expect(ids).toContain('DA_SteadfastHeart');
  });

  it('prioritizes BIS slams matching the active target comp', () => {
    const renegadeComp = snapshot.comps.find((c) => c.name.includes('Qiyana')) ?? snapshot.comps[0];
    const slams = findBestSlams(
      [
        'DA_Component_BFSword',
        'DA_Component_ChainVest',
        'DA_Component_TearOfTheGoddess',
        'DA_Component_SparringGloves',
      ],
      renegadeComp,
      [{ championId: 'DA_Qiyana19', stars: 2, location: 'board', items: [] }],
      snapshot.items
    );
    expect(slams.length).toBeGreaterThan(0);
    expect(slams[0].priority).toBe('high');
  });

  it('computes non-empty carousel component priorities for a target comp', () => {
    const comp = snapshot.comps[0];
    const prio = computeCarouselPriority(['DA_Component_BFSword'], comp, snapshot.items);
    expect(prio.length).toBeGreaterThan(0);
    expect(prio[0].buildsCount).toBeGreaterThan(0);
  });
});
