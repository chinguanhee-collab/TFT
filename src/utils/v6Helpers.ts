import type { Augment, Champion, MetaComp, SetSnapshot, TftItem, TierRank } from '../types/tft';

export type ItemTierCategory = 'all' | 'craftable' | 'radiant' | 'artifact' | 'emblem' | 'support';
export type AugmentRarity = 'Silver' | 'Gold' | 'Prismatic';

const SPLASH_SLUGS: Record<string, string> = {
  "k'sante": 'KSante',
  "kai'sa": 'Kaisa',
  "cho'gath": 'Chogath',
  "kha'zix": 'Khazix',
  "kog'maw": 'KogMaw',
  "rek'sai": 'RekSai',
  "vel'koz": 'Velkoz',
  "bel'veth": 'Belveth',
  'lee sin': 'LeeSin',
  'miss fortune': 'MissFortune',
  'twisted fate': 'TwistedFate',
  'dr. mundo': 'DrMundo',
  'jarvan iv': 'JarvanIV',
  'master yi': 'MasterYi',
  'tahm kench': 'TahmKench',
  'xin zhao': 'XinZhao',
  'aurelion sol': 'AurelionSol',
  'renata glasc': 'Renata',
  'nunu & willump': 'Nunu',
  wukong: 'MonkeyKing',
  'akali (k/da)': 'Akali',
  'akali (td)': 'Akali',
};

const TFT_EXCLUSIVE_CHAMPS = new Set(['kobuko', 'smeech', 'locke', 'mel', 'sevika', 'loris', 'maddie', 'steb', 'powder', 'violet', 'vander', 'silco', 'nomzy']);

