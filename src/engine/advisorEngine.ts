import type {
  Champion,
  CompRecommendation,
  EconCallout,
  LiveGameState,
  MetaComp,
  OwnedUnit,
  SetSnapshot,
  ShopAdvice,
  SituationalAdvice,
  Trait,
} from '../types/tft';
import { SHOP_ODDS_BY_LEVEL, SET_19_UNLOCKS } from '../data/set19-rules';
import { combineComponents, computeCarouselPriority, findBestSlams } from './itemSolver';

/**
 * Parses stage strings like "3-2" into { stage: 3, round: 2 }.
 */
export function parseStage(stageStr: string): { stage: number; round: number } {
  const [s, r] = stageStr.split('-').map((n) => parseInt(n, 10));
  return {
    stage: Number.isFinite(s) ? s : 3,
    round: Number.isFinite(r) ? r : 2,
  };
}

/**
 * Counts active traits on the player's current board (unique champion IDs only, per TFT rules).
 */
export function computeActiveTraits(
  units: OwnedUnit[],
  champions: Record<string, Champion>,
  traits: Record<string, Trait>
): { traitId: string; count: number; activeTier: number; nextTier: number | null }[] {
  const uniqueBoardChamps = new Set(
    units.filter((u) => u.location === 'board').map((u) => u.championId)
  );
  const counts = new Map<string, number>();

  for (const champId of uniqueBoardChamps) {
    const champ = champions[champId];
    if (!champ) continue;
    for (const traitId of champ.traits) {
      counts.set(traitId, (counts.get(traitId) ?? 0) + 1);
    }
  }

  const list = [...counts.entries()]
    .map(([traitId, count]) => {
      const trait = traits[traitId];
      const breakpoints = trait?.breakpoints ?? [1];
      let activeTier = 0;
      let nextTier: number | null = null;
      for (const bp of breakpoints) {
        if (count >= bp) activeTier++;
        else if (nextTier === null) nextTier = bp;
      }
      return { traitId, count, activeTier, nextTier };
    })
    .sort((a, b) => {
      if ((b.activeTier > 0 ? 1 : 0) !== (a.activeTier > 0 ? 1 : 0)) {
        return (b.activeTier > 0 ? 1 : 0) - (a.activeTier > 0 ? 1 : 0);
      }
      return b.count - a.count;
    });

  return list;
}

/**
 * Computes ultra-concise TFT Econ & Leveling action callout from live match state + comp style.
 */
