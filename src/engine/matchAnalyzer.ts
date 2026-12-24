import type {
  CompStyle,
  LiveGameState,
  MatchCoachingSummary,
  MatchGrade,
  MatchRecord,
  MatchRoundSnapshot,
  MetaComp,
  OwnedUnit,
  SetSnapshot,
  SituationalAdvice,
} from '../types/tft';

const ANTI_HEAL_ITEMS = new Set(['DA_SunfireCape', 'DA_Morellonomicon', 'DA_RedBuff']);
const SHRED_ITEMS = new Set(['DA_VoidStaff', 'DA_IonicSpark', 'DA_LastWhisper', 'DA_Evenshroud']);

export function estimateLpDelta(placement: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8): number {
  const table: Record<number, number> = {
    1: 42,
    2: 31,
    3: 20,
    4: 10,
    5: -10,
    6: -21,
    7: -32,
    8: -44,
  };
  return table[placement] ?? 0;
}

export function stageSortValue(stage: string): number {
  const [s = 2, r = 1] = stage.split('-').map((n) => parseInt(n, 10) || 0);
  return s * 10 + r;
}

/**
 * Captures or updates a stage checkpoint as the player progresses through the match.
 */
export function upsertRoundSnapshot(
  existing: MatchRoundSnapshot[],
  state: LiveGameState,
  advice: SituationalAdvice
): MatchRoundSnapshot[] {
  const slammedItems =
    state.units.reduce((acc, u) => acc + u.items.length, 0) + state.completedItems.length;
  const boardCount = state.units.filter((u) => u.location === 'board').length;

  const snap: MatchRoundSnapshot = {
    stage: state.stage,
    level: state.level,
    gold: state.gold,
    hp: state.hp,
    streak: state.streak,
    boardCount,
    slammedItems,
    looseComponents: state.components.length,
    econCallout: advice.econ.action,
    recordedAt: new Date().toISOString(),
  };

  const next = existing.filter((r) => r.stage !== state.stage);
  next.push(snap);
  return next.sort((a, b) => stageSortValue(a.stage) - stageSortValue(b.stage));
}

export interface AnalyzeMatchInput {
  placement: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  finalStage: string;
  finalLevel: number;
  finalGold: number;
  finalHp: number;
  units: OwnedUnit[];
  looseComponents: string[];
  comp: MetaComp | null;
  rounds: MatchRoundSnapshot[];
}

/**
 * Produces a concise, data-backed post-match performance grade and "How to Improve" summary
 * grounded in real TFT fundamentals (economy, item slams, shred/anti-heal, frontline, cap).
 */
