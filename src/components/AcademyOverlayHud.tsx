import { useState, useMemo, useRef, useEffect } from 'react';
import {
  Pin,
  Minimize2,
  Maximize2,
  ScanEye,
  ArrowLeftRight,
  Lock,
  Unlock,
  Eye,
  PanelLeft,
  PanelRight,
  Search,
  Check,
  ExternalLink,
  Flag,
  X,
  Sparkles,
  Hammer,
  Trophy,
  Compass,
} from 'lucide-react';
import type {
  CompStyle,
  LiveGameState,
  MetaComp,
  SetSnapshot,
  SituationalAdvice,
  TftItem,
} from '../types/tft';
import { BASE_COMPONENTS, COMPONENT_SHORT, SHOP_ODDS_BY_LEVEL } from '../data/set19-rules';
import {
  computeItemTierMap,
  findCompsForAugment,
  findHoldersAndCompsForItem,
  getAugmentCoaching,
  getCompSplashUrl,
  getItemCoaching,
  inferAugmentRarity,
  isRankedEquipItem,
} from '../utils/v6Helpers';

type OverlayTab = 'plan' | 'items' | 'augs' | 'comps';

interface AcademyOverlayHudProps {
  snapshot: SetSnapshot;
  gameState: LiveGameState;
  advice: SituationalAdvice;
  onUpdateState: (updater: (prev: LiveGameState) => LiveGameState) => void;
  onOpenScanner: () => void;
  onFinishMatch: () => void;
  recordedStagesCount: number;
  mode: 'pc-overlay' | 'phone-overlay' | 'inline-preview';
  overlayHardLocked?: boolean;
  onExitInlinePreview?: () => void;
}

const CORE_8_COMPONENTS = BASE_COMPONENTS.filter(
  (id) => !id.includes('Spatula') && !id.includes('FryingPan')
);

const STAGE_CHIPS = ['2-1', '2-5', '3-2', '4-1', '4-2', '5-1'];
const COST_COLORS = ['#9ca3af', '#22c55e', '#38bdf8', '#c084fc', '#f59e0b'];
const OPACITY_STEPS = [
  { label: 'Solid', alpha: 0.96 },
  { label: 'Glass', alpha: 0.84 },
  { label: 'Ghost', alpha: 0.66 },
];

const AUGMENT_FALLBACK_ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='8' fill='%23130f22'/%3E%3Cpolygon points='20,7 31,13.5 31,26.5 20,33 9,26.5 9,13.5' fill='none' stroke='%23a78bfa' stroke-width='2.2'/%3E%3C/svg%3E";

const TANK_FLEX_ITEMS = new Set([
  'DA_SteadfastHeart',
  'DA_ProtectorsVow',
  'DA_Crownguard',
  'DA_Evenshroud',
  'DA_IonicSpark',
  'DA_SunfireCape',
  'DA_GargoyleStoneplate',
  'DA_WarmogsArmor',
  'DA_BrambleVest',
  'DA_DragonsClaw',
  'DA_AdaptiveHelm',
]);

function getStageReminder(stage: string, style: CompStyle, compName: string): { headline: string; detail: string } {
  const major = Number(stage.split('-')[0]) || 3;
  const isReroll = style === 'Lvl 5' || style === 'Lvl 6' || style === 'Lvl 7';
  const targetRollLvl = style === 'Lvl 5' ? 5 : style === 'Lvl 6' ? 6 : style === 'Lvl 7' ? 7 : 8;

  if (major <= 2) {
    return isReroll
      ? {
          headline: `Stage ${stage} · Econ & Hold Pairs`,
          detail: `Do NOT press F early. Collect ${compName} pairs and hit 50g for your Lvl ${targetRollLvl} slow-roll.`,
        }
      : {
          headline: `Stage ${stage} · Slam Tempo & Streak`,
          detail: `Level 4 @ 2-1, Level 5 @ 2-5. Slam flexible carry/tank items to protect HP into ${style}.`,
        };
  }
  if (major === 3) {
    return isReroll
      ? {
          headline: `Stage ${stage} · Slow Roll @ Lvl ${targetRollLvl}`,
          detail: `Stabilize at 3-2 (2★ frontline + carry), then slow-roll above 50g for ★★★ targets.`,
        }
      : {
          headline: `Stage ${stage} · Lvl 6 @ 3-2 · Hold 50g`,
          detail: `Level 6 on 3-2, keep an upgraded item holder, and preserve 50g economy for your 4-1/4-2 rolldown.`,
        };
  }
  if (major === 4) {
    return isReroll
      ? {
          headline: `Stage ${stage} · Finish ★★★ & Push Levels`,
          detail: `Send gold below 30g if 1–2 copies off 3★ carry; once hit, level up to cap final synergies.`,
        }
      : {
          headline: `Stage ${stage} · Lvl 8 @ 4-2 Rolldown`,
          detail: `Level 8 on 4-2 and roll to 20g until you hit your 2★ 4-cost carry + upgraded frontline tank.`,
        };
  }
  return {
    headline: `Stage ${stage} · Scout & Cap Board`,
    detail: `Mirror positioning away from enemy carries/CC and push Level 9 for 5-cost legendary cap.`,
  };
}

function loadCompNote(compId: string): string {
  try {
    return window.localStorage.getItem(`hexveil_note_${compId}`) ?? '';
  } catch {
    return '';
  }
}

function saveCompNote(compId: string, text: string) {
  try {
    window.localStorage.setItem(`hexveil_note_${compId}`, text);
  } catch {
    // Ignore restricted storage environments
  }
}