export function getChampionSplashUrl(champion?: Champion | null): string {
  if (!champion) return '';
  const lower = champion.name.trim().toLowerCase();
  if (TFT_EXCLUSIVE_CHAMPS.has(lower)) return champion.icon;
  const mapped = SPLASH_SLUGS[lower];
  if (mapped) {
    return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${mapped}_0.jpg`;
  }
  const cleaned = champion.name.replace(/[^a-zA-Z]/g, '');
  if (!cleaned) return champion.icon;
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${cleaned}_0.jpg`;
}

export function getCompStarChampion(comp: MetaComp, champions: Record<string, Champion>): Champion | null {
  const lowerComp = comp.name.toLowerCase();
  // Prefer champion explicitly named in the comp title (e.g. "Trickshot Vayne" -> Vayne)
  for (const unitId of comp.units) {
    const ch = champions[unitId];
    if (ch && lowerComp.includes(ch.name.toLowerCase().split(' ')[0])) {
      return ch;
    }
  }
  // Next prefer primary carry from builds
  for (const build of comp.builds) {
    const ch = champions[build.championId];
    if (ch) return ch;
  }
  return champions[comp.units[0]] ?? null;
}

export function getCompSplashUrl(comp: MetaComp, champions: Record<string, Champion>): string {
  const star = getCompStarChampion(comp, champions);
  return getChampionSplashUrl(star);
}

const ARTIFACT_SUPPORT_STATS: Record<string, string> = {
  DA_Artifact_AegisOfDawn: '+Armor · Heal on Hit',
  DA_Artifact_AegisOfDusk: '+MR · Shield Aura',
  DA_Artifact_BlightingJewel: '+AP · Shred MR on Hit',
  DA_Artifact_DeathsDefiance: 'AD · Bleed Delay',
  DA_Artifact_EternalWinter: 'Tank · Chill & Freeze',
  DA_Artifact_Fishbones: '+AS · Double Range',
  DA_Artifact_ForbiddenIdol: 'Shields Convert to HP',
  DA_Artifact_GamblersBlade: '+AS · Gold on Hit',
  DA_Artifact_GoldCollector: '+AD · Execute & Gold',
  DA_Artifact_HorizonFocus: 'Stun -> +30% Max HP Dmg',
  DA_Artifact_Hullcrusher: 'Isolated +HP/AR/MR',
  DA_Artifact_InfinityForce: '+All Stats Bundle',
  DA_Artifact_InnervatingLocket: 'Mana + Heal When Hit',
  DA_Artifact_LichBane: 'Bonus Magic Dmg on Cast',
  DA_Artifact_LightshieldCrest: 'Share Resist Shield',
  DA_Artifact_LudensTempest: 'Overkill Magic Splash',
  DA_Artifact_Manazane: '+120 Mana After Cast',
  DA_Artifact_Mittens: 'Shrink +AS · Move Speed',
  DA_Artifact_MogulsMail: 'Stacking HP & Gold',
  DA_Artifact_ProwlersClaw: '+AD · Dash on Takedown',
  DA_Artifact_RapidFirecannon: '+AS · +Range on Kill',
  DA_Artifact_SeekersArmguard: 'AP/AR/MR on Takedown',
  DA_Artifact_SilvermereDawn: '+AD · Stun & CC Immune',
  DA_Artifact_SnipersFocus: '+Range · Distance Amp',
  DA_Artifact_SpectralCutlass: 'Blink Backline & Return',
  DA_Artifact_SuspiciousTrenchCoat: 'Split Into 3 Copies',
  DA_Artifact_TalismanOfAscension: 'Ascend @ 22s (+HP/Dmg)',
  DA_Artifact_TrickstersGlass: 'Summon Clone Unit',
  DA_Artifact_UnendingDespair: 'Shield Break Magic Nova',
  DA_Artifact_WitsEnd: '+AS · Magic On-Hit Heal',
  DA_Artifact_ZhonyasParadox: '+AP · Invulnerable @ 40%',
  DA_ChaliceOfPower: 'Row Aura · +AP Allies',
  DA_ZekesHerald: 'Row Aura · +AS Allies',
  DA_RanduinsOmen: 'Adjacent +Armor & MR',
  DA_ZzRotPortal: 'Taunt · Summon Voidspawn',
  DA_TacticiansCrown: '+1 Max Team Size',
  DA_TacticiansCape: '+1 Team Size · Gold',
  DA_TacticiansShield: '+1 Team Size · Shield',
  DA_ScrollOfTheBeast: 'Bonus Combat Scroll',
  DA_ScrollOfHeavenlyPrayer: 'Team Heal & Blessing',
};

export function isRankedEquipItem(item: TftItem): boolean {
  if (item.category === 'component') return false;
  if (item.category === 'craftable' || item.category === 'radiant' || item.category === 'artifact' || item.category === 'emblem' || item.category === 'tactician') {
    return true;
  }
  return item.category === 'other' && typeof item.avgPlace === 'number';
}

export function getNormalizedItemCategory(item: TftItem): Exclude<ItemTierCategory, 'all'> {
  if (item.category === 'craftable') return 'craftable';
  if (item.category === 'radiant') return 'radiant';
  if (item.category === 'artifact') return 'artifact';
  if (item.category === 'emblem') return 'emblem';
  return 'support';
}

export function getBaseIdForRadiant(item: TftItem, allItems: Record<string, TftItem>): string | null {
  if (item.category !== 'radiant') return null;
  const candidate1 = item.id.replace(/_?Radiant$/i, '');
  if (allItems[candidate1]) return candidate1;
  const cleanName = item.name.replace(/^Radiant\s+/i, '').trim().toLowerCase();
  const found = Object.values(allItems).find(
    (it) => it.category === 'craftable' && it.name.toLowerCase() === cleanName
  );
  return found?.id ?? null;
}

export function getEnrichedItemStat(item: TftItem, allItems: Record<string, TftItem>): string {
  if (item.shortStat && item.shortStat.toLowerCase() !== item.name.toLowerCase()) {
    return item.shortStat;
  }
  if (ARTIFACT_SUPPORT_STATS[item.id]) return ARTIFACT_SUPPORT_STATS[item.id];
  if (item.category === 'radiant') {
    const baseId = getBaseIdForRadiant(item, allItems);
    if (baseId && allItems[baseId]?.shortStat) {
      return `Radiant · ${allItems[baseId].shortStat}`;
    }
    return 'Upgraded Radiant Item';
  }
  if (item.category === 'artifact') return 'Ornn Artifact · Unique Effect';
  if (item.category === 'emblem') return `+${item.name.replace(/\s*Emblem$/i, '')} Trait`;
  return item.roleTag ? `${item.roleTag} Item` : 'Special Support Item';
}

export function computeItemTierMap(allItems: Record<string, TftItem>): Record<string, TierRank> {
  const tiers: Record<string, TierRank> = {};
  const ranked = Object.values(allItems).filter(isRankedEquipItem);

  const byCat: Record<string, TftItem[]> = {
    craftable: [],
    radiant: [],
    artifact: [],
    emblem: [],
    support: [],
  };
  for (const it of ranked) {
    byCat[getNormalizedItemCategory(it)].push(it);
  }

  for (const [cat, list] of Object.entries(byCat)) {
    const sorted = [...list].sort((a, b) => (a.avgPlace ?? 4.65) - (b.avgPlace ?? 4.65));
    const n = sorted.length;
    sorted.forEach((it, idx) => {
      if (cat === 'craftable' && typeof it.avgPlace === 'number') {
        if (it.avgPlace <= 3.92) tiers[it.id] = 'S';
        else if (it.avgPlace <= 4.03) tiers[it.id] = 'A';
        else if (it.avgPlace <= 4.16) tiers[it.id] = 'B';
        else if (it.avgPlace <= 4.3) tiers[it.id] = 'C';
        else tiers[it.id] = 'D';
        return;
      }
      const pct = n > 1 ? idx / (n - 1) : 0;
      if (pct <= 0.19) tiers[it.id] = 'S';
      else if (pct <= 0.46) tiers[it.id] = 'A';
      else if (pct <= 0.74) tiers[it.id] = 'B';
      else if (pct <= 0.91) tiers[it.id] = 'C';
      else tiers[it.id] = 'D';
    });
  }
  return tiers;
}

export function findHoldersAndCompsForItem(
  item: TftItem,
  snapshot: SetSnapshot
): { holders: { champion: Champion; comp: MetaComp }[]; comps: MetaComp[] } {
  const lookupId = item.category === 'radiant' ? (getBaseIdForRadiant(item, snapshot.items) ?? item.id) : item.id;
  const holders: { champion: Champion; comp: MetaComp }[] = [];
  const seenChamp = new Set<string>();
  const compSet = new Map<string, MetaComp>();

  for (const comp of snapshot.comps) {
    for (const b of comp.builds) {
      if (b.items.includes(lookupId) || b.items.includes(item.id)) {
        compSet.set(comp.id, comp);
        const ch = snapshot.champions[b.championId];
        if (ch && !seenChamp.has(ch.id)) {
          seenChamp.add(ch.id);
          holders.push({ champion: ch, comp });
        }
      }
    }
  }

  // Emblem fallback: match trait name in comps
  if (holders.length === 0 && item.category === 'emblem') {
    const traitWord = item.name.replace(/\s*Emblem$/i, '').trim().toLowerCase();
    for (const comp of snapshot.comps) {
      const hasTrait =
        comp.name.toLowerCase().includes(traitWord) ||
        comp.coreTraits.some((t) => snapshot.traits[t.traitId]?.name.toLowerCase() === traitWord);
      if (hasTrait) {
        compSet.set(comp.id, comp);
        const star = getCompStarChampion(comp, snapshot.champions);
        if (star && !seenChamp.has(star.id)) {
          seenChamp.add(star.id);
          holders.push({ champion: star, comp });
        }
      }
    }
  }

  // Artifact / Support flex fallback: pair with top S/A role-matched carries
  if (holders.length === 0) {
    const statText = getEnrichedItemStat(item, snapshot.items).toLowerCase();
    const wantTank = /armor|mr|tank|shield|taunt|hp|chill/.test(statText);
    const wantAp = /\bap\b|mana|magic|cast/.test(statText);
    for (const comp of snapshot.comps.slice(0, 8)) {
      for (const b of comp.builds) {
        const ch = snapshot.champions[b.championId];
        if (!ch || seenChamp.has(ch.id)) continue;
        const match = wantTank
          ? ch.role === 'tank'
          : wantAp
            ? ch.role === 'ranged_ap' || ch.role === 'melee_ap'
            : ch.role === 'ranged_ad' || ch.role === 'melee_ad';
        if (match) {
          seenChamp.add(ch.id);
          holders.push({ champion: ch, comp });
          compSet.set(comp.id, comp);
          if (holders.length >= 4) break;
        }
      }
      if (holders.length >= 4) break;
    }
  }

  return {
    holders: holders.slice(0, 4),
    comps: Array.from(compSet.values()).slice(0, 3),
  };
}

export function inferAugmentRarity(aug: Augment): AugmentRarity {
  const name = aug.name;
  const id = aug.id;
  if (
    /\bIII\b/.test(name) ||
    /III$|Prismatic|Crown$|Radiant|Masterwork|LivingForge|GoldenEgg|BirthdayPresent|LevelUp|MarchOfProgress|CursedCrown|FinalAscension|TacticiansKitchen|NewRecruit|ImmovableObject/i.test(id) ||
    /Prismatic|Crown\b|Radiant|Masterwork|Golden Egg|Living Forge|Level Up|Birthday Present/i.test(name)
  ) {
    return 'Prismatic';
  }
  if (
    /\bI\b/.test(name) && !/\bII\b|\bIII\b/.test(name) ||
    /1$|Tier1|Silver|Lesser|IronAssets|BranchingOut|TinyTitans|SpoilsOfWar1|PandorasBench/i.test(id) ||
    /\bSilver\b|Branching Out|Iron Assets|Tiny Titans|Component Buffet/i.test(name)
  ) {
    return 'Silver';
  }
  return 'Gold';
}

export function findCompsForAugment(aug: Augment, snapshot: SetSnapshot): MetaComp[] {
  const hay = `${aug.name} ${aug.id}`.toLowerCase();
  const matched: MetaComp[] = [];
  const seen = new Set<string>();

  // 1. Direct trait match against Set 19 traits & comp names
  for (const comp of snapshot.comps) {
    const directTrait = comp.coreTraits.some((t) => {
      const tr = snapshot.traits[t.traitId];
      if (!tr || tr.name.length < 4) return false;
      return hay.includes(tr.name.toLowerCase());
    });
    if (directTrait && !seen.has(comp.id)) {
      seen.add(comp.id);
      matched.push(comp);
      if (matched.length >= 3) return matched;
    }
  }

  // 2. Style-based recommendation
  for (const comp of snapshot.comps) {
    if (seen.has(comp.id)) continue;
    const fits =
      aug.styleTag === 'Econ'
        ? comp.style === 'Fast 8' || comp.style === 'Fast 9'
        : aug.styleTag === 'Item'
          ? comp.builds.length >= 3
          : aug.styleTag === 'Hero'
            ? comp.style === 'Lvl 5' || comp.style === 'Lvl 6'
            : comp.tier === 'S' || comp.tier === 'A';
    if (fits) {
      seen.add(comp.id);
      matched.push(comp);
      if (matched.length >= 3) break;
    }
  }
  return matched.slice(0, 3);
}
