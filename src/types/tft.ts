export type TierRank = 'S' | 'A' | 'B' | 'C' | 'D';

export type CompStyle = 'Lvl 5' | 'Lvl 6' | 'Lvl 7' | 'Fast 8' | 'Fast 9' | 'Flex';

export type ChampRole = 'tank' | 'melee_ad' | 'melee_ap' | 'ranged_ad' | 'ranged_ap' | 'support';

export type BoardRowZone = 'front' | 'mid' | 'back';

export interface Champion {
  id: string;
  name: string;
  cost: number; // 1, 2, 3, 4, 5, 7
  icon: string; // Full Data Dragon PNG URL
  traits: string[]; // Trait IDs
  role: ChampRole;
  zone: BoardRowZone;
  unlock?: UnlockCondition;
}

export interface Trait {
  id: string;
  name: string;
  icon: string;
  isUnique: boolean;
  breakpoints: number[];
  shortEffect: string;
}

export interface UnlockCondition {
  championId: string;
  shortRule: string;
  minLevel: number;
  requiredTraits?: string[];
  minGold?: number;
}

export type ItemCategory = 'component' | 'craftable' | 'emblem' | 'radiant' | 'artifact' | 'tactician' | 'other';

export interface TftItem {
  id: string;
  name: string;
  icon: string;
  category: ItemCategory;
  recipe?: [string, string]; // Component IDs
  shortStat: string; // Ultra-short e.g. "+AD • Ability Crit"
  roleTag?: 'AD' | 'AP' | 'Tank' | 'Bruiser' | 'Mana' | 'Util' | 'Emblem';
  avgPlace?: number;
  playCount?: number;
}

export interface Augment {
  id: string;
  name: string;
  icon: string;
  tier: TierRank; // Qualitative tier only (Riot compliant: no raw avg placement!)
  styleTag: 'Combat' | 'Econ' | 'Item' | 'Trait' | 'Hero';
}

export interface CarryBuild {
  championId: string;
  items: string[]; // Item IDs
  avgPlace: number;
  count: number;
}

export interface HexPlacement {
  championId: string;
  row: number; // 0 = top frontline (closest to enemy), 3 = bottom backline
  col: number; // 0..6
  isCarry?: boolean;
  isTank?: boolean;
  starTarget?: 2 | 3;
  items?: string[];
}

export interface MetaComp {
  id: string;
  name: string;
  tier: TierRank;
  style: CompStyle;
  avgPlace: number;
  top4Rate: number; // Estimated or derived %
  winRate: number;  // Estimated or derived %
  playRate: number; // % of total ranked games
  games: number;
  trend: 'up' | 'down' | 'steady';
  units: string[]; // Champion IDs
  threeStarTargets: string[];
  coreTraits: { traitId: string; count: number }[];
  builds: CarryBuild[];
  topItems: string[];
  hexBoard: HexPlacement[];
  unlocks: string[]; // Unlockable champion IDs used in comp
}

export interface SetSnapshot {
  setNumber: number;
  setName: string;
  patch: string;
  ddragonVersion: string;
  updatedAt: string;
  source: 'live-metatft+ddragon' | 'bundled-snapshot';
  totalGamesAnalyzed: number;
  champions: Record<string, Champion>;
  traits: Record<string, Trait>;
  items: Record<string, TftItem>;
  augments: Augment[];
  comps: MetaComp[];
}

export interface OwnedUnit {
  championId: string;
  stars: 1 | 2 | 3;
  location: 'board' | 'bench';
  items: string[];
}

export interface LiveGameState {
  stage: string; // e.g. "2-1", "3-2", "4-2"
  level: number; // 3..10
  gold: number;
  hp: number;
  streak: number; // Positive = win streak, negative = loss streak
  units: OwnedUnit[];
  components: string[]; // Loose component IDs on item bench
  completedItems: string[]; // Unassigned completed item IDs on bench
  shop: (string | null)[]; // 5 shop slots
  augments: string[]; // Chosen augment IDs
  pinnedCompId: string | null;
  detectionSource: 'simulator' | 'screen-vision' | 'screenshot' | 'lcu+vision' | 'manual';
  lastScanAt: string | null;
}

export interface SlamSuggestion {
  itemId: string;
  components: [string, string];
  targetChampionId: string | null;
  reason: string; // Short tag e.g. "BIS Carry", "Core Tank", "Anti-Heal"
  priority: 'high' | 'medium';
}

export interface CompRecommendation {
  comp: MetaComp;
  matchScore: number; // 0..100
  ownedUnitsCount: number;
  missingCoreUnits: string[];
  slammableItems: SlamSuggestion[];
  activeUnlocks: { championId: string; shortRule: string; ready: boolean }[];
  tags: string[]; // Short tags e.g. ["3 Core Units", "2 BIS Slams", "Tempo Fit"]
}

export type ShopActionTag = 'BUY' | 'UPGRADE' | 'UNLOCK' | 'PIVOT' | null;

export interface ShopAdvice {
  slotIndex: number;
  championId: string | null;
  tag: ShopActionTag;
  note: string;
}

export interface EconCallout {
  action: string; // e.g. "LVL 8 • ROLL 20g"
  urgency: 'hold' | 'act' | 'alert';
  subtag: string; // e.g. "4-2 Spike"
  shopOdds: [number, number, number, number, number]; // 1g..5g %
}

export interface SituationalAdvice {
  econ: EconCallout;
  topComps: CompRecommendation[];
  activeComp: CompRecommendation | null;
  slams: SlamSuggestion[];
  carouselPriority: { componentId: string; buildsCount: number }[];
  shopAdvice: ShopAdvice[];
  activeTraits: { traitId: string; count: number; activeTier: number; nextTier: number | null }[];
  unlockAlerts: { championId: string; shortRule: string; minLevel: number; ready: boolean }[];
}

export interface ScanDetectionResult {
  confidence: number;
  detectedComponents: string[];
  detectedShop: (string | null)[];
  detectedUnits: OwnedUnit[];
  stageGuess?: string;
  frameWidth: number;
  frameHeight: number;
  durationMs: number;
}

export interface MatchRoundSnapshot {
  stage: string;
  level: number;
  gold: number;
  hp: number;
  streak: number;
  boardCount: number;
  slammedItems: number;
  looseComponents: number;
  econCallout: string;
  recordedAt: string;
}

export type MatchGrade = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface MatchCoachingSummary {
  grade: MatchGrade;
  headline: string;
  scores: {
    econ: number; // 0..100
    items: number; // 0..100
    board: number; // 0..100
  };
  strengths: string[];
  improvements: string[];
}

export interface MatchRecord {
  id: string;
  playedAt: string;
  patch: string;
  placement: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  lpDelta: number;
  durationMin: number;
  finalStage: string;
  finalLevel: number;
  finalGold: number;
  finalHp: number;
  compId: string | null;
  compName: string;
  compTier: TierRank;
  compStyle: CompStyle;
  units: OwnedUnit[];
  looseComponents: string[];
  augments: string[];
  activeTraits: { traitId: string; count: number }[];
  rounds: MatchRoundSnapshot[];
  source: 'live-auto' | 'manual' | 'sample';
  summary: MatchCoachingSummary;
}

