import type { MatchRecord, SetSnapshot } from '../types/tft';
import { analyzeCompletedMatch, estimateLpDelta } from '../engine/matchAnalyzer';

const STORAGE_KEY = 'hexveil_match_history_v1';

export interface MatchHistoryStats {
  totalMatches: number;
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  netLp: number;
  topCarryId: string | null;
  topCompName: string | null;
}

function buildSeedMatches(snapshot: SetSnapshot): MatchRecord[] {
  const now = Date.now();
  const findComp = (keyword: string) =>
    snapshot.comps.find((c) => c.name.toLowerCase().includes(keyword.toLowerCase())) ??
    snapshot.comps[0] ??
    null;

  const qiyanaComp = findComp('Qiyana');
  const kayleComp = findComp('Kayle');
  const vayneComp = findComp('Vayne');
  const threshComp = findComp('Thresh');
  const ahriComp = findComp('Ahri');

  const specs = [
    {
      id: 'seed-match-1',
      minsAgo: 38,
      placement: 1 as const,
      durationMin: 36,
      finalStage: '6-2',
      finalLevel: 8,
      finalGold: 6,
      finalHp: 34,
      comp: qiyanaComp,
      augments: ['DA_19_RenegadeCrown', 'DA_PrismaticTicket', 'DA_HoldTheLine'],
      looseComponents: ['DA_Component_NegatronCloak'],
      units: [
        { championId: 'DA_Qiyana19', stars: 3 as const, location: 'board' as const, items: ['DA_EdgeOfNight', 'DA_HandOfJustice', 'DA_HandOfJustice'] },
        { championId: 'DA_Evelynn19', stars: 3 as const, location: 'board' as const, items: ['DA_NashorsTooth', 'DA_RabadonsDeathcap', 'DA_StrikersFlail'] },
        { championId: 'DA_Gragas19', stars: 3 as const, location: 'board' as const, items: ['DA_Evenshroud', 'DA_IonicSpark', 'DA_SunfireCape'] },
        { championId: 'DA_Ekko19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Graves19', stars: 2 as const, location: 'board' as const, items: ['DA_ThiefsGloves'] },
        { championId: 'DA_KSante19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Kennen19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Pyke19', stars: 2 as const, location: 'board' as const, items: [] },
      ],
      rounds: [
        { stage: '2-1', level: 4, gold: 12, hp: 96, streak: 2, boardCount: 4, slammedItems: 1, looseComponents: 2, econCallout: 'PUSH LVL · STREAK', recordedAt: new Date(now - 72 * 60000).toISOString() },
        { stage: '3-2', level: 6, gold: 52, hp: 78, streak: 3, boardCount: 6, slammedItems: 3, looseComponents: 2, econCallout: 'SLOW ROLL >50g @ LVL 6', recordedAt: new Date(now - 60 * 60000).toISOString() },
        { stage: '4-2', level: 6, gold: 50, hp: 64, streak: 4, boardCount: 6, slammedItems: 6, looseComponents: 1, econCallout: 'SLOW ROLL >50g @ LVL 6', recordedAt: new Date(now - 50 * 60000).toISOString() },
        { stage: '5-2', level: 7, gold: 28, hp: 48, streak: 2, boardCount: 7, slammedItems: 8, looseComponents: 1, econCallout: 'PUSH LVL 8', recordedAt: new Date(now - 44 * 60000).toISOString() },
        { stage: '6-2', level: 8, gold: 6, hp: 34, streak: 5, boardCount: 8, slammedItems: 10, looseComponents: 1, econCallout: 'ROLL 5-COSTS', recordedAt: new Date(now - 38 * 60000).toISOString() },
      ],
    },
    {
      id: 'seed-match-2',
      minsAgo: 95,
      placement: 2 as const,
      durationMin: 35,
      finalStage: '6-1',
      finalLevel: 9,
      finalGold: 11,
      finalHp: 0,
      comp: kayleComp,
      augments: ['DA_TheDrop', 'DA_AllThatShimmers', 'DA_PromisedProtection'],
      looseComponents: ['DA_Component_ChainVest'],
      units: [
        { championId: 'DA_Kayle19', stars: 2 as const, location: 'board' as const, items: ['DA_GuinsoosRageblade', 'DA_JeweledGauntlet', 'DA_StrikersFlail'] },
        { championId: 'DA_Yorick19', stars: 2 as const, location: 'board' as const, items: ['DA_GargoyleStoneplate', 'DA_SpiritVisage', 'DA_WarmogsArmor'] },
        { championId: 'DA_Mel19', stars: 2 as const, location: 'board' as const, items: ['DA_Morellonomicon', 'DA_SpearOfShojin', 'DA_VoidStaff'] },
        { championId: 'DA_Smeech19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Galio19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Swain19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Bard19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Locke19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Olaf19', stars: 2 as const, location: 'board' as const, items: [] },
      ],
      rounds: [
        { stage: '2-1', level: 4, gold: 14, hp: 92, streak: 1, boardCount: 4, slammedItems: 1, looseComponents: 2, econCallout: 'ECON · SLAM TEMPO', recordedAt: new Date(now - 130 * 60000).toISOString() },
        { stage: '3-2', level: 6, gold: 48, hp: 74, streak: 2, boardCount: 6, slammedItems: 3, looseComponents: 2, econCallout: 'SAVE FOR 4-2 LVL 8', recordedAt: new Date(now - 118 * 60000).toISOString() },
        { stage: '4-2', level: 8, gold: 24, hp: 56, streak: -1, boardCount: 8, slammedItems: 6, looseComponents: 1, econCallout: 'ROLL TO 20g · 2★', recordedAt: new Date(now - 108 * 60000).toISOString() },
        { stage: '5-2', level: 9, gold: 18, hp: 28, streak: 3, boardCount: 9, slammedItems: 8, looseComponents: 1, econCallout: 'ROLL 5-COSTS', recordedAt: new Date(now - 100 * 60000).toISOString() },
        { stage: '6-1', level: 9, gold: 11, hp: 0, streak: -1, boardCount: 9, slammedItems: 9, looseComponents: 1, econCallout: 'ALL-IN NOW', recordedAt: new Date(now - 95 * 60000).toISOString() },
      ],
    },
    {
      id: 'seed-match-3',
      minsAgo: 170,
      placement: 5 as const,
      durationMin: 29,
      finalStage: '5-1',
      finalLevel: 7,
      finalGold: 26,
      finalHp: 0,
      comp: vayneComp,
      augments: ['DA_BackupBows', 'DA_BigGrabBag', 'DA_Ascension'],
      looseComponents: ['DA_Component_BFSword', 'DA_Component_GiantsBelt', 'DA_Component_NegatronCloak'],
      units: [
        { championId: 'DA_Vayne19', stars: 1 as const, location: 'board' as const, items: ['DA_GuinsoosRageblade', 'DA_InfinityEdge'] },
        { championId: 'DA_Zac19', stars: 2 as const, location: 'board' as const, items: ['DA_WarmogsArmor'] },
        { championId: 'DA_Yorick19', stars: 1 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Olaf19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Taric19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Graves19', stars: 1 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Gnar19', stars: 2 as const, location: 'board' as const, items: [] },
      ],
      rounds: [
        { stage: '2-1', level: 4, gold: 10, hp: 88, streak: -2, boardCount: 4, slammedItems: 0, looseComponents: 3, econCallout: 'ECON · SLAM TEMPO', recordedAt: new Date(now - 199 * 60000).toISOString() },
        { stage: '3-2', level: 6, gold: 22, hp: 62, streak: -3, boardCount: 6, slammedItems: 2, looseComponents: 4, econCallout: 'SAVE FOR 4-2 LVL 8', recordedAt: new Date(now - 188 * 60000).toISOString() },
        { stage: '4-2', level: 7, gold: 34, hp: 36, streak: -2, boardCount: 7, slammedItems: 3, looseComponents: 4, econCallout: 'LVL 8 · ROLL 20g', recordedAt: new Date(now - 178 * 60000).toISOString() },
        { stage: '5-1', level: 7, gold: 26, hp: 0, streak: -4, boardCount: 7, slammedItems: 3, looseComponents: 3, econCallout: 'LOW HP · ROLL 0g', recordedAt: new Date(now - 170 * 60000).toISOString() },
      ],
    },
    {
      id: 'seed-match-4',
      minsAgo: 260,
      placement: 3 as const,
      durationMin: 34,
      finalStage: '5-5',
      finalLevel: 8,
      finalGold: 8,
      finalHp: 0,
      comp: threshComp,
      augments: ['DA_CalculatedLoss', 'DA_PatienceIsAVirtue', 'DA_HoldTheLine'],
      looseComponents: ['DA_Component_TearOfTheGoddess'],
      units: [
        { championId: 'DA_Thresh19', stars: 2 as const, location: 'board' as const, items: ['DA_Crownguard', 'DA_GargoyleStoneplate', 'DA_SpiritVisage'] },
        { championId: 'DA_Jhin19', stars: 2 as const, location: 'board' as const, items: ['DA_InfinityEdge', 'DA_LastWhisper', 'DA_Deathblade'] },
        { championId: 'DA_Vladimir19', stars: 2 as const, location: 'board' as const, items: ['DA_BlueBuff', 'DA_Morellonomicon'] },
        { championId: 'DA_Galio19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_KSante19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Nasus19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Lucian19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Mel19', stars: 1 as const, location: 'board' as const, items: [] },
      ],
      rounds: [
        { stage: '2-1', level: 4, gold: 16, hp: 86, streak: -2, boardCount: 4, slammedItems: 1, looseComponents: 2, econCallout: 'ECON · SLAM TEMPO', recordedAt: new Date(now - 294 * 60000).toISOString() },
        { stage: '3-2', level: 6, gold: 54, hp: 64, streak: -1, boardCount: 6, slammedItems: 3, looseComponents: 2, econCallout: 'SAVE FOR 4-2 LVL 8', recordedAt: new Date(now - 282 * 60000).toISOString() },
        { stage: '4-2', level: 8, gold: 18, hp: 46, streak: 3, boardCount: 8, slammedItems: 6, looseComponents: 1, econCallout: 'ROLL TO 20g · 2★', recordedAt: new Date(now - 270 * 60000).toISOString() },
        { stage: '5-5', level: 8, gold: 8, hp: 0, streak: -2, boardCount: 8, slammedItems: 8, looseComponents: 1, econCallout: 'ALL-IN NOW', recordedAt: new Date(now - 260 * 60000).toISOString() },
      ],
    },
    {
      id: 'seed-match-5',
      minsAgo: 420,
      placement: 6 as const,
      durationMin: 27,
      finalStage: '4-6',
      finalLevel: 8,
      finalGold: 24,
      finalHp: 0,
      comp: ahriComp,
      augments: ['DA_EpicRolldown', 'DA_BeltSmith1', 'DA_BacklineBlueprint'],
      looseComponents: ['DA_Component_NeedlesslyLargeRod', 'DA_Component_ChainVest', 'DA_Component_TearOfTheGoddess'],
      units: [
        { championId: 'DA_19_Ahri', stars: 2 as const, location: 'board' as const, items: ['DA_BlueBuff', 'DA_JeweledGauntlet'] },
        { championId: 'DA_Garen19', stars: 2 as const, location: 'board' as const, items: ['DA_GargoyleStoneplate'] },
        { championId: 'DA_Leona19', stars: 1 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Galio19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Lucian19', stars: 2 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Yuumi19', stars: 1 as const, location: 'board' as const, items: [] },
        { championId: 'DA_KSante19', stars: 1 as const, location: 'board' as const, items: [] },
        { championId: 'DA_Illaoi19', stars: 2 as const, location: 'board' as const, items: [] },
      ],
      rounds: [
        { stage: '2-1', level: 4, gold: 14, hp: 90, streak: 1, boardCount: 4, slammedItems: 1, looseComponents: 2, econCallout: 'ECON · SLAM TEMPO', recordedAt: new Date(now - 447 * 60000).toISOString() },
        { stage: '3-2', level: 6, gold: 42, hp: 58, streak: -2, boardCount: 6, slammedItems: 2, looseComponents: 3, econCallout: 'SAVE FOR 4-2 LVL 8', recordedAt: new Date(now - 436 * 60000).toISOString() },
        { stage: '4-2', level: 8, gold: 28, hp: 22, streak: -3, boardCount: 8, slammedItems: 3, looseComponents: 4, econCallout: 'LOW HP · ROLL 0g', recordedAt: new Date(now - 425 * 60000).toISOString() },
        { stage: '4-6', level: 8, gold: 24, hp: 0, streak: -4, boardCount: 8, slammedItems: 3, looseComponents: 3, econCallout: 'LOW HP · ROLL 0g', recordedAt: new Date(now - 420 * 60000).toISOString() },
      ],
    },
  ];

  return specs.map((sp) => {
    const traitCounts = new Map<string, number>();
    const seen = new Set<string>();
    for (const u of sp.units) {
      if (seen.has(u.championId)) continue;
      seen.add(u.championId);
      const ch = snapshot.champions[u.championId];
      if (!ch) continue;
      for (const tid of ch.traits) {
        traitCounts.set(tid, (traitCounts.get(tid) ?? 0) + 1);
      }
    }
    const activeTraits = [...traitCounts.entries()]
      .map(([traitId, count]) => ({ traitId, count }))
      .filter((t) => {
        const bp = snapshot.traits[t.traitId]?.breakpoints[0] ?? 2;
        return t.count >= bp;
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const summary = analyzeCompletedMatch(
      {
        placement: sp.placement,
        finalStage: sp.finalStage,
        finalLevel: sp.finalLevel,
        finalGold: sp.finalGold,
        finalHp: sp.finalHp,
        units: sp.units,
        looseComponents: sp.looseComponents,
        comp: sp.comp,
        rounds: sp.rounds,
      },
      snapshot
    );

    return {
      id: sp.id,
      playedAt: new Date(now - sp.minsAgo * 60000).toISOString(),
      patch: snapshot.patch,
      placement: sp.placement,
      lpDelta: estimateLpDelta(sp.placement),
      durationMin: sp.durationMin,
      finalStage: sp.finalStage,
      finalLevel: sp.finalLevel,
      finalGold: sp.finalGold,
      finalHp: sp.finalHp,
      compId: sp.comp?.id ?? null,
      compName: sp.comp?.name ?? 'Custom Flex',
      compTier: sp.comp?.tier ?? 'A',
      compStyle: sp.comp?.style ?? 'Fast 8',
      units: sp.units,
      looseComponents: sp.looseComponents,
      augments: sp.augments,
      activeTraits,
      rounds: sp.rounds,
      source: 'sample' as const,
      summary,
    };
  });
}

export function loadMatchHistory(snapshot: SetSnapshot): MatchRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MatchRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seeded Set 19 history if storage is unavailable
  }
  const seeded = buildSeedMatches(snapshot);
  saveMatchHistory(seeded);
  return seeded;
}

