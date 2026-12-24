import { describe, expect, it } from 'vitest';
import { getBundledSnapshot } from '../services/tftDataService';
import { evaluateSituation } from '../engine/advisorEngine';
import { analyzeCompletedMatch, buildMatchRecord, upsertRoundSnapshot } from '../engine/matchAnalyzer';
import { MATCH_SCENARIOS } from '../data/set19-rules';

describe('matchAnalyzer', () => {
  const snapshot = getBundledSnapshot();

  it('upserts stage checkpoints chronologically and merges duplicate stages', () => {
    const s32 = MATCH_SCENARIOS[0].state;
    const s21 = MATCH_SCENARIOS[2].state;
    const adv32 = evaluateSituation(s32, snapshot);
    const adv21 = evaluateSituation(s21, snapshot);

    let rounds = upsertRoundSnapshot([], s32, adv32);
    rounds = upsertRoundSnapshot(rounds, s21, adv21);
    rounds = upsertRoundSnapshot(rounds, { ...s32, gold: 44 }, adv32);

    expect(rounds.map((r) => r.stage)).toEqual(['2-1', '3-2']);
    expect(rounds[1].gold).toBe(44);
  });

  it('flags greedy unspent gold and loose components on a Bot-4 elimination', () => {
    const comp = snapshot.comps.find((c) => c.name.includes('Vayne')) ?? snapshot.comps[0];
    const summary = analyzeCompletedMatch(
      {
        placement: 6,
        finalStage: '5-1',
        finalLevel: 7,
        finalGold: 32,
        finalHp: 0,
        units: [
          { championId: 'DA_Vayne19', stars: 1, location: 'board', items: ['DA_GuinsoosRageblade'] },
          { championId: 'DA_Gnar19', stars: 1, location: 'board', items: [] },
          { championId: 'DA_Draven19', stars: 1, location: 'board', items: [] },
          { championId: 'DA_TwistedFate19', stars: 1, location: 'board', items: [] },
          { championId: 'DA_Taric19', stars: 1, location: 'board', items: [] },
        ],
        looseComponents: [
          'DA_Component_BFSword',
          'DA_Component_ChainVest',
          'DA_Component_RecurveBow',
        ],
        comp,
        rounds: [],
      },
      snapshot
    );

    expect(summary.scores.econ).toBeLessThan(60);
    expect(summary.improvements.some((tip) => tip.includes('unspent'))).toBe(true);
    expect(summary.improvements.some((tip) => tip.includes('loose components'))).toBe(true);
  });

  it('awards S/S+ grade and strengths for a capped 1st-place reroll board', () => {
    const comp = snapshot.comps.find((c) => c.name.includes('Qiyana')) ?? snapshot.comps[0];
    const summary = analyzeCompletedMatch(
      {
        placement: 1,
        finalStage: '6-2',
        finalLevel: 8,
        finalGold: 4,
        finalHp: 28,
        units: [
          { championId: 'DA_Qiyana19', stars: 3, location: 'board', items: ['DA_EdgeOfNight', 'DA_HandOfJustice', 'DA_HandOfJustice'] },
          { championId: 'DA_Gragas19', stars: 3, location: 'board', items: ['DA_Evenshroud', 'DA_SunfireCape', 'DA_IonicSpark'] },
          { championId: 'DA_Evelynn19', stars: 3, location: 'board', items: ['DA_NashorsTooth', 'DA_RabadonsDeathcap', 'DA_StrikersFlail'] },
          { championId: 'DA_Ekko19', stars: 2, location: 'board', items: [] },
          { championId: 'DA_KSante19', stars: 2, location: 'board', items: [] },
          { championId: 'DA_Kennen19', stars: 2, location: 'board', items: [] },
          { championId: 'DA_Graves19', stars: 2, location: 'board', items: [] },
        ],
        looseComponents: [],
        comp,
        rounds: [
          { stage: '3-2', level: 6, gold: 52, hp: 78, streak: 3, boardCount: 6, slammedItems: 4, looseComponents: 1, econCallout: 'SLOW ROLL >50g @ LVL 6', recordedAt: new Date().toISOString() },
        ],
      },
      snapshot
    );

    expect(['S+', 'S']).toContain(summary.grade);
    expect(summary.strengths.length).toBeGreaterThan(0);
    expect(summary.improvements.length).toBeGreaterThan(0);
  });

  it('builds a full MatchRecord from live state and advice', () => {
    const state = MATCH_SCENARIOS[0].state;
    const advice = evaluateSituation(state, snapshot);
    const rec = buildMatchRecord({ placement: 2, gameState: state, advice, rounds: [] }, snapshot);

    expect(rec.placement).toBe(2);
    expect(rec.lpDelta).toBe(31);
    expect(rec.rounds.length).toBe(1);
    expect(rec.summary.improvements.length).toBeGreaterThan(0);
  });
});