export function computeEconCallout(state: LiveGameState, targetComp: MetaComp | null): EconCallout {
  const { stage, round } = parseStage(state.stage);
  const style = targetComp?.style ?? 'Fast 8';
  const clampedLevel = Math.max(2, Math.min(11, state.level));
  const shopOdds = SHOP_ODDS_BY_LEVEL[clampedLevel] ?? SHOP_ODDS_BY_LEVEL[8];

  // Emergency low-HP survival rule
  if (state.hp <= 25 && stage >= 4) {
    return {
      action: state.gold >= 20 ? 'LOW HP • ROLL TO 0g' : 'ALL-IN • STABILIZE NOW',
      urgency: 'alert',
      subtag: `${state.hp} HP Critical`,
      shopOdds,
    };
  }

  // Set 19 Pyke Unlock reminder if target comp runs Pyke
  if (
    targetComp?.unlocks.includes('DA_Pyke19') &&
    state.level >= 7 &&
    state.gold >= 60 &&
    state.gold < 85 &&
    !state.units.some((u) => u.championId === 'DA_Pyke19')
  ) {
    return {
      action: `HOLD TO 85g (+${85 - state.gold}g) → UNLOCK PYKE`,
      urgency: 'act',
      subtag: 'Set 19 Unlock',
      shopOdds,
    };
  }

  // Reroll comp curves (Lvl 5 / 6 / 7)
  if (style === 'Lvl 5' || style === 'Lvl 6' || style === 'Lvl 7') {
    const rollLvl = style === 'Lvl 5' ? 5 : style === 'Lvl 6' ? 6 : 7;
    if (state.level < rollLvl) {
      if (rollLvl === 6 && stage === 3 && round >= 2) {
        return { action: 'PUSH LVL 6 • ROLL TO 30g', urgency: 'act', subtag: '3-2 Reroll Spike', shopOdds };
      }
      if (rollLvl === 7 && ((stage === 3 && round >= 5) || stage >= 4)) {
        return { action: 'PUSH LVL 7 • STABILIZE', urgency: 'act', subtag: '3-Cost Spike', shopOdds };
      }
      return {
        action: state.gold >= 50 ? `ECON → LVL ${rollLvl}` : `SAVE 50g • NO ROLL`,
        urgency: 'hold',
        subtag: `${style} Curve`,
        shopOdds,
      };
    }
    if (state.level === rollLvl) {
      if (state.gold >= 52) {
        return { action: `SLOW ROLL >50g @ LVL ${rollLvl}`, urgency: 'act', subtag: 'Chase 3★ Core', shopOdds };
      }
      return { action: `REBUILD 50g @ LVL ${rollLvl}`, urgency: 'hold', subtag: 'Keep Max Interest', shopOdds };
    }
    return { action: 'CAP BOARD • ADD 5-COSTS', urgency: 'hold', subtag: 'Late Game', shopOdds };
  }

  // Fast 8 / Fast 9 standard leveling curve
  if (stage === 2) {
    if (round === 1 && state.level < 4 && state.streak >= 0 && state.gold >= 4) {
      return { action: 'LVL 4 @ 2-1 • TEMPO', urgency: 'act', subtag: 'Win Streak Open', shopOdds };
    }
    if (round >= 5 && state.level < 5 && state.streak >= 2) {
      return { action: 'LVL 5 @ 2-5 • HOLD STREAK', urgency: 'act', subtag: `${state.streak}W Streak`, shopOdds };
    }
    if (state.streak <= -3) {
      return { action: 'MAX ECON • HOLD LOSS STREAK', urgency: 'hold', subtag: `${Math.abs(state.streak)}L Econ`, shopOdds };
    }
    return { action: 'MAKE INTEREST • SLAM TEMPO', urgency: 'hold', subtag: `${style} Open`, shopOdds };
  }

  if (stage === 3) {
    if (round === 2 && state.level < 6) {
      return { action: 'LVL 6 @ 3-2 • CHECK PAIRS', urgency: 'act', subtag: 'Stage 3 Tempo', shopOdds };
    }
    if (round >= 5 && state.level < 7 && state.gold >= 40) {
      return { action: 'LVL 7 @ 3-5 • UNLOCK 4g', urgency: 'act', subtag: 'Preserve HP', shopOdds };
    }
    return { action: 'SAVE FOR 4-2 LVL 8', urgency: 'hold', subtag: `${state.gold}g Banked`, shopOdds };
  }

  if (stage === 4) {
    if (state.level < 8 && round >= 2) {
      return { action: 'LVL 8 @ 4-2 • ROLL TO 20g', urgency: 'act', subtag: '4-Cost Rolldown', shopOdds };
    }
    if (state.level === 8 && round <= 2 && state.gold >= 30) {
      return { action: 'ROLL TO 20g • HIT 2★ CARRY', urgency: 'act', subtag: '4-2 Spike', shopOdds };
    }
    if (style === 'Fast 9' && state.level === 8 && state.hp >= 55 && state.gold >= 45) {
      return { action: 'STABLE • ECON FOR LVL 9', urgency: 'hold', subtag: 'Fast 9 Cap', shopOdds };
    }
    return { action: 'STABILIZE 2★ • HOLD 30g', urgency: 'hold', subtag: 'Mid-Late Tempo', shopOdds };
  }

  // Stage 5+
  if (state.level < 9 && state.gold >= 40) {
    return { action: 'PUSH LVL 9 • CAP 5-COSTS', urgency: 'act', subtag: 'Stage 5 Cap', shopOdds };
  }
  return { action: 'ROLL FOR 2★ 5-COSTS • SCOUT', urgency: 'act', subtag: 'Endgame', shopOdds };
}

/**
 * Scores how well a meta comp fits the player's current board, bench, items, components, stage & level.
 */
