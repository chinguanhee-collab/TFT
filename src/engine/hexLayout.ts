import type { Champion, CarryBuild, HexPlacement } from '../types/tft';

/**
 * Generates an intelligent 4x7 TFT hexagonal positioning layout for any team comp.
 * Row 0 = Frontline (closest to enemy), Row 1 = Second row, Row 2 = Mid-back, Row 3 = Backline.
 * Col 0..6 = Left to Right.
 */
export function generateHexLayout(
  unitIds: string[],
  champions: Record<string, Champion>,
  builds: CarryBuild[],
  threeStarTargets: string[]
): HexPlacement[] {
  const occupied = new Set<string>();
  const placements: HexPlacement[] = [];

  const carryMap = new Map<string, string[]>();
  for (const b of builds) {
    if (!carryMap.has(b.championId)) {
      carryMap.set(b.championId, b.items.slice(0, 3));
    }
  }

  const starSet = new Set(threeStarTargets);
  const validUnits = unitIds.filter((id) => Boolean(champions[id]));

  // Sort tanks by priority (main itemized tank first, then highest cost)
  const tanks = validUnits
    .filter((id) => champions[id].role === 'tank')
    .sort((a, b) => {
      const aItems = carryMap.get(a)?.length ?? 0;
      const bItems = carryMap.get(b)?.length ?? 0;
      if (bItems !== aItems) return bItems - aItems;
      return champions[b].cost - champions[a].cost;
    });

  const melees = validUnits
    .filter((id) => champions[id].role === 'melee_ad' || champions[id].role === 'melee_ap')
    .sort((a, b) => {
      const aItems = carryMap.get(a)?.length ?? 0;
      const bItems = carryMap.get(b)?.length ?? 0;
      if (bItems !== aItems) return bItems - aItems;
      return champions[b].cost - champions[a].cost;
    });

  const backliners = validUnits
    .filter((id) => champions[id].role === 'ranged_ad' || champions[id].role === 'ranged_ap' || champions[id].role === 'support')
    .sort((a, b) => {
      const aItems = carryMap.get(a)?.length ?? 0;
      const bItems = carryMap.get(b)?.length ?? 0;
      if (bItems !== aItems) return bItems - aItems;
      return champions[b].cost - champions[a].cost;
    });

  const claim = (
    championId: string,
    candidates: [number, number][],
    opts: { isCarry?: boolean; isTank?: boolean }
  ) => {
    for (const [r, c] of candidates) {
      const key = `${r},${c}`;
      if (!occupied.has(key)) {
        occupied.add(key);
        const items = carryMap.get(championId);
        placements.push({
          championId,
          row: r,
          col: c,
          isCarry: opts.isCarry,
          isTank: opts.isTank,
          starTarget: starSet.has(championId) ? 3 : 2,
          items,
        });
        return;
      }
    }
    // Fallback to any open hex
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 7; c++) {
        const key = `${r},${c}`;
        if (!occupied.has(key)) {
          occupied.add(key);
          placements.push({
            championId,
            row: r,
            col: c,
            isCarry: opts.isCarry,
            isTank: opts.isTank,
            starTarget: starSet.has(championId) ? 3 : 2,
            items: carryMap.get(championId),
          });
          return;
        }
      }
    }
  };

  // Special Set 19 rule: Emo Amumu gets solo-frontline center hex when present
  const amumuIndex = tanks.indexOf('DA_Amumu19');
  if (amumuIndex !== -1) {
    tanks.splice(amumuIndex, 1);
    claim('DA_Amumu19', [[0, 3]], { isTank: true });
    // Place remaining tanks on row 0 far flanks or row 1 so Amumu stays isolated
    const secondarySlots: [number, number][] = [
      [0, 1], [0, 5], [0, 0], [0, 6], [1, 2], [1, 4],
    ];
    tanks.forEach((id, idx) => claim(id, secondarySlots, { isTank: idx === 0 }));
  } else {
    // Standard frontline spread centered at (0,3)
    const frontSlots: [number, number][] = [
      [0, 3], [0, 2], [0, 4], [0, 1], [0, 5], [0, 0], [0, 6], [1, 3], [1, 2],
    ];
    tanks.forEach((id, idx) => claim(id, frontSlots, { isTank: idx === 0 }));
  }

  // Melee carries tuck on flanks or 2nd row to avoid initial focus fire
  const meleeSlots: [number, number][] = [
    [0, 1], [0, 5], [1, 1], [1, 5], [0, 0], [0, 6], [1, 2], [1, 4], [2, 1],
  ];
  melees.forEach((id, idx) => {
    const hasItems = (carryMap.get(id)?.length ?? 0) > 0;
    claim(id, meleeSlots, { isCarry: hasItems || idx === 0 });
  });

  // Backliners: primary carry in far-right corner (3,6), secondary in far-left (3,0), support flanking
  const backSlots: [number, number][] = [
    [3, 6], [3, 0], [3, 5], [3, 1], [3, 4], [3, 2], [3, 3], [2, 6], [2, 0], [2, 5],
  ];
  backliners.forEach((id, idx) => {
    const hasItems = (carryMap.get(id)?.length ?? 0) > 0;
    claim(id, backSlots, { isCarry: hasItems || idx === 0 });
  });

  return placements;
}