export function analyzeCompletedMatch(
  input: AnalyzeMatchInput,
  snapshot: SetSnapshot
): MatchCoachingSummary {
  const { placement, finalStage, finalLevel, finalGold, finalHp, units, looseComponents, comp, rounds } =
    input;

  const boardUnits = units.filter((u) => u.location === 'board');
  const activeUnits = boardUnits.length > 0 ? boardUnits : units;
  const equippedItems = activeUnits.flatMap((u) => u.items);
  const compStyle: CompStyle = comp?.style ?? 'Fast 8';
  const stageNum = parseInt(finalStage.split('-')[0] ?? '4', 10) || 4;

  const strengths: string[] = [];
  const improvements: string[] = [];

  // ── 1. Economy & Tempo Score (0..100) ──────────────────────────────────────
  let econScore = placement <= 4 ? 78 : 58;

  // Greedy death with unspent gold
  const eliminatedLowHp = placement >= 5 && finalHp <= 15;
  if (eliminatedLowHp && finalGold >= 20) {
    econScore -= 24;
    improvements.push(
      `Ended with ${finalGold}g unspent — roll to 0g below 25 HP to save 1–2 placements.`
    );
  } else if (placement <= 4 && finalGold <= 16) {
    econScore += 10;
    strengths.push('Clean Endgame Spend');
  }

  // Stage 3 econ discipline from collected checkpoints
  const stage3Rounds = rounds.filter((r) => r.stage.startsWith('3-'));
  const avgStage3Gold =
    stage3Rounds.length > 0
      ? stage3Rounds.reduce((acc, r) => acc + r.gold, 0) / stage3Rounds.length
      : null;

  if (avgStage3Gold !== null) {
    if (avgStage3Gold >= 45) {
      econScore += 12;
      strengths.push('50g Interest Discipline');
    } else if (avgStage3Gold < 25 && (compStyle === 'Fast 8' || compStyle === 'Fast 9')) {
      econScore -= 14;
      improvements.push(
        `Averaged ${Math.round(avgStage3Gold)}g in Stage 3 — preserve 50g interest before your 4-2 Fast 8 rolldown.`
      );
    }
  }

  // Fast 8 / Fast 9 leveling reach
  if ((compStyle === 'Fast 8' || compStyle === 'Fast 9') && stageNum >= 4 && finalLevel < 8) {
    econScore -= 16;
    improvements.push(
      `Stopped at Lvl ${finalLevel} on a ${compStyle} comp — prioritize XP to hit Lvl 8 at 4-2 for 4-cost carries.`
    );
  } else if (finalLevel >= 9 && placement <= 3) {
    econScore += 10;
    strengths.push(`Capped at Lvl ${finalLevel}`);
  }

  // ── 2. Itemization & Slam Timing Score (0..100) ────────────────────────────
  let itemScore = 72;
  const carryBuild = comp?.builds[0] ?? null;
  const primaryCarry = carryBuild
    ? activeUnits.find((u) => u.championId === carryBuild.championId)
    : activeUnits.slice().sort((a, b) => b.items.length - a.items.length)[0];

  const primaryCarryName = primaryCarry
    ? snapshot.champions[primaryCarry.championId]?.name ?? 'Main Carry'
    : carryBuild
      ? snapshot.champions[carryBuild.championId]?.name ?? 'Main Carry'
      : 'Main Carry';

  if (looseComponents.length >= 3) {
    itemScore -= 20;
    improvements.push(
      `Left ${looseComponents.length} loose components on bench — slam flexible items in Stage 2–3 to save HP.`
    );
  } else if (looseComponents.length <= 1 && equippedItems.length >= 6) {
    itemScore += 10;
    strengths.push('Zero Wasted Components');
  }

  // Check Stage 3–4 idle components in collected rounds
  const idleRounds = rounds.filter(
    (r) => (r.stage.startsWith('3-') || r.stage.startsWith('4-')) && r.looseComponents >= 4
  );
  if (idleRounds.length > 0 && looseComponents.length < 3) {
    itemScore -= 10;
    improvements.push(
      `Held 4+ unslammed components at ${idleRounds[0].stage} — slam earlier to preserve win streak & HP.`
    );
  }

  // Carry BIS alignment
  if (carryBuild && primaryCarry) {
    const bisSet = new Set(carryBuild.items);
    const bisHits = primaryCarry.items.filter((it) => bisSet.has(it)).length;
    if (bisHits >= 2 && primaryCarry.items.length === 3) {
      itemScore += 14;
      strengths.push(`${bisHits}/3 BIS on ${primaryCarryName}`);
    } else if (primaryCarry.items.length < 3) {
      itemScore -= 14;
      improvements.push(
        `${primaryCarryName} only held ${primaryCarry.items.length}/3 items — finish your primary carry first.`
      );
    }
  }

  // Anti-heal & Shred coverage
  const hasAntiHeal = equippedItems.some((it) => ANTI_HEAL_ITEMS.has(it));
  const hasShred = equippedItems.some((it) => SHRED_ITEMS.has(it));
  if (stageNum >= 4 && !hasShred && equippedItems.length >= 5) {
    itemScore -= 8;
    const isAp =
      primaryCarry &&
      (snapshot.champions[primaryCarry.championId]?.role === 'ranged_ap' ||
        snapshot.champions[primaryCarry.championId]?.role === 'melee_ap');
    improvements.push(
      isAp
        ? 'No MR Shred (Void Staff / Ionic Spark) — build shred by Stage 4 for AP carries.'
        : 'No Armor Sunder (Last Whisper / Evenshroud) — add sunder to melt late-game tanks.'
    );
  }
  if (stageNum >= 4 && !hasAntiHeal && equippedItems.length >= 6 && improvements.length < 3) {
    itemScore -= 6;
    improvements.push('Add Anti-Heal (Sunfire / Morello / Red Buff) to cut frontline sustain.');
  }

  // ── 3. Board Cap & Frontline Score (0..100) ────────────────────────────────
  let boardScore = placement <= 4 ? 76 : 56;
  const tankCount = activeUnits.filter((u) => {
    const ch = snapshot.champions[u.championId];
    return ch?.zone === 'front' || ch?.role === 'tank';
  }).length;
  const twoStarOrHigher = activeUnits.filter((u) => u.stars >= 2).length;
  const threeStarUnits = activeUnits.filter((u) => u.stars === 3);

  if (tankCount <= 1 && activeUnits.length >= 5) {
    boardScore -= 18;
    improvements.push(
      'Frontline was too thin (≤1 tank) — field 2–3 tanks so carries survive long enough to cast.'
    );
  } else if (tankCount >= 3) {
    boardScore += 8;
  }

  // Reroll 3-star completion check
  const isReroll = compStyle === 'Lvl 5' || compStyle === 'Lvl 6' || compStyle === 'Lvl 7';
  if (isReroll && comp && comp.threeStarTargets.length > 0) {
    const target3Hit = comp.threeStarTargets.some((tId) =>
      activeUnits.some((u) => u.championId === tId && u.stars === 3)
    );
    if (target3Hit) {
      boardScore += 14;
      strengths.push('3★ Reroll Carry Hit');
    } else if (stageNum >= 4) {
      boardScore -= 14;
      const targetName = snapshot.champions[comp.threeStarTargets[0]]?.name ?? 'core carry';
      improvements.push(
        `Missed 3★ ${targetName} on a ${compStyle} reroll — slow-roll >50g before pushing levels.`
      );
    }
  } else if (threeStarUnits.length > 0) {
    boardScore += 12;
    strengths.push(`${threeStarUnits.length}× 3★ Unit`);
  }

  if (activeUnits.length >= 6 && twoStarOrHigher < Math.ceil(activeUnits.length * 0.5)) {
    boardScore -= 12;
    improvements.push(
      `Only ${twoStarOrHigher}/${activeUnits.length} units were 2★+ — stabilize with upgraded pairs before going greed.`
    );
  } else if (activeUnits.length >= 6 && twoStarOrHigher >= Math.ceil(activeUnits.length * 0.75)) {
    boardScore += 10;
    strengths.push('High 2★ Upgrade Rate');
  }

  // Clamp scores
  const scores = {
    econ: Math.max(25, Math.min(99, Math.round(econScore))),
    items: Math.max(25, Math.min(99, Math.round(itemScore))),
    board: Math.max(25, Math.min(99, Math.round(boardScore))),
  };

  // Ensure even 1st-place wins get 1 concise next-level cap tip
  if (improvements.length === 0) {
    improvements.push(
      finalLevel < 9
        ? 'Great game — next ceiling: push Lvl 9 earlier to splash a 5-cost legendary.'
        : 'Clean cap — scout top-2 boards on Stage 5+ to mirror opposite-side carry positioning.'
    );
  }
  if (strengths.length === 0) {
    strengths.push(placement <= 4 ? 'Consistent Top-4 Tempo' : 'Solid Comp Direction');
  }

  const avgScore = (scores.econ + scores.items + scores.board) / 3;
  let grade: MatchGrade = 'B';
  if (placement === 1 && avgScore >= 82) grade = 'S+';
  else if (placement <= 2 || avgScore >= 82) grade = 'S';
  else if (placement <= 4 || avgScore >= 72) grade = 'A';
  else if (placement <= 6 && avgScore >= 58) grade = 'B';
  else grade = 'C';

  const headline =
    placement === 1
      ? `Dominant 1st · ${comp?.name ?? 'Flex Board'}`
      : placement <= 4
        ? `Solid Top 4 (#${placement}) · Tighten cap to turn into 1st`
        : `Bot 4 (#${placement}) · Focus on ${scores.econ <= scores.items && scores.econ <= scores.board ? 'econ tempo' : scores.items <= scores.board ? 'earlier item slams' : 'frontline upgrades'}`;

  return {
    grade,
    headline,
    scores,
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 3),
  };
}