export function scoreCompMatch(
  comp: MetaComp,
  state: LiveGameState,
  snapshot: SetSnapshot
): CompRecommendation {
  const unitSet = new Set(comp.units);
  const ownedCounts = new Map<string, number>();
  const ownedBestStar = new Map<string, number>();
  const ownedCompletedItems = new Set<string>(state.completedItems);

  for (const u of state.units) {
    const copies = u.stars === 3 ? 9 : u.stars === 2 ? 3 : 1;
    ownedCounts.set(u.championId, (ownedCounts.get(u.championId) ?? 0) + copies);
    ownedBestStar.set(u.championId, Math.max(ownedBestStar.get(u.championId) ?? 0, u.stars));
    for (const itemId of u.items) ownedCompletedItems.add(itemId);
  }

  // 1. Unit overlap score (max 44 pts)
  let ownedUnitsCount = 0;
  let unitPoints = 0;
  const primaryCarries = new Set(comp.builds.slice(0, 2).map((b) => b.championId));
  const missingCoreUnits: string[] = [];

  for (const champId of comp.units) {
    if (ownedCounts.has(champId)) {
      ownedUnitsCount++;
      const star = ownedBestStar.get(champId) ?? 1;
      const weight = primaryCarries.has(champId) ? 9.5 : 5.5;
      unitPoints += weight + (star - 1) * 3.5;
    } else {
      missingCoreUnits.push(champId);
    }
  }
  // Sort missing core units so carries & lower-cost units show first
  missingCoreUnits.sort((a, b) => {
    const aCarry = primaryCarries.has(a) ? 0 : 1;
    const bCarry = primaryCarries.has(b) ? 0 : 1;
    if (aCarry !== bCarry) return aCarry - bCarry;
    return (snapshot.champions[b]?.cost ?? 1) - (snapshot.champions[a]?.cost ?? 1);
  });
  const clampedUnitScore = Math.min(44, unitPoints);

  // 2. Item + Component BIS Alignment (max 30 pts)
  const compBisItems = new Set<string>();
  for (const b of comp.builds) {
    for (const itemId of b.items) compBisItems.add(itemId);
  }
  for (const itemId of comp.topItems.slice(0, 4)) compBisItems.add(itemId);

  let slammedBisCount = 0;
  for (const ownedItem of ownedCompletedItems) {
    if (compBisItems.has(ownedItem)) slammedBisCount++;
  }

  const slammableItems = findBestSlams(state.components, comp, state.units, snapshot.items);
  const highSlams = slammableItems.filter((s) => s.priority === 'high').length;

  // Component partial matches
  let componentHits = 0;
  for (let i = 0; i < state.components.length; i++) {
    for (let j = i + 1; j < state.components.length; j++) {
      const built = combineComponents(state.components[i], state.components[j]);
      if (built && compBisItems.has(built)) componentHits++;
    }
  }
  const itemScore = Math.min(30, slammedBisCount * 10 + Math.min(2, highSlams) * 6 + Math.min(2, componentHits) * 2);

  // 3. Tempo / Stage / Level Fit (max 14 pts)
  const { stage } = parseStage(state.stage);
  let tempoScore = 9;
  if (comp.style === 'Lvl 5' && state.level >= 7 && ownedUnitsCount < 3) tempoScore = 2;
  else if (comp.style === 'Lvl 6' && state.level >= 8 && ownedUnitsCount < 3) tempoScore = 3;
  else if (comp.style === 'Fast 9' && state.hp <= 28 && stage >= 4 && state.level < 9) tempoScore = 3;
  else if (comp.style === 'Fast 8' && state.level >= 7) tempoScore = 13;
  else if ((comp.style === 'Lvl 6' || comp.style === 'Lvl 7') && ownedUnitsCount >= 3) tempoScore = 14;

  // 4. Meta Strength Bonus from live MetaTFT avgPlace (max 12 pts)
  const metaScore = Math.max(2, Math.min(12, Math.round((4.8 - comp.avgPlace) * 18)));

  const matchScore = Math.max(8, Math.min(99, Math.round(clampedUnitScore + itemScore + tempoScore + metaScore)));

  // Active Set 19 Unlock tracking for this comp
  const activeUnlocks = comp.unlocks
    .map((championId) => {
      const u = SET_19_UNLOCKS[championId];
      if (!u) return null;
      const alreadyOwned = ownedCounts.has(championId);
      const levelOk = state.level >= u.minLevel;
      const goldOk = !u.minGold || state.gold >= u.minGold;
      return {
        championId,
        shortRule: u.shortRule,
        ready: alreadyOwned || (levelOk && goldOk && ownedUnitsCount >= 2),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  // Concise tags (max 3 ultra-short chips, NO long sentences)
  const tags: string[] = [];
  if (ownedUnitsCount > 0) tags.push(`${ownedUnitsCount}/${comp.units.length} Units`);
  if (slammedBisCount > 0) tags.push(`${slammedBisCount} BIS`);
  else if (highSlams > 0) tags.push(`${highSlams} Slam Ready`);
  if (comp.tier === 'S') tags.push('S-Tier');
  else if (tempoScore >= 13) tags.push('Tempo Fit');
  if (unitSet.size > 0 && tags.length === 0) tags.push(comp.style);

  return {
    comp,
    matchScore,
    ownedUnitsCount,
    missingCoreUnits: missingCoreUnits.slice(0, 5),
    slammableItems,
    activeUnlocks,
    tags: tags.slice(0, 3),
  };
}

/**
 * Annotates the 5 shop cards with instant visual signals: BUY, UPGRADE, UNLOCK, or PIVOT.
 */
export function computeShopAdvice(
  shop: (string | null)[],
  state: LiveGameState,
  activeComp: CompRecommendation | null,
  topComps: CompRecommendation[],
  snapshot: SetSnapshot
): ShopAdvice[] {
  const activeUnits = new Set(activeComp?.comp.units ?? []);
  const threeStarSet = new Set(activeComp?.comp.threeStarTargets ?? []);
  const secondaryCompUnits = new Set(topComps.slice(1, 3).flatMap((r) => r.comp.units));

  // Count how many 1-star copies the player currently holds for each unit
  const copyCount = new Map<string, number>();
  for (const u of state.units) {
    const copies = u.stars === 3 ? 9 : u.stars === 2 ? 3 : 1;
    copyCount.set(u.championId, (copyCount.get(u.championId) ?? 0) + copies);
  }

  // Unlock helper traits needed by active comp's unlocks
  const neededUnlockTraits = new Set<string>();
  for (const unlockId of activeComp?.comp.unlocks ?? []) {
    if (!copyCount.has(unlockId)) {
      const rule = SET_19_UNLOCKS[unlockId];
      for (const t of rule?.requiredTraits ?? []) neededUnlockTraits.add(t);
    }
  }

  return shop.map((championId, slotIndex) => {
    if (!championId || !snapshot.champions[championId]) {
      return { slotIndex, championId, tag: null, note: '' };
    }

    const champ = snapshot.champions[championId];
    const held = copyCount.get(championId) ?? 0;
    const inActive = activeUnits.has(championId);

    // Check if buying completes a 2-star (held === 2) or 3-star (held === 8)
    if ((held === 2 || held === 8) && (inActive || champ.cost >= 3)) {
      return {
        slotIndex,
        championId,
        tag: 'UPGRADE',
        note: held === 8 ? 'Hits 3★' : 'Hits 2★',
      };
    }

    if (inActive) {
      if (held >= 3 && !threeStarSet.has(championId)) {
        return { slotIndex, championId, tag: null, note: '2★ Owned' };
      }
      return {
        slotIndex,
        championId,
        tag: 'BUY',
        note: threeStarSet.has(championId) ? '3★ Target' : 'Core Unit',
      };
    }

    // Check if unit unlocks a needed champion for active comp
    if (champ.traits.some((t) => neededUnlockTraits.has(t))) {
      return {
        slotIndex,
        championId,
        tag: 'UNLOCK',
        note: 'Unlock Piece',
      };
    }

    // High-cost pivot option in top-3 recommended comps
    if (champ.cost >= 4 && secondaryCompUnits.has(championId)) {
      return {
        slotIndex,
        championId,
        tag: 'PIVOT',
        note: 'Alt Carry',
      };
    }

    return { slotIndex, championId, tag: null, note: '' };
  });
}

/**
 * Full real-time situational evaluation engine.
 */
export function evaluateSituation(
  state: LiveGameState,
  snapshot: SetSnapshot
): SituationalAdvice {
  const scored = snapshot.comps
    .map((comp) => scoreCompMatch(comp, state, snapshot))
    .sort((a, b) => b.matchScore - a.matchScore);

  const pinned = state.pinnedCompId
    ? scored.find((r) => r.comp.id === state.pinnedCompId) ?? null
    : null;

  const activeComp = pinned ?? scored[0] ?? null;
  const topComps = scored.slice(0, 6);

  const econ = computeEconCallout(state, activeComp?.comp ?? null);
  const slams = findBestSlams(state.components, activeComp?.comp ?? null, state.units, snapshot.items);
  const carouselPriority = computeCarouselPriority(
    state.components,
    activeComp?.comp ?? null,
    snapshot.items
  );
  const shopAdvice = computeShopAdvice(state.shop, state, activeComp, topComps, snapshot);
  const activeTraits = computeActiveTraits(state.units, snapshot.champions, snapshot.traits);

  const unlockAlerts = (activeComp?.comp.unlocks ?? [])
    .map((championId) => {
      const u = SET_19_UNLOCKS[championId];
      if (!u) return null;
      const owned = state.units.some((unit) => unit.championId === championId);
      return {
        championId,
        shortRule: u.shortRule,
        minLevel: u.minLevel,
        ready: owned || (state.level >= u.minLevel && (!u.minGold || state.gold >= u.minGold)),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return {
    econ,
    topComps,
    activeComp,
    slams,
    carouselPriority,
    shopAdvice,
    activeTraits,
    unlockAlerts,
  };
}
