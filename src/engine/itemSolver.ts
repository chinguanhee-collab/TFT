import type { MetaComp, OwnedUnit, SlamSuggestion, TftItem } from '../types/tft';
import { ITEM_RECIPES, BASE_COMPONENTS } from '../data/set19-rules';

const RECIPE_LOOKUP = new Map<string, string>();
for (const r of ITEM_RECIPES) {
  const key = [...r.components].sort().join('+');
  RECIPE_LOOKUP.set(key, r.id);
}

export function combineComponents(compA: string, compB: string): string | null {
  const key = [compA, compB].sort().join('+');
  return RECIPE_LOOKUP.get(key) ?? null;
}

export interface CraftableMatch {
  itemId: string;
  components: [string, string];
  shortStat: string;
  roleTag: string;
}

/**
 * Returns all unique craftable items / emblems possible from the player's loose components.
 */
export function getCraftableFromComponents(
  components: string[],
  items: Record<string, TftItem>
): CraftableMatch[] {
  const seen = new Set<string>();
  const results: CraftableMatch[] = [];

  for (let i = 0; i < components.length; i++) {
    for (let j = i + 1; j < components.length; j++) {
      const resultId = combineComponents(components[i], components[j]);
      if (!resultId || seen.has(resultId)) continue;
      seen.add(resultId);
      const item = items[resultId];
      if (!item) continue;
      results.push({
        itemId: resultId,
        components: [components[i], components[j]],
        shortStat: item.shortStat,
        roleTag: item.roleTag ?? 'Util',
      });
    }
  }

  // Sort by ranked MetaTFT avgPlace (lower = better)
  results.sort((a, b) => (items[a.itemId]?.avgPlace ?? 4.6) - (items[b.itemId]?.avgPlace ?? 4.6));
  return results;
}

/**
 * Finds the highest-priority "Slam Now" items from current loose components
 * tailored to the target comp's BIS carries & tanks and the player's current board.
 */
export function findBestSlams(
  components: string[],
  targetComp: MetaComp | null,
  ownedUnits: OwnedUnit[],
  items: Record<string, TftItem>
): SlamSuggestion[] {
  const craftable = getCraftableFromComponents(components, items);
  if (craftable.length === 0) return [];

  const ownedBoardIds = new Set(
    ownedUnits.filter((u) => u.location === 'board').map((u) => u.championId)
  );
  const ownedAllIds = new Set(ownedUnits.map((u) => u.championId));

  const suggestions: (SlamSuggestion & { score: number })[] = [];

  for (const craft of craftable) {
    let score = 0;
    let targetChampionId: string | null = null;
    let reason = craft.roleTag;
    let priority: 'high' | 'medium' = 'medium';

    if (targetComp) {
      // Check BIS carry/tank builds first
      for (let bIdx = 0; bIdx < targetComp.builds.length; bIdx++) {
        const build = targetComp.builds[bIdx];
        if (build.items.includes(craft.itemId)) {
          const isPrimary = bIdx === 0;
          const alreadyOwned = ownedBoardIds.has(build.championId) || ownedAllIds.has(build.championId);
          score = Math.max(score, (isPrimary ? 100 : 80) + (alreadyOwned ? 18 : 0));
          targetChampionId = build.championId;
          reason = isPrimary ? 'BIS Carry' : 'Core Build';
          priority = 'high';
        }
      }

      // Check top comp items
      if (score === 0 && targetComp.topItems.includes(craft.itemId)) {
        score = 65;
        targetChampionId = targetComp.builds[0]?.championId ?? targetComp.units[0] ?? null;
        reason = 'Comp Core';
        priority = 'high';
      }
    }

    // Flexible universal tempo slams (anti-heal, shred, generic frontline)
    if (score === 0) {
      const flexSlams = new Set([
        'DA_GuinsoosRageblade',
        'DA_GargoyleStoneplate',
        'DA_WarmogsArmor',
        'DA_SunfireCape',
        'DA_Morellonomicon',
        'DA_Evenshroud',
        'DA_VoidStaff',
        'DA_InfinityEdge',
        'DA_JeweledGauntlet',
        'DA_SpearOfShojin',
        'DA_HandOfJustice',
        'DA_ProtectorsVow',
      ]);
      if (flexSlams.has(craft.itemId)) {
        score = 42;
        reason = craft.roleTag === 'Tank' ? 'Flex Tank' : craft.roleTag === 'Util' ? 'Flex Util' : 'Tempo Slam';
      } else {
        score = 20;
      }
    }

    // Slight tie-breaker from live MetaTFT item avgPlace
    const avg = items[craft.itemId]?.avgPlace ?? 4.5;
    score += (4.7 - avg) * 10;

    suggestions.push({
      itemId: craft.itemId,
      components: craft.components,
      targetChampionId,
      reason,
      priority,
      score,
    });
  }

  suggestions.sort((a, b) => b.score - a.score);
  return suggestions.slice(0, 4).map(({ score: _score, ...rest }) => rest);
}

/**
 * Computes which single component to pick on Carousel / Component Anvil
 * to complete the highest number of target comp BIS items with existing components.
 */
export function computeCarouselPriority(
  components: string[],
  targetComp: MetaComp | null,
  items: Record<string, TftItem>
): { componentId: string; buildsCount: number }[] {
  const desiredItems = new Set<string>();
  if (targetComp) {
    for (const b of targetComp.builds) {
      for (const id of b.items) desiredItems.add(id);
    }
    for (const id of targetComp.topItems.slice(0, 4)) desiredItems.add(id);
  }

  const coreComponents = BASE_COMPONENTS.slice(0, 8); // 8 standard carousel components
  const scores = new Map<string, number>();

  for (const candidate of coreComponents) {
    let score = 0;
    // Direct pair with an existing component to finish a desired item
    for (const owned of components) {
      const built = combineComponents(candidate, owned);
      if (built && desiredItems.has(built)) {
        score += 3;
      }
    }
    // Recipe participation in desired items
    for (const desiredId of desiredItems) {
      const recipe = items[desiredId]?.recipe;
      if (recipe && recipe.includes(candidate)) {
        score += 1;
      }
    }
    if (score > 0) scores.set(candidate, score);
  }

  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([componentId, buildsCount]) => ({ componentId, buildsCount }));
}