export interface BuildMatchRecordInput {
  placement: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  gameState: LiveGameState;
  advice: SituationalAdvice;
  rounds: MatchRoundSnapshot[];
  durationMin?: number;
  source?: 'live-auto' | 'manual' | 'sample';
  playedAt?: string;
}

export function buildMatchRecord(
  input: BuildMatchRecordInput,
  snapshot: SetSnapshot
): MatchRecord {
  const { placement, gameState, advice, source = 'manual' } = input;
  const activeComp = advice.activeComp?.comp ?? null;
  const finalizedRounds = upsertRoundSnapshot(input.rounds, gameState, advice);
  const summary = analyzeCompletedMatch(
    {
      placement,
      finalStage: gameState.stage,
      finalLevel: gameState.level,
      finalGold: gameState.gold,
      finalHp: placement === 1 ? Math.max(1, gameState.hp) : 0,
      units: gameState.units,
      looseComponents: gameState.components,
      comp: activeComp,
      rounds: finalizedRounds,
    },
    snapshot
  );

  return {
    id: `match-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    playedAt: input.playedAt ?? new Date().toISOString(),
    patch: snapshot.patch,
    placement,
    lpDelta: estimateLpDelta(placement),
    durationMin: input.durationMin ?? Math.max(22, Math.min(41, 20 + stageSortValue(gameState.stage) / 3 | 0)),
    finalStage: gameState.stage,
    finalLevel: gameState.level,
    finalGold: gameState.gold,
    finalHp: placement === 1 ? Math.max(1, gameState.hp) : 0,
    compId: activeComp?.id ?? null,
    compName: activeComp?.name ?? 'Custom Flex Board',
    compTier: activeComp?.tier ?? 'A',
    compStyle: activeComp?.style ?? 'Flex',
    units: gameState.units.map((u) => ({ ...u, items: [...u.items] })),
    looseComponents: [...gameState.components],
    augments: [...gameState.augments],
    activeTraits: advice.activeTraits
      .filter((t) => t.activeTier > 0)
      .slice(0, 6)
      .map((t) => ({ traitId: t.traitId, count: t.count })),
    rounds: finalizedRounds,
    source,
    summary,
  };
}