export function saveMatchHistory(records: MatchRecord[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeHistoryStats(records: MatchRecord[]): MatchHistoryStats {
  if (records.length === 0) {
    return {
      totalMatches: 0,
      avgPlace: 0,
      top4Rate: 0,
      winRate: 0,
      netLp: 0,
      topCarryId: null,
      topCompName: null,
    };
  }
  const total = records.length;
  const avgPlace = Number(
    (records.reduce((acc, m) => acc + m.placement, 0) / total).toFixed(2)
  );
  const top4Rate = Math.round((records.filter((m) => m.placement <= 4).length / total) * 100);
  const winRate = Math.round((records.filter((m) => m.placement === 1).length / total) * 100);
  const netLp = records.reduce((acc, m) => acc + m.lpDelta, 0);

  const carryCounts = new Map<string, number>();
  const compCounts = new Map<string, number>();
  for (const m of records) {
    compCounts.set(m.compName, (compCounts.get(m.compName) ?? 0) + 1);
    const topUnit = m.units.slice().sort((a, b) => b.items.length - a.items.length || b.stars - a.stars)[0];
    if (topUnit) {
      carryCounts.set(topUnit.championId, (carryCounts.get(topUnit.championId) ?? 0) + 1);
    }
  }

  const topCarryId = [...carryCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const topCompName = [...compCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return { totalMatches: total, avgPlace, top4Rate, winRate, netLp, topCarryId, topCompName };
}

export function exportMatchHistoryJson(records: MatchRecord[]): void {
  const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hexveil-match-history-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
