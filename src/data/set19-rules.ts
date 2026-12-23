import type { ChampRole, BoardRowZone, UnlockCondition, LiveGameState } from '../types/tft';

/**
 * TFT Set 19: Prismatic Tour (Patch 19.2b — December 2026)
 * Verified game constants: shop odds, pool sizes, XP curve, traits, 32 unlocks,
 * all 94 champion trait/role mappings, and all 55 item/emblem recipes.
 */

export const SET_19_META = {
  setNumber: 19,
  setName: 'Prismatic Tour',
  patch: '19.2b',
} as const;

// Official Patch 19.2b Shop Odds per Player Level [1g, 2g, 3g, 4g, 5g] %
export const SHOP_ODDS_BY_LEVEL: Record<number, [number, number, number, number, number]> = {
  2: [100, 0, 0, 0, 0],
  3: [75, 25, 0, 0, 0],
  4: [55, 30, 15, 0, 0],
  5: [45, 33, 20, 2, 0],
  6: [30, 40, 25, 5, 0],
  7: [16, 30, 43, 10, 1],
  8: [15, 20, 32, 30, 3],
  9: [10, 17, 25, 33, 15],
  10: [5, 10, 20, 40, 25],
  11: [1, 2, 12, 50, 35],
};

export const POOL_SIZES: Record<number, number> = {
  1: 30,
  2: 25,
  3: 18,
  4: 10,
  5: 9,
  7: 9,
};

export const XP_TO_NEXT_LEVEL: Record<number, number> = {
  2: 2,
  3: 6,
  4: 10,
  5: 20,
  6: 36,
  7: 60,
  8: 68,
  9: 84,
};

export const BASE_COMPONENTS = [
  'DA_Component_BFSword',
  'DA_Component_RecurveBow',
  'DA_Component_NeedlesslyLargeRod',
  'DA_Component_TearOfTheGoddess',
  'DA_Component_ChainVest',
  'DA_Component_NegatronCloak',
  'DA_Component_GiantsBelt',
  'DA_Component_SparringGloves',
  'DA_Component_Spatula',
  'DA_Component_FryingPan',
] as const;

export const COMPONENT_SHORT: Record<string, string> = {
  DA_Component_BFSword: 'Sword',
  DA_Component_RecurveBow: 'Bow',
  DA_Component_NeedlesslyLargeRod: 'Rod',
  DA_Component_TearOfTheGoddess: 'Tear',
  DA_Component_ChainVest: 'Vest',
  DA_Component_NegatronCloak: 'Cloak',
  DA_Component_GiantsBelt: 'Belt',
  DA_Component_SparringGloves: 'Glove',
  DA_Component_Spatula: 'Spat',
  DA_Component_FryingPan: 'Pan',
};

export interface ItemRecipeMeta {
  id: string;
  components: [string, string];
  shortStat: string;
  roleTag: 'AD' | 'AP' | 'Tank' | 'Bruiser' | 'Mana' | 'Util' | 'Emblem';
  isEmblem?: boolean;
}

const SW = 'DA_Component_BFSword';
const BW = 'DA_Component_RecurveBow';
const RD = 'DA_Component_NeedlesslyLargeRod';
const TR = 'DA_Component_TearOfTheGoddess';
const CV = 'DA_Component_ChainVest';
const CL = 'DA_Component_NegatronCloak';
const BL = 'DA_Component_GiantsBelt';
const GL = 'DA_Component_SparringGloves';
const SP = 'DA_Component_Spatula';
const PN = 'DA_Component_FryingPan';

