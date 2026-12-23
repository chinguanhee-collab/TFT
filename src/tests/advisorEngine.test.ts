import { describe, it, expect } from 'vitest';
import {
  computeActiveTraits,
  computeEconCallout,
  evaluateSituation,
} from '../engine/advisorEngine';
import { MATCH_SCENARIOS } from '../data/set19-rules';
import { getBundledSnapshot } from '../services/tftDataService';

const snapshot = getBundledSnapshot();

describe('advisorEngine (Situational TFT Brain)', () => {
  it('matches Renegade Qiyana as top comp for Stage 3-2 Renegade scenario', () => {
    const state = MATCH_SCENARIOS[0].state;
    const advice = evaluateSituation(state, snapshot);
    expect(advice.activeComp).not.toBeNull();
    expect(advice.activeComp!.comp.name).toContain('Qiyana');
    expect(advice.activeComp!.matchScore).toBeGreaterThanOrEqual(70);
    expect(advice.econ.action).toContain('SLOW ROLL');
  });

  it('triggers emergency low-HP survival callout at <= 25 HP Stage 4+', () => {
    const lowHpState = MATCH_SCENARIOS[3].state;
    const econ = computeEconCallout(lowHpState, snapshot.comps[0]);
    expect(econ.urgency).toBe('alert');
    expect(econ.action).toContain('LOW HP');
  });

  it('tags shop units with UPGRADE when buying completes a 2-star unit', () => {
    // Stage 3-2 scenario holds 1x 2-star Qiyana (3 copies) + 1x 1-star Qiyana; let's create exact 2-copy pair
    const state = {
      ...MATCH_SCENARIOS[0].state,
      units: [
        { championId: 'DA_Qiyana19', stars: 1 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Qiyana19', stars: 1 as const, location: 'bench' as const, items: [] },
        { championId: 'DA_Gragas19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Evelynn19', stars: 1 as const, location: 'board' as const, items: [] },
      ],
      shop: ['DA_Qiyana19', 'DA_Ziggs19', 'DA_Taric19', null, null],
    };
    const advice = evaluateSituation(state, snapshot);
    expect(advice.shopAdvice[0].tag).toBe('UPGRADE');
    expect(advice.shopAdvice[0].note).toBe('Hits 2★');
  });

  it('counts unique board champions only for active traits', () => {
    const traits = computeActiveTraits(
      [
        { championId: 'DA_Qiyana19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Qiyana19', stars: 1, location: 'board', items: [] }, // duplicate must not double-count
        { championId: 'DA_Evelynn19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Graves19', stars: 1, location: 'bench', items: [] }, // bench must not count
      ],
      snapshot.champions,
      snapshot.traits
    );
    const renegade = traits.find((t) => t.traitId === 'DA_Renegade19');
    expect(renegade).toBeDefined();
    expect(renegade!.count).toBe(2);
    expect(renegade!.activeTier).toBe(1);
  });

  it('enforces Riot compliance: zero raw winrates or avg placement fields on augments', () => {
    for (const aug of snapshot.augments) {
      expect(['S', 'A', 'B', 'C', 'D']).toContain(aug.tier);
      expect('avgPlace' in aug).toBe(false);
      expect('winRate' in aug).toBe(false);
    }
  });
});
