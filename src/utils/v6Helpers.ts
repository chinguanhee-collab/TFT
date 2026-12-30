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

export interface ItemCoaching {
  roleFit: string;
  whenToSlam: string;
  pairedItems: TftItem[];
}

const SPECIFIC_ITEM_SLAM: Record<string, { roleFit: string; whenToSlam: string }> = {
  DA_EdgeOfNight: {
    roleFit: 'Melee AD / Assassin Carry',
    whenToSlam: 'Slam Stage 2–3 on melee carries to drop enemy aggro at 60% HP and survive burst.',
  },
  DA_HandOfJustice: {
    roleFit: 'Flex Melee / AP / AD Carry',
    whenToSlam: 'Flexible early slam when holding Tear + Glove; fits Qiyana, Viego, Kayle, and flex carries.',
  },
  DA_GuinsoosRageblade: {
    roleFit: 'Attack Speed Ranged Carry',
    whenToSlam: 'Slam immediately on Stage 2-1 with an AS holder (Draven, Ashe, Kayle, Vayne) to streak.',
  },
  DA_NashorsTooth: {
    roleFit: 'Fast-Cast AP Carry',
    whenToSlam: 'Best on low-mana AP casters (Evelynn, Ahri, Malzahar) to cycle casts quickly.',
  },
  DA_RabadonsDeathcap: {
    roleFit: 'Burst AP Carry',
    whenToSlam: 'Slam with double Rod on AP carries once you have a mana or attack-speed item.',
  },
  DA_JeweledGauntlet: {
    roleFit: 'Spell Crit AP Carry',
    whenToSlam: 'Strong on burst AP carries (Ahri, Aurora, Evelynn); pairs best with mana generation.',
  },
  DA_SpearOfShojin: {
    roleFit: 'High-Mana Caster',
    whenToSlam: 'Slam Stage 2-1 on backline AP casters with 60+ max mana to guarantee fast first casts.',
  },
  DA_InfinityEdge: {
    roleFit: 'AD Spell / Crit Carry',
    whenToSlam: 'Core on physical casters (Draven, Graves, Vayne, Xayah); slam early to preserve HP.',
  },
  DA_LastWhisper: {
    roleFit: 'AD Carry / Sunder Utility',
    whenToSlam: 'Mandatory armor shred for AD comps unless running Evenshroud on frontline.',
  },
  DA_GiantSlayer: {
    roleFit: 'Anti-Tank Carry',
    whenToSlam: 'Slam Stage 3–4 when the lobby is heavy on 3★ reroll tanks or Juggernauts.',
  },
  DA_Bloodthirster: {
    roleFit: 'Melee Fighter / Bruiser',
    whenToSlam: 'Core sustain + shield for melee carries (Mordekaiser, Jax, Viego, Qiyana).',
  },
  DA_SteraksGage: {
    roleFit: 'Melee Bruiser / Fighter',
    whenToSlam: 'Great tempo slam on frontline AD fighters; scales strongly with high base HP.',
  },
  DA_TitansResolve: {
    roleFit: 'Melee Scaling Fighter',
    whenToSlam: 'Slam early on melee brawlers who stay in combat long enough to stack 25 resists & AD/AP.',
  },
  DA_SunfireCape: {
    roleFit: 'Main Frontline Tank',
    whenToSlam: 'Top Stage 2-1 winstreak slam — gives burn + anti-heal all game on any frontline tank.',
  },
  DA_Evenshroud: {
    roleFit: 'AD Comp Frontline Tank',
    whenToSlam: 'Slam in AD comps (Qiyana, Draven, Ashe, Vayne) so carries skip Last Whisper for more damage.',
  },
  DA_IonicSpark: {
    roleFit: 'AP Comp Frontline Tank',
    whenToSlam: 'Mandatory MR shred in AP comps (Evelynn, Ahri, Malzahar); place opposite enemy casters.',
  },
  DA_WarmogsArmor: {
    roleFit: 'Main Tank',
    whenToSlam: 'Pure early HP tempo slam; pairs strongest with resistance items (Gargoyle, Bramble, D-Claw).',
  },
  DA_GargoyleStoneplate: {
    roleFit: 'Solo Frontline Tank',
    whenToSlam: 'Best when solo-frontlining one super-tank in row 1 center to soak all enemy aggro.',
  },
  DA_BrambleVest: {
    roleFit: 'Anti-AD / Crit Tank',
    whenToSlam: 'Slam when lobby has multiple AD/Crit carries (Draven, Qiyana, Vayne, Graves).',
  },
  DA_DragonsClaw: {
    roleFit: 'Anti-AP Tank',
    whenToSlam: 'Slam when facing heavy AP lobbies (Ahri, Malzahar, Evelynn, Mordekaiser).',
  },
  DA_SteadfastHeart: {
    roleFit: 'Generalist Frontline Tank',
    whenToSlam: 'Kills an awkward Glove on your main tank with reliable flat damage reduction.',
  },
  DA_ProtectorsVow: {
    roleFit: 'CC / Utility Frontline Tank',
    whenToSlam: 'Put on frontline tanks with high-impact casts (Gragas, Braum, Thresh, Zac) to cast first.',
  },
  DA_AdaptiveHelm: {
    roleFit: 'Flex Tank or Backline Caster',
    whenToSlam: 'Ultra-flexible Stage 2 slam — grants Armor/MR in front two rows or Mana/AP in back two rows.',
  },
  DA_RedBuff: {
    roleFit: 'AoE / Fast-Attack Carry',
    whenToSlam: 'Slam with double Bow for teamwide burn + anti-heal on multi-target ranged carries.',
  },
  DA_Morellonomicon: {
    roleFit: 'AoE AP Caster',
    whenToSlam: 'Slam on wide AoE spellcasters to apply anti-heal across the entire enemy board.',
  },
  DA_Quicksilver: {
    roleFit: 'Melee / Frontline Carry',
    whenToSlam: 'Pick up Stage 4+ when enemy frontline CC (Thresh, Zac, Gragas) stops your carry from casting.',
  },
  DA_ThiefsGloves: {
    roleFit: 'Secondary Carry / Tank',
    whenToSlam: 'Slam double Glove immediately on your best un-itemized 2★ unit for instant Stage 2–3 tempo.',
  },
  DA_VoidStaff: {
    roleFit: 'AP Shred Carry',
    whenToSlam: 'Great MR shred on ranged AP units when your frontline cannot hold Ionic Spark.',
  },
  DA_StrikersFlail: {
    roleFit: 'Crit / Shield-Breaker Carry',
    whenToSlam: 'Flexible damage amp item — shines against Bodyguard/shield-heavy frontlines.',
  },
  DA_Crownguard: {
    roleFit: 'AP Bruiser / Tank',
    whenToSlam: 'Strong on AP frontline (Mordekaiser, Gragas, Swain, Zac) for opening shield + scaling AP.',
  },
  DA_ArchangelsStaff: {
    roleFit: 'Stall / Scaling AP Carry',
    whenToSlam: 'Best behind a beefy frontline so fights last 15+ seconds and AP ramps out of control.',
  },
  DA_HextechGunblade: {
    roleFit: 'Backline Caster + Frontline Heal',
    whenToSlam: 'Slam when you have a solo mega-tank — heals your tank while your carry deals damage.',
  },
};