// All 36 craftable combat items + 16 Set 19 craftable emblems + 3 Tactician items = 55 recipes
export const ITEM_RECIPES: ItemRecipeMeta[] = [
  // Sword recipes
  { id: 'DA_Deathblade', components: [SW, SW], shortStat: '+AD% • Flat Damage', roleTag: 'AD' },
  { id: 'DA_GiantSlayer', components: [SW, BW], shortStat: '+Dmg Amp vs Tanks', roleTag: 'AD' },
  { id: 'DA_HextechGunblade', components: [SW, RD], shortStat: 'Omnivamp • Ally Heal', roleTag: 'AP' },
  { id: 'DA_SpearOfShojin', components: [SW, TR], shortStat: '+5 Mana on Attack', roleTag: 'Mana' },
  { id: 'DA_EdgeOfNight', components: [SW, CV], shortStat: 'Stealth @ 60% HP', roleTag: 'Bruiser' },
  { id: 'DA_Bloodthirster', components: [SW, CL], shortStat: 'Omnivamp • 40% Shield', roleTag: 'Bruiser' },
  { id: 'DA_SteraksGage', components: [SW, BL], shortStat: 'Big Shield @ 60% HP', roleTag: 'Bruiser' },
  { id: 'DA_InfinityEdge', components: [SW, GL], shortStat: 'AD • Ability Crit', roleTag: 'AD' },
  { id: 'DA_Pentakill19_Emblem', components: [SW, SP], shortStat: '+Pentakill Trait', roleTag: 'Emblem', isEmblem: true },
  { id: 'DA_Hitmaker19_Emblem', components: [SW, PN], shortStat: '+Hitmaker Trait', roleTag: 'Emblem', isEmblem: true },

  // Bow recipes
  { id: 'DA_RedBuff', components: [BW, BW], shortStat: '+AS • Burn & Wound', roleTag: 'Util' },
  { id: 'DA_GuinsoosRageblade', components: [BW, RD], shortStat: '+7% AS / sec', roleTag: 'AD' },
  { id: 'DA_VoidStaff', components: [BW, TR], shortStat: '30% MR Shred • AP', roleTag: 'Util' },
  { id: 'DA_TitansResolve', components: [BW, CV], shortStat: 'Stack AD/AP/Resist', roleTag: 'Bruiser' },
  { id: 'DA_KrakensFury', components: [BW, CL], shortStat: 'Stack AD on Hit • MR', roleTag: 'AD' },
  { id: 'DA_NashorsTooth', components: [BW, BL], shortStat: '+AS • Mana on Crit', roleTag: 'AP' },
  { id: 'DA_LastWhisper', components: [BW, GL], shortStat: '30% Armor Sunder', roleTag: 'Util' },
  { id: 'DA_Virtuosos19_Emblem', components: [BW, SP], shortStat: '+Classical Trait', roleTag: 'Emblem', isEmblem: true },
  { id: 'DA_Swiftstriker19_Emblem', components: [BW, PN], shortStat: '+Swiftstriker Trait', roleTag: 'Emblem', isEmblem: true },

  // Rod recipes
  { id: 'DA_RabadonsDeathcap', components: [RD, RD], shortStat: 'Pure +AP% Amp', roleTag: 'AP' },
  { id: 'DA_ArchangelsStaff', components: [RD, TR], shortStat: '+20 AP / 5s Scaling', roleTag: 'AP' },
  { id: 'DA_Crownguard', components: [RD, CV], shortStat: 'Start Shield → +AP', roleTag: 'Tank' },
  { id: 'DA_IonicSpark', components: [RD, CL], shortStat: 'Nearby MR Shred + Zap', roleTag: 'Util' },
  { id: 'DA_Morellonomicon', components: [RD, BL], shortStat: 'Ability Burn & Wound', roleTag: 'Util' },
  { id: 'DA_JeweledGauntlet', components: [RD, GL], shortStat: 'AP • Ability Crit', roleTag: 'AP' },
  { id: 'DA_KDA19_Emblem', components: [RD, SP], shortStat: '+K/DA Trait', roleTag: 'Emblem', isEmblem: true },
  { id: 'DA_Arcanist19_Emblem', components: [RD, PN], shortStat: '+Arcanist Trait', roleTag: 'Emblem', isEmblem: true },

  // Tear recipes
  { id: 'DA_BlueBuff', components: [TR, TR], shortStat: 'Max Mana & Regen', roleTag: 'Mana' },
  { id: 'DA_ProtectorsVow', components: [TR, CV], shortStat: 'Start Mana + Shield', roleTag: 'Tank' },
  { id: 'DA_AdaptiveHelm', components: [TR, CL], shortStat: 'Front Resist / Back Mana', roleTag: 'Mana' },
  { id: 'DA_SpiritVisage', components: [TR, BL], shortStat: 'Durability + HP Regen', roleTag: 'Tank' },
  { id: 'DA_HandOfJustice', components: [TR, GL], shortStat: 'Crit + Omnivamp + Dmg', roleTag: 'Bruiser' },
  { id: 'DA_OceanSong19_Emblem', components: [TR, SP], shortStat: '+Beach Pop Trait', roleTag: 'Emblem', isEmblem: true },
  { id: 'DA_Prodigy19_Emblem', components: [TR, PN], shortStat: '+Prodigy Trait', roleTag: 'Emblem', isEmblem: true },

  // Vest recipes
  { id: 'DA_BrambleVest', components: [CV, CV], shortStat: 'Armor • Crit Resist', roleTag: 'Tank' },
  { id: 'DA_GargoyleStoneplate', components: [CV, CL], shortStat: '+Resist per Attacker', roleTag: 'Tank' },
  { id: 'DA_SunfireCape', components: [CV, BL], shortStat: 'Frontline Burn & Wound', roleTag: 'Util' },
  { id: 'DA_SteadfastHeart', components: [CV, GL], shortStat: 'Damage Reduction', roleTag: 'Tank' },
  { id: 'DA_Heartsteel19_Emblem', components: [CV, SP], shortStat: '+Heartsteel Trait', roleTag: 'Emblem', isEmblem: true },
  { id: 'DA_Bodyguard19_Emblem', components: [CV, PN], shortStat: '+Bodyguard Trait', roleTag: 'Emblem', isEmblem: true },

  // Cloak recipes
  { id: 'DA_DragonsClaw', components: [CL, CL], shortStat: 'High MR + % Max HP Heal', roleTag: 'Tank' },
  { id: 'DA_Evenshroud', components: [CL, BL], shortStat: 'Nearby Armor Sunder', roleTag: 'Util' },
  { id: 'DA_Quicksilver', components: [CL, GL], shortStat: 'CC Immune + Stacking AS', roleTag: 'Bruiser' },
  { id: 'DA_IonicSpark19_Emblem', components: [CL, SP], shortStat: '+Ionic Spark Trait', roleTag: 'Emblem', isEmblem: true },
  { id: 'DA_Mosher19_Emblem', components: [CL, PN], shortStat: '+Slayer Trait', roleTag: 'Emblem', isEmblem: true },

  // Belt recipes
  { id: 'DA_WarmogsArmor', components: [BL, BL], shortStat: 'Massive Max HP', roleTag: 'Tank' },
  { id: 'DA_StrikersFlail', components: [BL, GL], shortStat: 'Crit → +Dmg Amp', roleTag: 'AD' },
  { id: 'DA_Illbeats19_Emblem', components: [BL, SP], shortStat: '+Illbeats Trait', roleTag: 'Emblem', isEmblem: true },
  { id: 'DA_Frontman19_Emblem', components: [BL, PN], shortStat: '+Frontman Trait', roleTag: 'Emblem', isEmblem: true },

  // Glove recipes
  { id: 'DA_ThiefsGloves', components: [GL, GL], shortStat: '2 Random Items / Round', roleTag: 'Util' },
  { id: 'DA_DemonVision19_Emblem', components: [GL, SP], shortStat: '+Rock Trait', roleTag: 'Emblem', isEmblem: true },
  { id: 'DA_Renegade19_Emblem', components: [GL, PN], shortStat: '+Renegade Trait', roleTag: 'Emblem', isEmblem: true },

  // Tactician items
  { id: 'DA_TacticiansCrown', components: [SP, SP], shortStat: '+1 Team Size', roleTag: 'Util' },
  { id: 'DA_TacticiansCape', components: [SP, PN], shortStat: '+1 Team Size', roleTag: 'Util' },
  { id: 'DA_TacticiansShield', components: [PN, PN], shortStat: '+1 Team Size', roleTag: 'Util' },
];

