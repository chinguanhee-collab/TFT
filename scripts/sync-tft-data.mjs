#!/usr/bin/env node
/**
 * HEXVEIL Live Data Sync Script
 * Pulls LIVE TFT Set 19 (Prismatic Tour) game data from:
 *  1. Riot Games Official Data Dragon (champions, items, traits, augments, HD icons)
 *  2. MetaTFT Public Stats & Comps API (ranked meta comps, BIS carry builds, item stats, Riot-compliant augment tiers)
 *
 * Output: src/data/set19-snapshot.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'src/data/set19-snapshot.json');

// Import static Set 19 enrichment tables via tsx or direct inline mirror
// We load the rules using dynamic import (run with `npx tsx scripts/sync-tft-data.mjs`)
import {
  SET_19_META,
  ITEM_RECIPES,
  TRAIT_META,
  SET_19_UNLOCKS,
  CHAMPION_META,
} from '../src/data/set19-rules.ts';
import { generateHexLayout } from '../src/engine/hexLayout.ts';

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'HEXVEIL-Sync/1.0' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

function normalizeStyle(levelling = '') {
  const s = String(levelling).toLowerCase();
  if (s.includes('fast 9') || s.includes('lvl 9')) return 'Fast 9';
  if (s.includes('fast 8') || s.includes('lvl 8')) return 'Fast 8';
  if (s.includes('7')) return 'Lvl 7';
  if (s.includes('6')) return 'Lvl 6';
  if (s.includes('5') || s.includes('4')) return 'Lvl 5';
  return 'Fast 8';
}

function assignCompTier(avgPlace, games) {
  if (avgPlace <= 4.31 && games >= 40000) return 'S';
  if (avgPlace <= 4.49 && games >= 15000) return 'A';
  if (avgPlace <= 4.72) return 'B';
  return 'C';
}

function estimateTop4(avgPlace) {
  // Empirically calibrated mapping from TFT ranked avg placement to Top 4 %
  const raw = 50 + (4.5 - avgPlace) * 24.5;
  return Number(Math.max(25, Math.min(72, raw)).toFixed(1));
}

function estimateWinRate(avgPlace) {
  const raw = 12.5 + (4.5 - avgPlace) * 16.5;
  return Number(Math.max(4, Math.min(32, raw)).toFixed(1));
}

function inferAugmentStyle(name = '', id = '') {
  const s = `${name} ${id}`.toLowerCase();
  if (s.includes('hero') || s.includes('carry')) return 'Hero';
  if (s.includes('crown') || s.includes('circlet') || s.includes('crest') || s.includes('emblem') || s.includes('trait') || s.includes('heart')) return 'Trait';
  if (s.includes('gold') || s.includes('econ') || s.includes('roll') || s.includes('loss') || s.includes('level') || s.includes('invest') || s.includes('rich') || s.includes('drop') || s.includes('interest')) return 'Econ';
  if (s.includes('forge') || s.includes('item') || s.includes('anvil') || s.includes('bag') || s.includes('component') || s.includes('shimmer') || s.includes('pandora') || s.includes('sword') || s.includes('belt')) return 'Item';
  return 'Combat';
}

async function main() {
  console.log('⚡ Syncing live TFT Set 19 data from Riot Data Dragon + MetaTFT...');

  const versions = await fetchJson('https://ddragon.leagueoflegends.com/api/versions.json');
  const ddragonVersion = versions[0];
  console.log(`  ✓ Data Dragon version: ${ddragonVersion}`);

  const ddBase = `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}`;

  const [ddChampsRaw, ddItemsRaw, ddTraitsRaw, ddAugsRaw, metaCompsRaw, metaItemsRaw, metaAugsRaw] =
    await Promise.all([
      fetchJson(`${ddBase}/data/en_US/tft-champion.json`),
      fetchJson(`${ddBase}/data/en_US/tft-item.json`),
      fetchJson(`${ddBase}/data/en_US/tft-trait.json`),
      fetchJson(`${ddBase}/data/en_US/tft-augments.json`),
      fetchJson('https://api-hc.metatft.com/tft-comps-api/comps_data?queue=1100'),
      fetchJson('https://api-hc.metatft.com/tft-stat-api/items?queue=1100'),
      fetchJson('https://api-hc.metatft.com/tft-stat-api/augments_tiers'),
    ]);

  // 1. Champions
  const champions = {};
  for (const [id, raw] of Object.entries(ddChampsRaw.data)) {
    const meta = CHAMPION_META[id] ?? { traits: [], role: 'ranged_ap', zone: 'back' };
    const iconFile = raw.image?.icon || raw.image?.full;
    champions[id] = {
      id,
      name: id === 'DA_AkaliKDA19' ? 'Akali (K/DA)' : id === 'DA_Akali_TrueDamage19' ? 'Akali (TD)' : raw.name,
      cost: raw.cost ?? raw.tier ?? 1,
      icon: `${ddBase}/img/tft-champion/${encodeURIComponent(iconFile)}`,
      traits: meta.traits,
      role: meta.role,
      zone: meta.zone,
      ...(SET_19_UNLOCKS[id] ? { unlock: SET_19_UNLOCKS[id] } : {}),
    };
  }
  console.log(`  ✓ Champions: ${Object.keys(champions).length}`);

  // 2. Traits
  const traits = {};
  for (const [id, raw] of Object.entries(ddTraitsRaw.data)) {
    const isUnique = id.includes('UniqueTrait') || id.includes('IndieTrait') || id.includes('RisingStar') || id.includes('Superstar');
    const meta = TRAIT_META[id];
    traits[id] = {
      id,
      name: raw.name,
      icon: `${ddBase}/img/tft-trait/${encodeURIComponent(raw.image.full)}`,
      isUnique,
      breakpoints: meta?.breakpoints ?? [1],
      shortEffect: meta?.shortEffect ?? `${raw.name} unique passive`,
    };
  }
  console.log(`  ✓ Traits: ${Object.keys(traits).length}`);

  // 3. Items (merge Data Dragon + Set 19 recipes + MetaTFT placement stats)
  const itemStatsMap = new Map();
  for (const entry of metaItemsRaw.results ?? []) {
    const places = entry.places ?? [];
    const total = places.reduce((a, b) => a + b, 0);
    if (total > 0) {
      const weighted = places.reduce((acc, cnt, idx) => acc + cnt * (idx + 1), 0);
      itemStatsMap.set(entry.itemName, {
        avgPlace: Number((weighted / total).toFixed(2)),
        playCount: total,
      });
    }
  }

  const recipeById = new Map(ITEM_RECIPES.map((r) => [r.id, r]));
  const items = {};
  for (const [id, raw] of Object.entries(ddItemsRaw.data)) {
    const rec = recipeById.get(id);
    const stat = itemStatsMap.get(id);
    let category = 'other';
    if (id.startsWith('DA_Component_')) category = 'component';
    else if (id.includes('Tacticians')) category = 'tactician';
    else if (rec?.isEmblem || id.includes('Emblem')) category = 'emblem';
    else if (id.includes('Radiant')) category = 'radiant';
    else if (id.includes('Artifact')) category = 'artifact';
    else if (rec) category = 'craftable';

    items[id] = {
      id,
      name: raw.name,
      icon: `${ddBase}/img/tft-item/${encodeURIComponent(raw.image.full)}`,
      category,
      ...(rec ? { recipe: rec.components, shortStat: rec.shortStat, roleTag: rec.roleTag } : { shortStat: raw.name }),
      ...(stat ? { avgPlace: stat.avgPlace, playCount: stat.playCount } : {}),
    };
  }
  console.log(`  ✓ Items: ${Object.keys(items).length}`);

  // 4. Augments (Riot-compliant qualitative S/A/B/C/D tiers only — NO avg placement!)
  const augmentTierMap = new Map();
  const tierLabels = ['S', 'A', 'B', 'C', 'D'];
  const tierLists = metaAugsRaw?.content?.content?.tierList ?? [];
  tierLists.forEach((tierObj, idx) => {
    const tierRank = tierLabels[idx] ?? 'C';
    for (const item of tierObj.content ?? []) {
      if (item?.id) augmentTierMap.set(item.id, tierRank);
    }
  });

  const augments = [];
  const seenAugKeys = new Set();
  for (const [id, raw] of Object.entries(ddAugsRaw.data)) {
    const tier = augmentTierMap.get(id);
    if (!tier) continue;
    const dedupeKey = `${tier}:${raw.name}`;
    if (seenAugKeys.has(dedupeKey)) continue;
    seenAugKeys.add(dedupeKey);
    augments.push({
      id,
      name: raw.name,
      icon: `${ddBase}/img/tft-augment/${encodeURIComponent(raw.image.full)}`,
      tier,
      styleTag: inferAugmentStyle(raw.name, id),
    });
  }
  const tierOrder = { S: 0, A: 1, B: 2, C: 3, D: 4 };
  augments.sort((a, b) => tierOrder[a.tier] - tierOrder[b.tier] || a.name.localeCompare(b.name));
  console.log(`  ✓ Ranked Augments (qualitative tiers): ${augments.length}`);

  // 5. Meta Comps (MetaTFT ranked clusters)
  const clusterDetails = metaCompsRaw?.results?.data?.cluster_details ?? {};
  const totalGamesAnalyzed = metaCompsRaw?.results?.games?.Overall?.[0]?.count ?? 3000000;

  const rawComps = [];
  const usedNames = new Map();

  const sortedClusters = Object.entries(clusterDetails)
    .filter(([, c]) => (c.overall?.count ?? 0) >= 12000 && Number((c.overall?.avg ?? 5.0).toFixed(2)) <= 4.92)
    .sort((a, b) => (a[1].overall?.avg ?? 9) - (b[1].overall?.avg ?? 9));

  for (const [clusterId, c] of sortedClusters) {
    const games = c.overall?.count ?? 0;
    const avgPlace = Number((c.overall?.avg ?? 4.8).toFixed(2));

    const units = String(c.units_string || '')
      .split(',')
      .map((s) => s.trim())
      .filter((id) => Boolean(champions[id]));
    if (units.length < 6) continue;

    // Build crisp 2-word comp name (Trait + Carry)
    const nameParts = [];
    for (const part of c.name ?? []) {
      if (part.type === 'trait' && traits[part.name]) nameParts.push(traits[part.name].name);
      else if (part.type === 'unit' && champions[part.name]) nameParts.push(champions[part.name].name);
      if (nameParts.length >= 2) break;
    }
    let compName = nameParts.join(' ') || `Comp ${clusterId}`;
    const style = normalizeStyle(c.levelling);
    if (usedNames.has(compName)) {
      const n = usedNames.get(compName) + 1;
      usedNames.set(compName, n);
      compName = `${compName} (${style})`;
    } else {
      usedNames.set(compName, 1);
    }

    // Core active traits counted from units
    const traitCounts = new Map();
    for (const uId of units) {
      for (const tId of champions[uId]?.traits ?? []) {
        if (traits[tId] && !traits[tId].isUnique) {
          traitCounts.set(tId, (traitCounts.get(tId) ?? 0) + 1);
        }
      }
    }
    const coreTraits = [...traitCounts.entries()]
      .filter(([tId, cnt]) => cnt >= (traits[tId]?.breakpoints?.[0] ?? 2))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([traitId, count]) => ({ traitId, count }));

    // Top carry & tank BIS builds
    const buildsByUnit = new Map();
    for (const b of c.builds ?? []) {
      if (!champions[b.unit] || !Array.isArray(b.buildName)) continue;
      const validItems = b.buildName.filter((itemId) => Boolean(items[itemId]));
      if (validItems.length < 2) continue;
      const prev = buildsByUnit.get(b.unit);
      if (!prev || b.count > prev.count) {
        buildsByUnit.set(b.unit, {
          championId: b.unit,
          items: validItems.slice(0, 3),
          avgPlace: Number((b.avg ?? avgPlace).toFixed(2)),
          count: b.count ?? 0,
        });
      }
    }
    const builds = [...buildsByUnit.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const topItems = (c.top_itemNames ?? [])
      .map((x) => x.itemNames)
      .filter((id) => Boolean(items[id]) && items[id].category === 'craftable')
      .slice(0, 6);

    const threeStarTargets = (c.stars ?? [])
      .filter((id) => units.includes(id))
      .slice(0, 3);

    const trendDelta = Number(c.diff_place ?? 0);
    const trend = trendDelta <= -0.04 ? 'up' : trendDelta >= 0.05 ? 'down' : 'steady';

    const hexBoard = generateHexLayout(units, champions, builds, threeStarTargets);
    const unlocks = units.filter((uId) => Boolean(SET_19_UNLOCKS[uId]));

    rawComps.push({
      id: `comp-${clusterId}`,
      name: compName,
      tier: assignCompTier(avgPlace, games),
      style,
      avgPlace,
      top4Rate: estimateTop4(avgPlace),
      winRate: estimateWinRate(avgPlace),
      playRate: Number(((games / totalGamesAnalyzed) * 100 * 8).toFixed(2)),
      games,
      trend,
      units,
      threeStarTargets,
      coreTraits,
      builds,
      topItems,
      hexBoard,
      unlocks,
    });
  }

  rawComps.sort((a, b) => a.avgPlace - b.avgPlace);
  const comps = rawComps.slice(0, 28);
  console.log(`  ✓ Ranked Meta Comps: ${comps.length} (from ${totalGamesAnalyzed.toLocaleString()} games)`);

  const snapshot = {
    setNumber: SET_19_META.setNumber,
    setName: SET_19_META.setName,
    patch: SET_19_META.patch,
    ddragonVersion,
    updatedAt: new Date().toISOString(),
    source: 'live-metatft+ddragon',
    totalGamesAnalyzed,
    champions,
    traits,
    items,
    augments,
    comps,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(snapshot, null, 2));
  console.log(`✅ Saved live snapshot to ${path.relative(ROOT, OUT_FILE)} (${(fs.statSync(OUT_FILE).size / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error('❌ Sync failed:', err);
  process.exit(1);
});