export function AcademyOverlayHud({
  snapshot,
  gameState,
  advice,
  onUpdateState,
  onOpenScanner,
  onFinishMatch,
  recordedStagesCount,
  mode,
  overlayHardLocked = false,
  onExitInlinePreview,
}: AcademyOverlayHudProps) {
  const [subTab, setSubTab] = useState<OverlayTab>('plan');
  const [collapsed, setCollapsed] = useState(false);
  const [dockSide, setDockSide] = useState<'right' | 'left'>('right');
  const [opacityIdx, setOpacityIdx] = useState(0);
  const [mirrored, setMirrored] = useState(false);
  const [showOddsBar, setShowOddsBar] = useState(true);
  const [spotlightUnitId, setSpotlightUnitId] = useState<string | null>(null);
  const [itemQuery, setItemQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [augQuery, setAugQuery] = useState('');
  const [augTierFilter, setAugTierFilter] = useState<'ALL' | 'S' | 'A' | 'B'>('ALL');
  const [compQuery, setCompQuery] = useState('');
  const [compFilter, setCompFilter] = useState<'ALL' | 'S' | 'REROLL' | 'FAST'>('ALL');
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragOriginRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const desktopBridge = (window as any).hexveilDesktop as
    | {
        setHardLock?: (locked: boolean) => void;
        hideOverlay?: () => void;
        showAcademy?: () => void;
      }
    | undefined;

  const activeComp: MetaComp = useMemo(() => {
    if (gameState.pinnedCompId) {
      const pinned = snapshot.comps.find((c) => c.id === gameState.pinnedCompId);
      if (pinned) return pinned;
    }
    return advice.activeComp?.comp ?? snapshot.comps[0];
  }, [gameState.pinnedCompId, advice.activeComp, snapshot.comps]);

  const [notesByComp, setNotesByComp] = useState<Record<string, string>>({});
  const noteText = notesByComp[activeComp.id] ?? loadCompNote(activeComp.id);

  // Sync native Android Top Ribbon mode toggle directly with collapsed 1-line pill
  useEffect(() => {
    const onRibbon = (e: Event) => {
      const detail = (e as CustomEvent<{ ribbon?: boolean }>).detail;
      if (typeof detail?.ribbon === 'boolean') {
        setCollapsed(detail.ribbon);
      }
    };
    window.addEventListener('hexveil:overlay-ribbon', onRibbon);
    return () => window.removeEventListener('hexveil:overlay-ribbon', onRibbon);
  }, []);

  // Smooth PC panel dragging
  useEffect(() => {
    if (mode !== 'pc-overlay') return;
    const onMove = (e: PointerEvent) => {
      const orig = dragOriginRef.current;
      if (!orig) return;
      const maxX = Math.max(8, window.innerWidth - 384);
      const maxY = Math.max(8, window.innerHeight - 140);
      setDragPos({
        x: Math.min(maxX, Math.max(8, orig.origX + (e.clientX - orig.startX))),
        y: Math.min(maxY, Math.max(8, orig.origY + (e.clientY - orig.startY))),
      });
    };
    const onUp = () => {
      dragOriginRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [mode]);

  const ownedStarMap = useMemo(() => {
    const map = new Map<string, 1 | 2 | 3>();
    for (const u of gameState.units) {
      const cur = map.get(u.championId) ?? 0;
      if (u.stars > cur) map.set(u.championId, u.stars);
    }
    return map;
  }, [gameState.units]);

  const benchCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cId of gameState.components) {
      counts[cId] = (counts[cId] ?? 0) + 1;
    }
    return counts;
  }, [gameState.components]);

  const buildByChamp = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const b of activeComp.builds) map.set(b.championId, b.items);
    return map;
  }, [activeComp]);

  const hexMap = useMemo(() => {
    const map = new Map<string, (typeof activeComp.hexBoard)[number]>();
    for (const p of activeComp.hexBoard) {
      const col = mirrored ? 6 - p.col : p.col;
      map.set(`${p.row}-${col}`, p);
    }
    return map;
  }, [activeComp.hexBoard, mirrored]);

  const itemTiers = useMemo(() => computeItemTierMap(snapshot.items), [snapshot.items]);

  const { readySlams, carouselTop } = useMemo(() => {
    const tankId =
      activeComp.hexBoard.find((h) => h.isTank)?.championId ??
      activeComp.builds.find((b) => snapshot.champions[b.championId]?.role === 'tank')?.championId ??
      activeComp.units[0];
    const carryId =
      activeComp.builds.find((b) => b.championId !== tankId)?.championId ?? activeComp.units[0];

    const ready: { item: TftItem; holderId: string; tag: 'BIS' | 'FLEX' }[] = [];
    const seen = new Set<string>();
    const missingCounts = new Map<string, number>();

    const canCraft = (r1: string, r2: string) =>
      r1 === r2 ? (benchCounts[r1] ?? 0) >= 2 : (benchCounts[r1] ?? 0) >= 1 && (benchCounts[r2] ?? 0) >= 1;

    for (const b of activeComp.builds) {
      for (const itemId of b.items) {
        const it = snapshot.items[itemId];
        if (!it?.recipe || it.recipe.length !== 2) continue;
        const [r1, r2] = it.recipe;
        if (canCraft(r1, r2)) {
          if (!seen.has(it.id)) {
            seen.add(it.id);
            ready.push({ item: it, holderId: b.championId, tag: 'BIS' });
          }
        } else {
          if ((benchCounts[r1] ?? 0) === 0) missingCounts.set(r1, (missingCounts.get(r1) ?? 0) + 1);
          if ((benchCounts[r2] ?? 0) === 0) missingCounts.set(r2, (missingCounts.get(r2) ?? 0) + 1);
        }
      }
    }

    for (const it of Object.values(snapshot.items)) {
      if (it.category !== 'craftable' || !it.recipe || it.recipe.length !== 2 || seen.has(it.id)) continue;
      if (canCraft(it.recipe[0], it.recipe[1])) {
        seen.add(it.id);
        ready.push({ item: it, holderId: TANK_FLEX_ITEMS.has(it.id) ? tankId : carryId, tag: 'FLEX' });
      }
    }

    const carousel = Array.from(missingCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([compId]) => compId);

    return { readySlams: ready.slice(0, 5), carouselTop: carousel };
  }, [activeComp, benchCounts, snapshot.items, snapshot.champions]);

  const searchedItems = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    const list = Object.values(snapshot.items).filter(isRankedEquipItem);
    const filtered = q
      ? list.filter((it) => it.name.toLowerCase().includes(q) || it.shortStat.toLowerCase().includes(q))
      : list;
    return filtered
      .sort((a, b) => (a.avgPlace ?? 4.5) - (b.avgPlace ?? 4.5))
      .slice(0, q ? 12 : 8);
  }, [snapshot.items, itemQuery]);

  const filteredAugs = useMemo(() => {
    const q = augQuery.trim().toLowerCase();
    return snapshot.augments
      .filter((a) => {
        if (augTierFilter !== 'ALL' && a.tier !== augTierFilter) return false;
        if (q && !a.name.toLowerCase().includes(q) && !a.styleTag.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, q ? 18 : 16);
  }, [snapshot.augments, augQuery, augTierFilter]);

  const filteredComps = useMemo(() => {
    const q = compQuery.trim().toLowerCase();
    const scoreById = new Map(advice.topComps.map((r) => [r.comp.id, r.matchScore]));
    return snapshot.comps
      .filter((c) => {
        if (compFilter === 'S' && c.tier !== 'S') return false;
        if (compFilter === 'REROLL' && !c.style.startsWith('Lvl')) return false;
        if (compFilter === 'FAST' && !c.style.startsWith('Fast')) return false;
        if (q) {
          const hitName = c.name.toLowerCase().includes(q);
          const hitUnit = c.units.some((uid) => snapshot.champions[uid]?.name.toLowerCase().includes(q));
          if (!hitName && !hitUnit) return false;
        }
        return true;
      })
      .map((c) => ({ comp: c, matchScore: scoreById.get(c.id) ?? 0 }));
  }, [snapshot.comps, snapshot.champions, advice.topComps, compQuery, compFilter]);

  const hitCount = activeComp.units.filter((u) => ownedStarMap.has(u)).length;
  const stageGuide = getStageReminder(gameState.stage, activeComp.style, activeComp.name);
  const splashUrl = getCompSplashUrl(activeComp, snapshot.champions);
  const currentOdds = SHOP_ODDS_BY_LEVEL[Math.max(2, Math.min(10, gameState.level))] ?? SHOP_ODDS_BY_LEVEL[8];
  const opacityPreset = OPACITY_STEPS[opacityIdx];

  const handleToggleUnit = (champId: string) => {
    onUpdateState((prev) => {
      const existing = prev.units.find((u) => u.championId === champId);
      if (!existing) {
        return {
          ...prev,
          units: [...prev.units, { championId: champId, stars: 1, location: 'board', items: [] }],
        };
      }
      if (existing.stars < 3) {
        const nextStar = (existing.stars + 1) as 2 | 3;
        return {
          ...prev,
          units: prev.units.map((u) => (u.championId === champId ? { ...u, stars: nextStar } : u)),
        };
      }
      return { ...prev, units: prev.units.filter((u) => u.championId !== champId) };
    });
  };

  const handleBenchTap = (compId: string, decrement = false) => {
    onUpdateState((prev) => {
      const count = prev.components.filter((c) => c === compId).length;
      if (decrement || count >= 2) {
        if (!decrement && count >= 2) {
          return { ...prev, components: prev.components.filter((c) => c !== compId) };
        }
        const next = [...prev.components];
        const idx = next.lastIndexOf(compId);
        if (idx >= 0) next.splice(idx, 1);
        return { ...prev, components: next };
      }
      return { ...prev, components: [...prev.components, compId] };
    });
  };

  const handleSlamItem = (item: TftItem, holderId: string) => {
    if (!item.recipe || item.recipe.length !== 2) return;
    const [r1, r2] = item.recipe;
    onUpdateState((prev) => {
      const nextComps = [...prev.components];
      for (const cid of [r1, r2]) {
        const idx = nextComps.indexOf(cid);
        if (idx >= 0) nextComps.splice(idx, 1);
      }
      const nextUnits = prev.units.map((u) => ({ ...u, items: [...u.items] }));
      const target = nextUnits.find((u) => u.championId === holderId && u.items.length < 3);
      if (target) {
        target.items.push(item.id);
        return { ...prev, components: nextComps, units: nextUnits };
      }
      return { ...prev, components: nextComps, completedItems: [...prev.completedItems, item.id] };
    });
  };

  const handlePinComp = (compId: string) => {
    onUpdateState((prev) => ({ ...prev, pinnedCompId: compId }));
    setSubTab('plan');
  };

  const handleStartDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (mode !== 'pc-overlay') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
  };

  const selectedItem = selectedItemId ? snapshot.items[selectedItemId] ?? null : null;
  const selectedItemInfo = selectedItem ? findHoldersAndCompsForItem(selectedItem, snapshot) : null;
  const selectedItemCoach = selectedItem ? getItemCoaching(selectedItem, snapshot) : null;
  const spotlightChamp = spotlightUnitId ? snapshot.champions[spotlightUnitId] : null;

  const rootClass = `ta-root ${
    mode === 'pc-overlay'
      ? 'is-pc-overlay'
      : mode === 'phone-overlay'
        ? 'is-phone-overlay'
        : 'is-inline-preview'
  }`;

  return (
    <div className={rootClass} style={{ ['--ta-alpha' as string]: opacityPreset.alpha }}>
      {/* Collapsed 1-Line Combat Bar / Top Ribbon */}
      {collapsed ? (
        <div className={`hv-hud-panel ta-pill dock-${dockSide}`} role="region" aria-label="Collapsed HEXVEIL Overlay">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <span className={`v6-tier sm ${activeComp.tier}`}>{activeComp.tier}</span>
            <span
              className="v6-disp"
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: '#fff',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: 112,
              }}
            >
              {activeComp.name}
            </span>
            <span className="ta-pill-units" aria-hidden="true">
              {activeComp.units.slice(0, 6).map((uid) => {
                const ch = snapshot.champions[uid];
                if (!ch) return null;
                return (
                  <img
                    key={uid}
                    src={ch.icon}
                    alt=""
                    className={ownedStarMap.has(uid) ? 'is-hit' : ''}
                  />
                );
              })}
            </span>
            <span className="v6-num" style={{ fontSize: 10.5, color: '#34d399', fontWeight: 700 }}>
              {hitCount}/{activeComp.units.length}
            </span>
            <span className="ta-patch">{gameState.stage}</span>
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <button type="button" className="ta-tool-btn is-scan" onClick={onOpenScanner} title="Scan TFT Board">
              <ScanEye size={12} />
            </button>
            <button
              type="button"
              className="ta-tool-btn"
              onClick={() => setCollapsed(false)}
              title="Expand Overlay"
              aria-label="Expand Overlay"
            >
              <Maximize2 size={13} />
            </button>
          </div>
        </div>
      ) : (
        <aside
          ref={panelRef}
          className={`hv-hud-panel ta-panel dock-${dockSide} ${dragPos ? 'is-dragged' : ''} ${
            overlayHardLocked ? 'is-click-locked' : ''
          }`}
          style={dragPos && mode === 'pc-overlay' ? { left: dragPos.x, top: dragPos.y } : undefined}
          aria-label="HEXVEIL TFTAcademy-style In-Game Overlay"
        >
          {/* Slim Draggable Overlay Header */}
          <header
            className={`ta-head ${mode === 'pc-overlay' ? 'is-draggable' : ''}`}
            onPointerDown={handleStartDrag}
          >
            <div className="ta-brand">
              <img src="./hexveil-logo.jpg" alt="HEXVEIL" />
              <span className="ta-brand-title">HEXVEIL</span>
              <span className="ta-patch">{snapshot.patch}</span>
            </div>

            <div className="ta-head-tools">
              <button
                type="button"
                className="ta-tool-btn is-scan"
                onClick={onOpenScanner}
                title="Scan live TFT screen"
              >
                <ScanEye size={12} />
                <span>Scan</span>
              </button>

              {mode === 'pc-overlay' && (
                <>
                  <button
                    type="button"
                    className="ta-tool-btn"
                    onClick={() => {
                      setDragPos(null);
                      setDockSide((s) => (s === 'right' ? 'left' : 'right'));
                    }}
                    title={`Dock ${dockSide === 'right' ? 'Left' : 'Right'}`}
                    aria-label="Switch dock side"
                  >
                    {dockSide === 'right' ? <PanelLeft size={13} /> : <PanelRight size={13} />}
                  </button>

                  <button
                    type="button"
                    className="ta-tool-btn"
                    onClick={() => setOpacityIdx((i) => (i + 1) % OPACITY_STEPS.length)}
                    title={`Glass Opacity: ${opacityPreset.label}`}
                    aria-label="Cycle overlay transparency"
                  >
                    <Eye size={13} />
                  </button>

                  {desktopBridge?.setHardLock && (
                    <button
                      type="button"
                      className={`ta-tool-btn ${overlayHardLocked ? 'is-active' : ''}`}
                      onClick={() => desktopBridge.setHardLock?.(!overlayHardLocked)}
                      title="Click-Through Lock (Ctrl+Shift+L)"
                      aria-label="Toggle click-through lock"
                    >
                      {overlayHardLocked ? <Lock size={13} /> : <Unlock size={13} />}
                    </button>
                  )}

                  {desktopBridge?.showAcademy && (
                    <button
                      type="button"
                      className="ta-tool-btn"
                      onClick={() => desktopBridge.showAcademy?.()}
                      title="Open Full Companion Window"
                      aria-label="Open Full Companion"
                    >
                      <ExternalLink size={12} />
                    </button>
                  )}
                </>
              )}

              {mode === 'inline-preview' && onExitInlinePreview && (
                <button
                  type="button"
                  className="ta-tool-btn"
                  onClick={onExitInlinePreview}
                  title="Back to Full Live Match View"
                >
                  <X size={13} />
                  <span>Full</span>
                </button>
              )}

              <button
                type="button"
                className="ta-tool-btn"
                onClick={() => setCollapsed(true)}
                title="Collapse to 1-line bar"
                aria-label="Collapse overlay"
              >
                <Minimize2 size={13} />
              </button>

              {mode === 'pc-overlay' && desktopBridge?.hideOverlay && (
                <button
                  type="button"
                  className="ta-tool-btn"
                  onClick={() => desktopBridge.hideOverlay?.()}
                  title="Hide Overlay (Ctrl+Shift+O)"
                  aria-label="Hide overlay"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </header>

          {/* 4 Signature TFTAcademy Sub-Tabs */}
          <nav className="ta-tabs" role="tablist" aria-label="Overlay sections">
            <button
              type="button"
              role="tab"
              className="ta-tab"
              aria-selected={subTab === 'plan'}
              onClick={() => setSubTab('plan')}
            >
              <Compass size={13} />
              <span>Plan</span>
            </button>
            <button
              type="button"
              role="tab"
              className="ta-tab"
              aria-selected={subTab === 'items'}
              onClick={() => setSubTab('items')}
            >
              <Hammer size={13} />
              <span>Items</span>
            </button>
            <button
              type="button"
              role="tab"
              className="ta-tab"
              aria-selected={subTab === 'augs'}
              onClick={() => setSubTab('augs')}
            >
              <Sparkles size={13} />
              <span>Augs</span>
            </button>
            <button
              type="button"
              role="tab"
              className="ta-tab"
              aria-selected={subTab === 'comps'}
              onClick={() => setSubTab('comps')}
            >
              <Trophy size={13} />
              <span>Comps</span>
            </button>
          </nav>

          {/* Main Scrollable Content */}
          <div className="ta-body">
            {/* ═══ TAB 1: PLAN (Pinned Comp + Stage Guide + Unit Checklist + Hex Grid + Notes) ═══ */}
            {subTab === 'plan' && (
              <>
                <div className="ta-comp-card">
                  <div className="ta-comp-splash" style={{ backgroundImage: `url('${splashUrl}')` }} />
                  <div className="ta-comp-fg">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span className={`v6-tier sm ${activeComp.tier}`}>{activeComp.tier}</span>
                        <h2 className="ta-comp-title">{activeComp.name}</h2>
                      </div>
                      <div className="ta-comp-meta">
                        <span>{activeComp.style}</span>
                        <span>·</span>
                        <span className="v6-num" style={{ color: '#34d399', fontWeight: 700 }}>
                          {activeComp.avgPlace.toFixed(2)} AVG
                        </span>
                        <span>·</span>
                        <span className="v6-num" style={{ color: '#e2e8f0', fontWeight: 700 }}>
                          {hitCount}/{activeComp.units.length} hit
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ta-pin-btn"
                      onClick={() => setSubTab('comps')}
                      title="Switch pinned comp"
                    >
                      Swap
                    </button>
                  </div>
                </div>

                {/* Stage-by-Stage Leveling & Roll Reminder */}
                <div className="ta-stage-box">
                  <div className="ta-stage-pills" role="group" aria-label="Current stage">
                    {STAGE_CHIPS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        className="ta-stage-pill"
                        aria-pressed={gameState.stage === st}
                        onClick={() => {
                          const lvlByStage: Record<string, number> = {
                            '2-1': 4,
                            '2-5': 5,
                            '3-2': 6,
                            '4-1': 7,
                            '4-2': 8,
                            '5-1': 9,
                          };
                          onUpdateState((prev) => ({
                            ...prev,
                            stage: st,
                            level: lvlByStage[st] ?? prev.level,
                          }));
                        }}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <div className="ta-stage-tip">
                    <strong>{stageGuide.headline}:</strong> {stageGuide.detail}
                  </div>
                </div>

                {/* Interactive Team Planner Checklist */}
                <div>
                  <div className="ta-sec-head" style={{ marginBottom: 6 }}>
                    <span className="ta-eyebrow">Team Planner · Tap Unit to Mark Hit</span>
                    <span className="v6-num" style={{ fontSize: 10.5, color: '#34d399' }}>
                      {hitCount}/{activeComp.units.length}
                    </span>
                  </div>
                  <div className="ta-roster-grid">
                    {activeComp.units.map((uid) => {
                      const ch = snapshot.champions[uid];
                      if (!ch) return null;
                      const stars = ownedStarMap.get(uid) ?? 0;
                      const is3Target = activeComp.threeStarTargets.includes(uid);
                      const items = buildByChamp.get(uid) ?? [];
                      const costColor = COST_COLORS[Math.min(4, Math.max(0, (ch.cost || 1) - 1))];
                      return (
                        <button
                          key={uid}
                          type="button"
                          className="ta-unit-btn"
                          onClick={() => {
                            handleToggleUnit(uid);
                            setSpotlightUnitId(uid);
                          }}
                          title={`${ch.name} (${ch.cost}g) · Tap to cycle Owned 1★→2★→3★`}
                        >
                          <span className="ta-unit-stars">{is3Target ? '★★★' : ''}</span>
                          <span
                            className={`ta-unit-frame ${stars > 0 ? 'is-owned' : 'is-unowned'}`}
                            style={{ borderColor: costColor }}
                          >
                            <img src={ch.icon} alt={ch.name} />
                            {stars > 0 && <span className="ta-unit-check">{stars}★</span>}
                          </span>
                          <span className="ta-unit-items">
                            {items.slice(0, 3).map((iid, idx) => {
                              const it = snapshot.items[iid];
                              return it ? <img key={`${iid}-${idx}`} src={it.icon} alt={it.name} /> : null;
                            })}
                          </span>
                          <span className="ta-unit-name">{ch.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Unit Quick Item Recipe Bar */}
                {spotlightChamp && (buildByChamp.get(spotlightChamp.id)?.length ?? 0) > 0 && (
                  <div className="ta-list-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#fff' }}>{spotlightChamp.name} BiS:</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {(buildByChamp.get(spotlightChamp.id) ?? []).slice(0, 3).map((iid) => {
                        const it = snapshot.items[iid];
                        if (!it) return null;
                        return (
                          <button
                            key={iid}
                            type="button"
                            className="v6-recipe-inline"
                            style={{ border: 'none', color: '#e2e8f0', fontSize: 11, cursor: 'pointer' }}
                            onClick={() => {
                              setSelectedItemId(iid);
                              setSubTab('items');
                            }}
                          >
                            <img className="main" src={it.icon} alt={it.name} />
                            {it.recipe?.length === 2 && (
                              <>
                                <img className="sub" src={snapshot.items[it.recipe[0]]?.icon} alt="" />
                                <img className="sub" src={snapshot.items[it.recipe[1]]?.icon} alt="" />
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Compact 4×7 Hex Positioning Grid */}
                <div>
                  <div className="ta-sec-head" style={{ marginBottom: 6 }}>
                    <span className="ta-eyebrow">Board Positioning</span>
                    <button
                      type="button"
                      className="ta-tool-btn"
                      onClick={() => setMirrored((m) => !m)}
                      title="Mirror left/right positioning"
                    >
                      <ArrowLeftRight size={11} />
                      <span>{mirrored ? 'Mirrored' : 'Mirror'}</span>
                    </button>
                  </div>
                  <div className="ta-hex-wrap" role="grid" aria-label="Recommended positioning">
                    {[0, 1, 2, 3].map((row) => (
                      <div key={row} className={`ta-hex-row ${row % 2 === 1 ? 'is-odd' : ''}`}>
                        {[0, 1, 2, 3, 4, 5, 6].map((col) => {
                          const p = hexMap.get(`${row}-${col}`);
                          const ch = p ? snapshot.champions[p.championId] : null;
                          const owned = Boolean(ch && ownedStarMap.has(ch.id));
                          const cls = [
                            'ta-hex-cell',
                            ch ? 'is-filled' : '',
                            p?.isCarry ? 'is-carry' : p?.isTank ? 'is-tank' : '',
                            owned ? 'is-owned' : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          return (
                            <button
                              key={col}
                              type="button"
                              className={cls}
                              disabled={!ch}
                              onClick={() => ch && setSpotlightUnitId(ch.id)}
                              title={ch ? `${ch.name}${p?.isCarry ? ' (Carry)' : p?.isTank ? ' (Tank)' : ''}` : undefined}
                            >
                              {ch && <img src={ch.icon} alt={ch.name} />}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Core Traits */}
                <div className="ta-traits">
                  {activeComp.coreTraits.slice(0, 6).map((t) => {
                    const tr = snapshot.traits[t.traitId];
                    if (!tr) return null;
                    return (
                      <span key={t.traitId} className="ta-trait-chip">
                        <strong style={{ color: 'var(--v6-accent-text)' }}>{t.count}</strong> {tr.name}
                      </span>
                    );
                  })}
                </div>

                {/* Personal Round Reminder Note (TFTAcademy Notes) */}
                <div>
                  <span className="ta-eyebrow" style={{ display: 'block', marginBottom: 4 }}>
                    Round Note
                  </span>
                  <input
                    type="text"
                    className="ta-note-input"
                    value={noteText}
                    placeholder="e.g. Scout Qiyana corner @ 4-2, slam Evenshroud early..."
                    onChange={(e) => {
                      const val = e.target.value;
                      setNotesByComp((prev) => ({ ...prev, [activeComp.id]: val }));
                      saveCompNote(activeComp.id, val);
                    }}
                  />
                </div>
              </>
            )}

            {/* ═══ TAB 2: ITEMS (Component Tap Strip + Ready Slams + Quick Lookup) ═══ */}
            {subTab === 'items' && (
              <>
                <div>
                  <div className="ta-sec-head" style={{ marginBottom: 6 }}>
                    <span className="ta-eyebrow">Tap Your Components ({gameState.components.length})</span>
                    {gameState.components.length > 0 && (
                      <button
                        type="button"
                        className="ta-tool-btn"
                        onClick={() => onUpdateState((prev) => ({ ...prev, components: [] }))}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="ta-comp-bench">
                    {CORE_8_COMPONENTS.map((cid) => {
                      const it = snapshot.items[cid];
                      const qty = benchCounts[cid] ?? 0;
                      return (
                        <button
                          key={cid}
                          type="button"
                          className={`ta-bench-btn ${qty > 0 ? 'has-qty' : ''}`}
                          onClick={() => handleBenchTap(cid, false)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            handleBenchTap(cid, true);
                          }}
                          title={`${COMPONENT_SHORT[cid] ?? it?.name} · Tap to add (Right-click to remove)`}
                        >
                          <img src={it?.icon} alt={COMPONENT_SHORT[cid] ?? cid} />
                          {qty > 0 && <span className="ta-bench-qty">{qty}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Slam Now Recommendations */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="ta-sec-head">
                    <span className="ta-eyebrow">Slam Now for {activeComp.name}</span>
                    {carouselTop.length > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, color: 'var(--v6-muted)' }}>
                        Carousel:
                        {carouselTop.map((cid) => (
                          <img
                            key={cid}
                            src={snapshot.items[cid]?.icon}
                            alt={COMPONENT_SHORT[cid]}
                            title={`Grab ${COMPONENT_SHORT[cid]} on Carousel`}
                            style={{ width: 16, height: 16, borderRadius: 3 }}
                          />
                        ))}
                      </span>
                    )}
                  </div>

                  {readySlams.length === 0 ? (
                    <div className="ta-list-row" style={{ color: 'var(--v6-muted)', fontSize: 12 }}>
                      Tap 2+ components above to see instant BiS &amp; flex slams.
                    </div>
                  ) : (
                    readySlams.map(({ item, holderId, tag }) => {
                      const holder = snapshot.champions[holderId];
                      return (
                        <div key={item.id} className="ta-list-row is-ready">
                          <button
                            type="button"
                            onClick={() => setSelectedItemId(item.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              border: 'none',
                              background: 'transparent',
                              color: 'inherit',
                              textAlign: 'left',
                              padding: 0,
                              cursor: 'pointer',
                              minWidth: 0,
                              flex: 1,
                            }}
                          >
                            <img src={item.icon} alt={item.name} style={{ width: 30, height: 30, borderRadius: 6 }} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>{item.name}</span>
                                <span className={`ta-tag ${tag === 'BIS' ? 'bis' : 'flex'}`}>{tag}</span>
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--v6-muted)' }}>
                                Best on {holder?.name ?? 'Carry'}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            className="ta-pin-btn"
                            onClick={() => handleSlamItem(item, holderId)}
                          >
                            Slam
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Selected Item Coaching Card */}
                {selectedItem && selectedItemInfo && selectedItemCoach && (
                  <div className="ta-aug-card" style={{ borderColor: 'var(--v6-accent)' }}>
                    <div className="ta-aug-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <img src={selectedItem.icon} alt={selectedItem.name} style={{ width: 30, height: 30, borderRadius: 6 }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{selectedItem.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--v6-muted)' }}>{selectedItemCoach.roleFit}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="ta-tool-btn"
                        onClick={() => setSelectedItemId(null)}
                        aria-label="Close item details"
                      >
                        <X size={13} />
                      </button>
                    </div>
                    <div className="v6-coach-line" style={{ fontSize: 11.5 }}>
                      {selectedItemCoach.whenToSlam}
                    </div>
                    {selectedItemInfo.holders.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="ta-eyebrow">Best On:</span>
                        {selectedItemInfo.holders.slice(0, 4).map(({ champion, comp }) => (
                          <button
                            key={champion.id}
                            type="button"
                            onClick={() => handlePinComp(comp.id)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              border: 'none',
                              background: 'rgba(255,255,255,0.05)',
                              color: '#e2e8f0',
                              borderRadius: 6,
                              padding: '2px 6px 2px 3px',
                              fontSize: 11,
                              cursor: 'pointer',
                            }}
                            title={`Pin ${comp.name}`}
                          >
                            <img src={champion.icon} alt="" style={{ width: 18, height: 18, borderRadius: 4 }} />
                            <span>{champion.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Quick Item Search (All 135 Items) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span className="ta-eyebrow">Quick Item Tier Lookup</span>
                  <div className="ta-search">
                    <Search size={13} style={{ color: 'var(--v6-muted)' }} />
                    <input
                      type="search"
                      value={itemQuery}
                      onChange={(e) => setItemQuery(e.target.value)}
                      placeholder="Search any item, radiant, artifact..."
                      aria-label="Search overlay items"
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {searchedItems.map((it) => {
                      const t = itemTiers[it.id] ?? 'B';
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className="ta-list-row"
                          style={{ width: '100%', cursor: 'pointer', textAlign: 'left', color: 'inherit' }}
                          onClick={() => setSelectedItemId(it.id)}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span className={`v6-tier sm ${t}`}>{t}</span>
                            <img src={it.icon} alt={it.name} style={{ width: 26, height: 26, borderRadius: 5 }} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>{it.name}</div>
                              <div style={{ fontSize: 10.5, color: 'var(--v6-muted)' }}>{it.shortStat}</div>
                            </div>
                          </div>
                          {typeof it.avgPlace === 'number' && (
                            <span className="v6-num" style={{ fontSize: 11.5, fontWeight: 700, color: t === 'S' ? '#34d399' : '#cbd5e1' }}>
                              {it.avgPlace.toFixed(2)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* ═══ TAB 3: AUGS (TFTAcademy Augment Checker + 1-Click Pin Matching Comp) ═══ */}
            {subTab === 'augs' && (
              <>
                <div className="ta-search">
                  <Search size={13} style={{ color: 'var(--v6-muted)' }} />
                  <input
                    type="search"
                    value={augQuery}
                    onChange={(e) => setAugQuery(e.target.value)}
                    placeholder="Type an augment offered on screen..."
                    aria-label="Search overlay augments"
                  />
                </div>

                <div className="ta-stage-pills">
                  {(['ALL', 'S', 'A', 'B'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className="ta-stage-pill"
                      aria-pressed={augTierFilter === t}
                      onClick={() => setAugTierFilter(t)}
                    >
                      {t === 'ALL' ? 'All Tiers' : `${t}-Tier`}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {filteredAugs.map((aug) => {
                    const rarity = inferAugmentRarity(aug);
                    const coach = getAugmentCoaching(aug, snapshot);
                    const bestComp = findCompsForAugment(aug, snapshot)[0];
                    return (
                      <div key={aug.id} className="ta-aug-card">
                        <div className="ta-aug-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <img
                              src={aug.icon}
                              alt={aug.name}
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = AUGMENT_FALLBACK_ICON;
                              }}
                              style={{ width: 28, height: 28, borderRadius: 6, background: '#0b0916', flexShrink: 0 }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                <span className={`v6-tier sm ${aug.tier}`}>{aug.tier}</span>
                                <span
                                  style={{
                                    fontSize: 12.5,
                                    fontWeight: 700,
                                    color: '#fff',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {aug.name}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10.5, color: 'var(--v6-muted)', marginTop: 2 }}>
                                <span className={`v6-rarity-dot ${rarity}`} />
                                <span>{rarity}</span>
                                <span>·</span>
                                <span>Best {coach.bestStages.join(' / ')}</span>
                              </div>
                            </div>
                          </div>

                          {bestComp && (
                            <button
                              type="button"
                              className={`ta-pin-btn ${activeComp.id === bestComp.id ? 'is-pinned' : ''}`}
                              onClick={() => handlePinComp(bestComp.id)}
                              title={`Pin ${bestComp.name} to Overlay`}
                            >
                              {activeComp.id === bestComp.id ? <Check size={11} /> : <Pin size={11} />}
                              <span>Pin</span>
                            </button>
                          )}
                        </div>

                        <div className="v6-coach-line" style={{ fontSize: 11.5 }}>
                          {coach.pickWhen[0]}
                        </div>
                        <div className="v6-coach-line fix" style={{ fontSize: 11, color: '#fde68a' }}>
                          Skip: {coach.skipIf}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* ═══ TAB 4: COMPS (Quick Meta Tier List & Mid-Game Pin Switcher) ═══ */}
            {subTab === 'comps' && (
              <>
                <div className="ta-search">
                  <Search size={13} style={{ color: 'var(--v6-muted)' }} />
                  <input
                    type="search"
                    value={compQuery}
                    onChange={(e) => setCompQuery(e.target.value)}
                    placeholder="Filter comp or champion..."
                    aria-label="Filter overlay comps"
                  />
                </div>

                <div className="ta-stage-pills">
                  {(
                    [
                      ['ALL', 'All'],
                      ['S', 'S-Tier'],
                      ['REROLL', 'Reroll'],
                      ['FAST', 'Fast 8/9'],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      className="ta-stage-pill"
                      aria-pressed={compFilter === id}
                      onClick={() => setCompFilter(id)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {filteredComps.map(({ comp, matchScore }) => {
                    const isPinned = activeComp.id === comp.id;
                    return (
                      <div key={comp.id} className="ta-aug-card" style={isPinned ? { borderColor: '#34d399' } : undefined}>
                        <div className="ta-aug-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                            <span className={`v6-tier sm ${comp.tier}`}>{comp.tier}</span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>{comp.name}</div>
                              <div style={{ fontSize: 10.5, color: 'var(--v6-muted)' }}>
                                {comp.style} ·{' '}
                                <span className="v6-num" style={{ color: '#34d399', fontWeight: 700 }}>
                                  {comp.avgPlace.toFixed(2)}
                                </span>
                                {matchScore >= 35 && ` · ${matchScore}% fit`}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`ta-pin-btn ${isPinned ? 'is-pinned' : ''}`}
                            onClick={() => handlePinComp(comp.id)}
                          >
                            {isPinned ? <Check size={11} /> : <Pin size={11} />}
                            <span>{isPinned ? 'Pinned' : 'Pin'}</span>
                          </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, overflowX: 'auto' }}>
                          {comp.units.slice(0, 8).map((uid) => {
                            const ch = snapshot.champions[uid];
                            if (!ch) return null;
                            const costColor = COST_COLORS[Math.min(4, Math.max(0, (ch.cost || 1) - 1))];
                            return (
                              <img
                                key={uid}
                                src={ch.icon}
                                alt={ch.name}
                                title={ch.name}
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 6,
                                  border: `1.5px solid ${costColor}`,
                                  flexShrink: 0,
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Slim Bottom Footer Bar */}
          <footer className="ta-foot">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>Lvl {gameState.level}</span>
              <span>·</span>
              <span style={{ color: '#e2e8f0' }}>{advice.econ.action}</span>
            </div>
            <button
              type="button"
              className="ta-tool-btn"
              onClick={onFinishMatch}
              title={`Save match & generate post-game report (${recordedStagesCount} stages tracked)`}
            >
              <Flag size={11} />
              <span>Report</span>
            </button>
          </footer>
        </aside>
      )}

      {/* Optional PC Bottom-Left Floating Shop Odds Dock */}
      {mode === 'pc-overlay' && showOddsBar && !collapsed && (
        <div className="hv-hud-panel ta-odds-dock" role="region" aria-label="Shop rolling odds">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <button
              type="button"
              className="ta-lvl-step"
              onClick={() => onUpdateState((p) => ({ ...p, level: Math.max(2, p.level - 1) }))}
              aria-label="Decrease level"
            >
              −
            </button>
            <strong className="v6-num" style={{ color: '#fff', minWidth: 36, textAlign: 'center' }}>
              Lvl {gameState.level}
            </strong>
            <button
              type="button"
              className="ta-lvl-step"
              onClick={() => onUpdateState((p) => ({ ...p, level: Math.min(10, p.level + 1) }))}
              aria-label="Increase level"
            >
              +
            </button>
          </div>
          <div className="ta-odds-strip">
            {currentOdds.map((pct, i) => (
              <span key={i} style={{ color: COST_COLORS[i] }}>
                {pct}%
              </span>
            ))}
          </div>
          <button
            type="button"
            className="ta-tool-btn"
            onClick={() => setShowOddsBar(false)}
            aria-label="Hide shop odds bar"
            title="Hide shop odds"
          >
            <X size={11} />
          </button>
        </div>
      )}
    </div>
  );
}