// Trait breakpoints & crisp effects (Set 19: Prismatic Tour)
export const TRAIT_META: Record<string, { breakpoints: number[]; shortEffect: string }> = {
  DA_Arcanist19: { breakpoints: [2, 4, 6], shortEffect: 'Team +AP, more for Arcanists' },
  DA_Bodyguard19: { breakpoints: [2, 4, 6], shortEffect: 'Team +Armor/MR while alive' },
  DA_Choreographer19: { breakpoints: [2, 3, 4, 5], shortEffect: 'Front Shield • Back Dmg Amp' },
  DA_Collab19: { breakpoints: [3, 5], shortEffect: 'Rotating band • AD/AP + Copies' },
  DA_DemonVision19: { breakpoints: [3, 4, 5, 7], shortEffect: 'Summon Infernal Idol' },
  DA_EDM19: { breakpoints: [2], shortEffect: 'Empower EDM abilities' },
  DA_Encore19: { breakpoints: [2, 4], shortEffect: 'Fire extra ability projectile' },
  DA_Frontman19: { breakpoints: [2, 4, 6], shortEffect: 'Team +HP, boosts on 1st cast' },
  DA_GlitterBomb19: { breakpoints: [2, 3, 4, 5], shortEffect: 'HP/AS + Hype loot milestones' },
  DA_Heartsteel19: { breakpoints: [1, 3, 5, 7, 10], shortEffect: 'Team buffs + choose Biases' },
  DA_Heavenscale19: { breakpoints: [2, 3, 4], shortEffect: 'Stats scale with Player Level' },
  DA_Hitmaker19: { breakpoints: [2, 4], shortEffect: 'Itemized Hitmakers gain Big AD' },
  DA_Illbeats19: { breakpoints: [2, 3, 4], shortEffect: 'Mixer allocates custom stats' },
  DA_IonicSpark19: { breakpoints: [3, 5, 7, 10], shortEffect: 'Fan gifts: heal, stats & loot' },
  DA_Jazz19: { breakpoints: [2, 3, 4], shortEffect: '+HP & Dmg Amp per active trait' },
  DA_Juggernaut19: { breakpoints: [2, 4, 6], shortEffect: 'Durability scales as HP drops' },
  DA_KDA19: { breakpoints: [3, 5, 7, 10, 13, 15, 21], shortEffect: 'Songs scale by K/DA star count' },
  DA_Manager19: { breakpoints: [2, 3, 4], shortEffect: 'Spotlight Hex: AD/AP/Mana/Gold' },
  DA_Mosher19: { breakpoints: [2, 4, 6], shortEffect: '+AS & Omnivamp on missing HP' },
  DA_OceanSong19: { breakpoints: [3, 5, 7], shortEffect: 'Place instruments for AS/Mana' },
  DA_Pentakill19: { breakpoints: [3, 5, 7], shortEffect: 'AD/AP + Execute summons Ghouls' },
  DA_Prodigy19: { breakpoints: [2, 3, 4, 5], shortEffect: 'Team Mana Regen + lowest HP heal' },
  DA_Renegade19: { breakpoints: [2, 3, 4, 5], shortEffect: 'Precision • Crit Chance & Dmg' },
  DA_RnB19: { breakpoints: [1, 2], shortEffect: 'Ability DR • Soul-link Mel/Rell' },
  DA_Swiftstriker19: { breakpoints: [2, 3, 4, 5], shortEffect: 'Stacking Attack Speed' },
  DA_Trickshot19: { breakpoints: [2, 3, 4], shortEffect: 'Attacks & casts ricochet' },
  DA_TrueDamage19: { breakpoints: [3, 5], shortEffect: 'A-Side Win / B-Side Lose Bling' },
  DA_Virtuosos19: { breakpoints: [2, 4, 6], shortEffect: 'Captivate enemies • +Dmg Amp' },
};