export function getItemCoaching(item: TftItem, snapshot: SetSnapshot): ItemCoaching {
  const baseId = item.category === 'radiant' ? (getBaseIdForRadiant(item, snapshot.items) ?? item.id) : item.id;
  const known = SPECIFIC_ITEM_SLAM[baseId];

  // Collect most frequently paired items from Set 19 carry builds
  const pairCounts = new Map<string, number>();
  for (const comp of snapshot.comps) {
    for (const b of comp.builds) {
      if (b.items.includes(baseId) || b.items.includes(item.id)) {
        for (const otherId of b.items) {
          if (otherId === baseId || otherId === item.id) continue;
          if (!snapshot.items[otherId]) continue;
          pairCounts.set(otherId, (pairCounts.get(otherId) ?? 0) + 1);
        }
      }
    }
  }
  const pairedItems = Array.from(pairCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => snapshot.items[id])
    .filter(Boolean);

  if (known) {
    return {
      roleFit: item.category === 'radiant' ? `Radiant · ${known.roleFit}` : known.roleFit,
      whenToSlam:
        item.category === 'radiant'
          ? `Upgraded Radiant power spike — put on your primary carry/tank. ${known.whenToSlam}`
          : known.whenToSlam,
      pairedItems,
    };
  }

  if (item.category === 'emblem') {
    const trait = item.name.replace(/\s*Emblem$/i, '').trim();
    return {
      roleFit: `${trait} Vertical / Flex`,
      whenToSlam: `Put on a strong secondary unit to unlock ${trait} breakpoint a full level early or drop a weak trait-bot.`,
      pairedItems,
    };
  }

  if (item.category === 'artifact') {
    const stat = getEnrichedItemStat(item, snapshot.items).toLowerCase();
    const isTank = /armor|mr|tank|shield|hp|chill|taunt/.test(stat);
    const isAp = /ap|mana|magic|cast|stasis/.test(stat);
    return {
      roleFit: isTank ? 'Artifact Frontline Tank' : isAp ? 'Artifact AP Carry' : 'Artifact AD / AS Carry',
      whenToSlam: isTank
        ? 'Equip on your highest-HP main tank to multiply frontline stall time.'
        : isAp
          ? 'Equip on your main AP caster; build mana or crit items alongside it.'
          : 'Equip on your primary AD/attack-speed carry as a centerpiece item.',
      pairedItems,
    };
  }

  if (item.category === 'tactician') {
    return {
      roleFit: 'Team Size Cap (+1 Unit)',
      whenToSlam: 'Keep on bench or any unit — instantly adds +1 board slot to splash a 5-cost or unlock a vertical trait.',
      pairedItems,
    };
  }

  return {
    roleFit: item.roleTag ? `${item.roleTag} Utility` : 'Support / Aura Unit',
    whenToSlam: 'Place on a secondary utility unit positioned next to your primary carries or frontline tanks.',
    pairedItems,
  };
}