// All 32 Set 19 Unlockable Champions (verified Dec 2026)
export const SET_19_UNLOCKS: Record<string, UnlockCondition> = {
  DA_Kobuko19: { championId: 'DA_Kobuko19', shortRule: '2★ Ziggs holding 1 item', minLevel: 1, requiredTraits: ['DA_GlitterBomb19'] },
  DA_Ashe19: { championId: 'DA_Ashe19', shortRule: 'Beach Pop unit w/ 2 items', minLevel: 1, requiredTraits: ['DA_OceanSong19'] },
  DA_Lulu19: { championId: 'DA_Lulu19', shortRule: '10 Hyperpop casts', minLevel: 1, requiredTraits: ['DA_GlitterBomb19'] },
  DA_Samira19: { championId: 'DA_Samira19', shortRule: 'Classical/Renegade/Trickshot w/ 2 items', minLevel: 1, requiredTraits: ['DA_Virtuosos19', 'DA_Renegade19', 'DA_Trickshot19'] },
  DA_Seraphine19_Indie: { championId: 'DA_Seraphine19_Indie', shortRule: 'Reroll 4× before Stage 2 carousel', minLevel: 1 },
  DA_Tristana19: { championId: 'DA_Tristana19', shortRule: '5 kills w/ Hyperpop active', minLevel: 1, requiredTraits: ['DA_GlitterBomb19'] },
  DA_Evelynn19: { championId: 'DA_Evelynn19', shortRule: 'Field 3 unique K/DA or Renegade', minLevel: 1, requiredTraits: ['DA_KDA19', 'DA_Renegade19'] },
  DA_Tibbers19: { championId: 'DA_Tibbers19', shortRule: '2★ Annie holding 1 item', minLevel: 1, requiredTraits: ['DA_IonicSpark19'] },
  DA_Alistar19: { championId: 'DA_Alistar19', shortRule: 'Chain Vest on Caster/Marksman @ Lvl 7', minLevel: 7 },
  DA_Alune19: { championId: 'DA_Alune19', shortRule: '4 unique Heartsteel or Prodigy @ Lvl 7', minLevel: 7, requiredTraits: ['DA_Heartsteel19', 'DA_Prodigy19'] },
  DA_Jinx19: { championId: 'DA_Jinx19', shortRule: 'Ionic Spark/Hitmaker w/ 3 items @ Lvl 7', minLevel: 7, requiredTraits: ['DA_IonicSpark19', 'DA_Hitmaker19'] },
  DA_Kayle19: { championId: 'DA_Kayle19', shortRule: '4 unique Pentakill or Swiftstriker @ Lvl 7', minLevel: 7, requiredTraits: ['DA_Pentakill19', 'DA_Swiftstriker19'] },
  DA_Thresh19: { championId: 'DA_Thresh19', shortRule: '275s enemy Captivated (Classical)', minLevel: 1, requiredTraits: ['DA_Virtuosos19'] },
  DA_Vayne19: { championId: 'DA_Vayne19', shortRule: '5 unique★ Rock or Trickshot @ Lvl 7', minLevel: 7, requiredTraits: ['DA_DemonVision19', 'DA_Trickshot19'] },
  DA_Wukong19: { championId: 'DA_Wukong19', shortRule: '25k ally dmg while fielding Xayah', minLevel: 1, requiredTraits: ['DA_Heavenscale19'] },
  DA_Yasuo19: { championId: 'DA_Yasuo19', shortRule: '7★ True Damage & Slayer @ Lvl 7', minLevel: 7, requiredTraits: ['DA_TrueDamage19', 'DA_Mosher19'] },
  DA_Zac19: { championId: 'DA_Zac19', shortRule: '5 unique Beach Pop or Juggernaut @ Lvl 7', minLevel: 7, requiredTraits: ['DA_OceanSong19', 'DA_Juggernaut19'] },
  DA_AkaliKDA19: { championId: 'DA_AkaliKDA19', shortRule: '12★ unique K/DA (locks TD Akali)', minLevel: 1, requiredTraits: ['DA_KDA19'] },
  DA_Akali_TrueDamage19: { championId: 'DA_Akali_TrueDamage19', shortRule: '320 True Damage Bling (locks K/DA)', minLevel: 1, requiredTraits: ['DA_TrueDamage19'] },
  DA_Aphelios19: { championId: 'DA_Aphelios19', shortRule: 'Field 2★ Alune or 2★ Yone', minLevel: 1, requiredTraits: ['DA_Heartsteel19'] },
  DA_Gwen19: { championId: 'DA_Gwen19', shortRule: '250 Ionic Spark fan cheers', minLevel: 1, requiredTraits: ['DA_IonicSpark19'] },
  DA_Janna19: { championId: 'DA_Janna19', shortRule: 'Earn 25g interest fielding Xayah', minLevel: 1, requiredTraits: ['DA_Heavenscale19'] },
  DA_LeeSin19: { championId: 'DA_LeeSin19', shortRule: 'Deal 40 player dmg fielding Xayah', minLevel: 1, requiredTraits: ['DA_Heavenscale19'] },
  DA_Mordekaiser19: { championId: 'DA_Mordekaiser19', shortRule: '9★ unique Pentakill', minLevel: 1, requiredTraits: ['DA_Pentakill19'] },
  DA_Pyke19: { championId: 'DA_Pyke19', shortRule: 'End combat w/ 85g+ @ Lvl 7+', minLevel: 7, minGold: 85 },
  DA_Taliyah19: { championId: 'DA_Taliyah19', shortRule: '1–5g units start on Beach Pop hex', minLevel: 1, requiredTraits: ['DA_OceanSong19'] },
  DA_Teemo19: { championId: 'DA_Teemo19', shortRule: 'Collect 900 Hyperpop Hype', minLevel: 1, requiredTraits: ['DA_GlitterBomb19'] },
  DA_Vladimir19: { championId: 'DA_Vladimir19', shortRule: 'Only 1 unit in front 2 rows @ Lvl 8', minLevel: 8 },
  DA_BaronNashor19: { championId: 'DA_BaronNashor19', shortRule: '5 Instruments + 60k Malzahar dmg', minLevel: 1, requiredTraits: ['DA_Malzahar19_UniqueTrait'] },
  DA_Rakan19: { championId: 'DA_Rakan19', shortRule: '4W streak + 3L streak @ Lvl 8+', minLevel: 8 },
  DA_Smeech19: { championId: 'DA_Smeech19', shortRule: '9+ active non-unique traits @ Lvl 9', minLevel: 9 },
  DA_Sona19: { championId: 'DA_Sona19', shortRule: '20 Collab inspirations @ Lvl 10', minLevel: 10 },
};