export interface AugmentCoaching {
  bestStages: ('2-1' | '3-2' | '4-2')[];
  pickWhen: string[];
  skipIf: string;
}

export function getAugmentCoaching(aug: Augment, snapshot: SetSnapshot): AugmentCoaching {
  const n = aug.name.toLowerCase();
  const id = aug.id.toLowerCase();
  const hay = `${n} ${id}`;
  const rarity = inferAugmentRarity(aug);

  // Specific iconic high-tier Set 19 augments
  if (hay.includes('allthatshimmers') || n.includes('all that shimmers')) {
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        'You have a strong early carry/tank to print gold every fight with Shimmerscale items.',
        'You want to tempo Fast 8/9 while keeping combat strength on board.',
      ],
      skipIf: 'You are on Stage 4-2 at low HP and need instant endgame combat power.',
    };
  }
  if (n.includes('calculated loss')) {
    return {
      bestStages: ['2-1'],
      pickWhen: [
        'Your Stage 2 opener is weak with zero 2★ upgrades — turns a 5-loss streak into 50g + free shops.',
        'Planning a Level 6/7 reroll line or Fast 8 rolldown at 4-1.',
      ],
      skipIf: 'You already hit upgraded 2★ units and can winstreak Stage 2.',
    };
  }
  if (n.includes('prismatic ticket')) {
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        'Playing any 1/2/3-cost reroll line (Renegade Qiyana, Trickshot Draven, Juggernaut Ashe, Bodyguard Jax).',
        'Uncontested on your carry so extra free refreshes rapidly lock 3★.',
      ],
      skipIf: 'Committed to a Fast 9 legendary soup board that rarely rolls before Level 9.',
    };
  }
  if (n.includes('epic rolldown') || n.includes('high rolling') || n.includes('trade sector')) {
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        'Holding multiple core pairs on bench and aiming to hit 2★/3★ upgrades ahead of the lobby.',
        'Playing Level 6 or Level 7 slow-roll comps.',
      ],
      skipIf: 'Your board is already upgraded and you need pure combat stats for late-game fights.',
    };
  }
  if (n.includes('hold the line') || n.includes('twin guardians') || n.includes('promised protection')) {
    return {
      bestStages: ['3-2', '4-2'],
      pickWhen: [
        'Running a sturdy frontline (Juggernaut, Bodyguard, or 4+ front-row units) that protects backline carries.',
        'You already have econ/items covered and need raw fight-winning combat stats.',
      ],
      skipIf: 'Your frontline is thin (1–2 tanks) and melts before the buff triggers.',
    };
  }
  if (n.includes('patience is a virtue')) {
    return {
      bestStages: ['2-1'],
      pickWhen: [
        'You plan to hold gold without pressing D through Stage 2–3 to snowball free rerolls every round.',
        'Playing disciplined Fast 8 or slow-roll boards.',
      ],
      skipIf: 'You are bleeding HP and must roll immediately to stabilize.',
    };
  }
  if (n.includes('trait tree')) {
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        'Open to flexing your board around the random emblems you hit for an early prismatic/vertical trait.',
        'You know multiple Set 19 lines and can pivot cleanly at 3-2.',
      ],
      skipIf: 'Already hard-locked into a rigid reroll comp that cannot use extra emblems.',
    };
  }
  if (n.includes('blind box') || n.includes('big grab bag') || n.includes('buried treasures')) {
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        'You have a low-item opener or a multi-carry comp that wants 6+ completed items.',
        'Comfortable slamming flexible tempo items to protect HP early.',
      ],
      skipIf: 'Already holding 8+ components with zero combat augments yet.',
    };
  }

  // Direct trait-linked augments (Circlet / Crown / Crest / Set 19 Trait Augments)
  const matchedTrait = Object.values(snapshot.traits).find(
    (tr) => tr.name.length >= 4 && hay.includes(tr.name.toLowerCase())
  );
  if (matchedTrait || aug.styleTag === 'Trait') {
    const tName = matchedTrait?.name ?? 'this trait';
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        `You already hold 2+ ${tName} units or matching carry items to hit the next vertical breakpoint early.`,
        `Uncontested in the lobby so you can cap around ${tName} cleanly.`,
      ],
      skipIf: `Two or more players are already contesting ${tName} or you have zero matching units.`,
    };
  }

  if (aug.styleTag === 'Econ') {
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        'Picked early (2-1) to hit 50g interest fast and push Level 8/9 ahead of the lobby.',
        'Your comp relies on 4-cost / 5-cost carries (Fast 8 / Fast 9 lines).',
      ],
      skipIf: 'You already took an Econ augment — double Econ leaves your board too weak in Stage 4+ fights.',
    };
  }

  if (aug.styleTag === 'Item') {
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        'Your opener is short on components or your comp scales with 2+ fully itemized carries and a main tank.',
        'Need specific BiS components to unlock your carry power spike.',
      ],
      skipIf: 'It is Stage 4-2 and you already have full items on carry + tank — take Combat instead.',
    };
  }

  if (aug.styleTag === 'Hero') {
    return {
      bestStages: ['2-1', '3-2'],
      pickWhen: [
        'You already hold 2+ copies of the featured champion with matching carry items on bench.',
        'Ready to slow-roll at Level 5/6 for a guaranteed 3★ carry spike.',
      ],
      skipIf: 'Zero copies in shop/bench or another player already took a contesting reroll opener.',
    };
  }

  // Combat default (tailored by rarity)
  return {
    bestStages: rarity === 'Prismatic' ? ['3-2', '4-2'] : ['3-2', '4-2'],
    pickWhen: [
      'Always reliable on 3-2 or 4-2 once your Econ/Items are set — directly wins close late-game fights.',
      rarity === 'Prismatic'
        ? 'High-cap Prismatic combat spike that scales your whole board into Top 2.'
        : 'Flexible teamwide combat value that keeps your winstreak alive without locking you into one comp.',
    ],
    skipIf: 'You are broke at Stage 2-1 with an unplayable opener and desperately need Econ or Items first.',
  };
}