// Champion traits & roles for all 94 Set 19 units
export const CHAMPION_META: Record<string, { traits: string[]; role: ChampRole; zone: BoardRowZone }> = {
  // 1-cost
  DA_Elise19: { traits: ['DA_IonicSpark19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Gnar19: { traits: ['DA_Pentakill19', 'DA_Trickshot19'], role: 'ranged_ad', zone: 'back' },
  DA_Katarina19: { traits: ['DA_Virtuosos19', 'DA_Mosher19'], role: 'melee_ap', zone: 'mid' },
  DA_Kayn19: { traits: ['DA_Heartsteel19', 'DA_Mosher19'], role: 'melee_ad', zone: 'mid' },
  DA_Kennen19: { traits: ['DA_TrueDamage19', 'DA_Bodyguard19'], role: 'tank', zone: 'front' },
  DA_Kobuko19: { traits: ['DA_GlitterBomb19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Lillia19: { traits: ['DA_KDA19', 'DA_Bodyguard19'], role: 'tank', zone: 'front' },
  DA_Neeko19: { traits: ['DA_KDA19', 'DA_Encore19', 'DA_Prodigy19'], role: 'ranged_ap', zone: 'back' },
  DA_Olaf19: { traits: ['DA_Pentakill19', 'DA_DemonVision19', 'DA_Juggernaut19'], role: 'tank', zone: 'front' },
  DA_Sett19: { traits: ['DA_Heartsteel19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Taric19: { traits: ['DA_OceanSong19', 'DA_Juggernaut19'], role: 'tank', zone: 'front' },
  DA_Varus19: { traits: ['DA_DemonVision19', 'DA_Encore19'], role: 'ranged_ad', zone: 'back' },
  DA_Yunara19: { traits: ['DA_IonicSpark19', 'DA_Swiftstriker19'], role: 'ranged_ad', zone: 'back' },
  DA_Ziggs19: { traits: ['DA_GlitterBomb19', 'DA_Arcanist19', 'DA_Swiftstriker19'], role: 'ranged_ap', zone: 'back' },
  DA_Zoe19: { traits: ['DA_OceanSong19', 'DA_Arcanist19'], role: 'ranged_ap', zone: 'back' },

  // 2-cost
  DA_Annie19: { traits: ['DA_IonicSpark19', 'DA_Arcanist19', 'DA_Juggernaut19'], role: 'tank', zone: 'front' },
  DA_Ashe19: { traits: ['DA_OceanSong19', 'DA_Swiftstriker19'], role: 'ranged_ad', zone: 'back' },
  DA_Camille19: { traits: ['DA_DemonVision19', 'DA_Mosher19'], role: 'melee_ad', zone: 'mid' },
  DA_Ezreal19: { traits: ['DA_Heartsteel19', 'DA_Encore19'], role: 'ranged_ad', zone: 'back' },
  DA_Gragas19: { traits: ['DA_KDA19', 'DA_Juggernaut19'], role: 'tank', zone: 'front' },
  DA_Illaoi19: { traits: ['DA_Illbeats19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Jax19: { traits: ['DA_EDM19', 'DA_Bodyguard19', 'DA_Swiftstriker19'], role: 'melee_ap', zone: 'front' },
  DA_Karthus19: { traits: ['DA_Pentakill19', 'DA_Arcanist19'], role: 'ranged_ap', zone: 'back' },
  DA_Lucian19: { traits: ['DA_Jazz19', 'DA_Hitmaker19', 'DA_Encore19'], role: 'ranged_ad', zone: 'back' },
  DA_Lulu19: { traits: ['DA_GlitterBomb19', 'DA_Choreographer19'], role: 'support', zone: 'back' },
  DA_Lux19: { traits: ['DA_IonicSpark19', 'DA_Prodigy19'], role: 'ranged_ap', zone: 'back' },
  DA_Nasus19: { traits: ['DA_Virtuosos19', 'DA_Bodyguard19'], role: 'tank', zone: 'front' },
  DA_Qiyana19: { traits: ['DA_TrueDamage19', 'DA_Renegade19'], role: 'melee_ad', zone: 'mid' },
  DA_RenataGlasc19: { traits: ['DA_Virtuosos19', 'DA_Choreographer19'], role: 'ranged_ap', zone: 'back' },
  DA_Renekton19: { traits: ['DA_OceanSong19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Samira19: { traits: ['DA_Virtuosos19', 'DA_Renegade19', 'DA_Trickshot19'], role: 'ranged_ad', zone: 'back' },
  DA_Seraphine19_Indie: { traits: ['DA_Seraphine19_IndieTrait'], role: 'ranged_ap', zone: 'back' },
  DA_Tristana19: { traits: ['DA_GlitterBomb19', 'DA_Hitmaker19'], role: 'ranged_ad', zone: 'back' },

  // 3-cost
  DA_Amumu19: { traits: ['DA_Amumu19_UniqueTrait'], role: 'tank', zone: 'front' },
  DA_Bard19: { traits: ['DA_Jazz19', 'DA_Swiftstriker19'], role: 'ranged_ap', zone: 'back' },
  DA_Braum19: { traits: ['DA_Illbeats19', 'DA_Juggernaut19'], role: 'tank', zone: 'front' },
  DA_Briar19: { traits: ['DA_IonicSpark19', 'DA_Mosher19'], role: 'melee_ad', zone: 'front' },
  DA_Draven19: { traits: ['DA_Illbeats19', 'DA_Trickshot19'], role: 'ranged_ad', zone: 'back' },
  DA_Ekko19: { traits: ['DA_TrueDamage19', 'DA_Juggernaut19', 'DA_Prodigy19'], role: 'tank', zone: 'front' },
  DA_Evelynn19: { traits: ['DA_KDA19', 'DA_Renegade19'], role: 'melee_ap', zone: 'mid' },
  DA_Galio19: { traits: ['DA_Jazz19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_KSante19: { traits: ['DA_Heartsteel19', 'DA_Bodyguard19'], role: 'tank', zone: 'front' },
  DA_Kaisa19: { traits: ['DA_KDA19', 'DA_Trickshot19'], role: 'ranged_ad', zone: 'back' },
  DA_Malzahar19: { traits: ['DA_Malzahar19_UniqueTrait', 'DA_Prodigy19'], role: 'ranged_ap', zone: 'back' },
  DA_Senna19: { traits: ['DA_TrueDamage19', 'DA_Hitmaker19'], role: 'ranged_ad', zone: 'back' },
  DA_Swain19: { traits: ['DA_DemonVision19', 'DA_Arcanist19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Syndra19: { traits: ['DA_OceanSong19', 'DA_Choreographer19'], role: 'ranged_ap', zone: 'back' },
  DA_Tibbers19: { traits: ['DA_IonicSpark19', 'DA_Bodyguard19'], role: 'tank', zone: 'front' },
  DA_Viego19: { traits: ['DA_Pentakill19', 'DA_Choreographer19', 'DA_Mosher19'], role: 'melee_ad', zone: 'front' },

  // 4-cost
  DA_19_Ahri: { traits: ['DA_KDA19', 'DA_Choreographer19'], role: 'ranged_ap', zone: 'back' },
  DA_Alistar19: { traits: ['DA_Alistar19_UniqueTrait'], role: 'tank', zone: 'front' },
  DA_Alune19: { traits: ['DA_Heartsteel19', 'DA_Manager19', 'DA_Prodigy19'], role: 'ranged_ap', zone: 'back' },
  DA_Aurora19: { traits: ['DA_IonicSpark19', 'DA_Renegade19'], role: 'ranged_ap', zone: 'back' },
  DA_Garen19: { traits: ['DA_Garen19_UniqueTrait', 'DA_Choreographer19'], role: 'tank', zone: 'front' },
  DA_Graves19: { traits: ['DA_OceanSong19', 'DA_Renegade19'], role: 'melee_ad', zone: 'mid' },
  DA_Jhin19: { traits: ['DA_Virtuosos19', 'DA_Encore19'], role: 'ranged_ad', zone: 'back' },
  DA_Jinx19: { traits: ['DA_IonicSpark19', 'DA_Hitmaker19'], role: 'ranged_ad', zone: 'back' },
  DA_Kayle19: { traits: ['DA_Pentakill19', 'DA_Swiftstriker19'], role: 'ranged_ap', zone: 'back' },
  DA_Leona19: { traits: ['DA_KDA19', 'DA_Bodyguard19', 'DA_Manager19'], role: 'tank', zone: 'front' },
  DA_Locke19: { traits: ['DA_DemonVision19', 'DA_Swiftstriker19'], role: 'ranged_ap', zone: 'back' },
  DA_Mel19: { traits: ['DA_RnB19', 'DA_Arcanist19'], role: 'ranged_ap', zone: 'back' },
  DA_Shyvana19: { traits: ['DA_IonicSpark19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Thresh19: { traits: ['DA_Virtuosos19', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Vayne19: { traits: ['DA_DemonVision19', 'DA_Trickshot19'], role: 'ranged_ad', zone: 'back' },
  DA_Wukong19: { traits: ['DA_Heavenscale19'], role: 'tank', zone: 'front' },
  DA_Xayah19: { traits: ['DA_Heavenscale19', 'DA_Hitmaker19'], role: 'ranged_ad', zone: 'back' },
  DA_Yasuo19: { traits: ['DA_TrueDamage19', 'DA_Mosher19'], role: 'melee_ad', zone: 'front' },
  DA_Yone19: { traits: ['DA_Heartsteel19', 'DA_Mosher19'], role: 'melee_ad', zone: 'front' },
  DA_Yorick19: { traits: ['DA_Pentakill19', 'DA_Juggernaut19'], role: 'tank', zone: 'front' },
  DA_Yuumi19: { traits: ['DA_Illbeats19', 'DA_Encore19'], role: 'ranged_ap', zone: 'back' },
  DA_Zac19: { traits: ['DA_OceanSong19', 'DA_Juggernaut19'], role: 'tank', zone: 'front' },

  // 5-cost
  DA_Akali_TrueDamage19: { traits: ['DA_TrueDamage19', 'DA_Akali_TrueDamage19_UniqueTrait'], role: 'melee_ap', zone: 'mid' },
  DA_AkaliKDA19: { traits: ['DA_KDA19'], role: 'melee_ad', zone: 'mid' },
  DA_Aphelios19: { traits: ['DA_Heartsteel19'], role: 'ranged_ad', zone: 'back' },
  DA_DrMundo19: { traits: ['DA_DrMundo19_UniqueTrait', 'DA_Manager19'], role: 'tank', zone: 'front' },
  DA_Gwen19: { traits: ['DA_IonicSpark19', 'DA_Gwen19_UniqueTrait'], role: 'melee_ap', zone: 'front' },
  DA_Janna19: { traits: ['DA_Heavenscale19', 'DA_Janna19_UniqueTrait', 'DA_Prodigy19'], role: 'support', zone: 'back' },
  DA_LeeSin19: { traits: ['DA_Heavenscale19'], role: 'melee_ad', zone: 'front' },
  DA_MissFortune19: { traits: ['DA_MissFortune19_UniqueTrait', 'DA_Hitmaker19'], role: 'ranged_ad', zone: 'back' },
  DA_Mordekaiser19: { traits: ['DA_Pentakill19'], role: 'melee_ap', zone: 'front' },
  DA_Nidalee19: { traits: ['DA_Nidalee19_UniqueTrait', 'DA_Choreographer19'], role: 'melee_ap', zone: 'mid' },
  DA_Nunu19: { traits: ['DA_Nunu19_UniqueTrait', 'DA_Frontman19'], role: 'tank', zone: 'front' },
  DA_Pyke19: { traits: ['DA_DemonVision19', 'DA_Renegade19'], role: 'melee_ad', zone: 'mid' },
  DA_Rell19: { traits: ['DA_RnB19', 'DA_Rell19_UniqueTrait'], role: 'tank', zone: 'front' },
  DA_Taliyah19: { traits: ['DA_OceanSong19', 'DA_Encore19'], role: 'ranged_ap', zone: 'back' },
  DA_Teemo19: { traits: ['DA_GlitterBomb19', 'DA_Teemo19_UniqueTrait'], role: 'ranged_ap', zone: 'back' },
  DA_TwistedFate19: { traits: ['DA_TwistedFate19_UniqueTrait', 'DA_Trickshot19'], role: 'ranged_ap', zone: 'back' },
  DA_Vi19: { traits: ['DA_EDM19', 'DA_Juggernaut19'], role: 'melee_ad', zone: 'front' },
  DA_Vladimir19: { traits: ['DA_Virtuosos19', 'DA_Arcanist19'], role: 'ranged_ap', zone: 'mid' },
  DA_Zeri19: { traits: ['DA_Zeri19_UniqueTrait', 'DA_Swiftstriker19'], role: 'ranged_ad', zone: 'back' },

  // 7-cost
  DA_BaronNashor19: { traits: ['DA_BaronNashor19_UniqueTrait'], role: 'melee_ad', zone: 'front' },
  DA_Rakan19: { traits: ['DA_Rakan19_UniqueTrait', 'DA_Choreographer19'], role: 'tank', zone: 'front' },
  DA_Smeech19: { traits: ['DA_Jazz19', 'DA_Mosher19'], role: 'melee_ad', zone: 'front' },
  DA_Sona19: { traits: ['DA_Sona19_UniqueTrait', 'DA_Collab19'], role: 'ranged_ap', zone: 'back' },
};

// Realistic Set 19 Live Match Scenarios for instant Overlay testing & simulation
export interface MatchScenario {
  id: string;
  label: string;
  tag: string;
  state: LiveGameState;
}

export const MATCH_SCENARIOS: MatchScenario[] = [
  {
    id: 'stage-3-2-renegade',
    label: 'Stage 3-2 • Renegade Reroll',
    tag: 'Lvl 6 • 52g',
    state: {
      stage: '3-2',
      level: 6,
      gold: 52,
      hp: 76,
      streak: 3,
      units: [
        { championId: 'DA_Qiyana19', stars: 2, location: 'board', items: ['DA_Deathblade'] },
        { championId: 'DA_Gragas19', stars: 2, location: 'board', items: ['DA_GargoyleStoneplate'] },
        { championId: 'DA_Evelynn19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Kennen19', stars: 2, location: 'board', items: [] },
        { championId: 'DA_Ekko19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_KSante19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Qiyana19', stars: 1, location: 'bench', items: [] },
        { championId: 'DA_Evelynn19', stars: 1, location: 'bench', items: [] },
      ],
      components: ['DA_Component_BFSword', 'DA_Component_ChainVest', 'DA_Component_TearOfTheGoddess', 'DA_Component_SparringGloves'],
      completedItems: [],
      shop: ['DA_Qiyana19', 'DA_Graves19', 'DA_Ziggs19', 'DA_Evelynn19', 'DA_Taric19'],
      augments: ['DA_AllThatShimmers'],
      pinnedCompId: null,
      detectionSource: 'simulator',
      lastScanAt: new Date().toISOString(),
    },
  },
  {
    id: 'stage-4-2-fast8',
    label: 'Stage 4-2 • Fast 8 Rolldown',
    tag: 'Lvl 8 • 46g',
    state: {
      stage: '4-2',
      level: 8,
      gold: 46,
      hp: 62,
      streak: -2,
      units: [
        { championId: 'DA_Vayne19', stars: 1, location: 'board', items: ['DA_GuinsoosRageblade', 'DA_InfinityEdge'] },
        { championId: 'DA_Zac19', stars: 2, location: 'board', items: ['DA_WarmogsArmor'] },
        { championId: 'DA_Yorick19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Olaf19', stars: 2, location: 'board', items: [] },
        { championId: 'DA_Taric19', stars: 2, location: 'board', items: [] },
        { championId: 'DA_Gnar19', stars: 2, location: 'board', items: [] },
        { championId: 'DA_Graves19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Draven19', stars: 2, location: 'board', items: [] },
      ],
      components: ['DA_Component_RecurveBow', 'DA_Component_NegatronCloak', 'DA_Component_ChainVest', 'DA_Component_NeedlesslyLargeRod'],
      completedItems: [],
      shop: ['DA_Vayne19', 'DA_TwistedFate19', 'DA_Yorick19', 'DA_Lillia19', 'DA_Karthus19'],
      augments: ['DA_EpicRolldown'],
      pinnedCompId: null,
      detectionSource: 'simulator',
      lastScanAt: new Date().toISOString(),
    },
  },
  {
    id: 'stage-2-1-opener',
    label: 'Stage 2-1 • AP Jazz / Kayle Opener',
    tag: 'Lvl 4 • 14g',
    state: {
      stage: '2-1',
      level: 4,
      gold: 14,
      hp: 94,
      streak: 2,
      units: [
        { championId: 'DA_Olaf19', stars: 2, location: 'board', items: [] },
        { championId: 'DA_Gnar19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Karthus19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Swain19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Galio19', stars: 1, location: 'bench', items: [] },
      ],
      components: ['DA_Component_RecurveBow', 'DA_Component_NeedlesslyLargeRod', 'DA_Component_SparringGloves'],
      completedItems: [],
      shop: ['DA_Bard19', 'DA_Viego19', 'DA_Yunara19', 'DA_Kayn19', 'DA_Zoe19'],
      augments: ['DA_TheTraitTree'],
      pinnedCompId: null,
      detectionSource: 'simulator',
      lastScanAt: new Date().toISOString(),
    },
  },
  {
    id: 'stage-4-5-low-hp',
    label: 'Stage 4-5 • Low HP Pivot',
    tag: 'Lvl 8 • 28g • 19 HP',
    state: {
      stage: '4-5',
      level: 8,
      gold: 28,
      hp: 19,
      streak: -4,
      units: [
        { championId: 'DA_19_Ahri', stars: 2, location: 'board', items: ['DA_BlueBuff', 'DA_JeweledGauntlet'] },
        { championId: 'DA_Garen19', stars: 2, location: 'board', items: ['DA_GargoyleStoneplate'] },
        { championId: 'DA_Leona19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_KSante19', stars: 2, location: 'board', items: [] },
        { championId: 'DA_Galio19', stars: 2, location: 'board', items: [] },
        { championId: 'DA_Lucian19', stars: 2, location: 'board', items: [] },
        { championId: 'DA_Yuumi19', stars: 1, location: 'board', items: [] },
        { championId: 'DA_Illaoi19', stars: 2, location: 'board', items: [] },
      ],
      components: ['DA_Component_NeedlesslyLargeRod', 'DA_Component_NeedlesslyLargeRod', 'DA_Component_ChainVest', 'DA_Component_TearOfTheGoddess'],
      completedItems: [],
      shop: ['DA_Yuumi19', 'DA_Leona19', 'DA_Smeech19', 'DA_Gnar19', 'DA_Sett19'],
      augments: ['DA_CalculatedLoss'],
      pinnedCompId: null,
      detectionSource: 'simulator',
      lastScanAt: new Date().toISOString(),
    },
  },
];
