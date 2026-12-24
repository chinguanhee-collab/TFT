import { useState, useMemo, useRef, useEffect } from 'react';
import {
  Sparkles,
  Pin,
  PinOff,
  Lock,
  Unlock,
  Minimize2,
  Maximize2,
  RefreshCw,
  Plus,
  X,
  AlertTriangle,
  Zap,
  CheckCircle2,
  ScanEye,
  Compass,
  Coins,
  Heart,
  Flame,
  Shield,
  Flag,
} from 'lucide-react';
import type { LiveGameState, SetSnapshot, SituationalAdvice, OwnedUnit } from '../types/tft';
import { BASE_COMPONENTS, COMPONENT_SHORT, MATCH_SCENARIOS, SHOP_ODDS_BY_LEVEL } from '../data/set19-rules';
import { ChampIcon } from './ChampIcon';
import { ItemIcon } from './ItemIcon';
import { HexBoard } from './HexBoard';

interface LiveOverlayHudProps {
  snapshot: SetSnapshot;
  gameState: LiveGameState;
  advice: SituationalAdvice;
  onUpdateState: (updater: (prev: LiveGameState) => LiveGameState) => void;
  onOpenScanner: () => void;
  onFinishMatch: () => void;
  recordedStagesCount: number;
  activeStream: MediaStream | null;
  onStopStream: () => void;
  isElectronOverlay?: boolean;
  overlayHardLocked?: boolean;
}

const STAGES = ['2-1', '2-5', '3-1', '3-2', '3-5', '4-1', '4-2', '4-5', '5-1', '5-2', '5-5', '6-1'];

const COST_COLORS = ['var(--cost-1)', 'var(--cost-2)', 'var(--cost-3)', 'var(--cost-4)', 'var(--cost-5)'];

function rollRandomShop(level: number, snapshot: SetSnapshot): (string | null)[] {
  const odds = SHOP_ODDS_BY_LEVEL[Math.max(2, Math.min(11, level))] ?? SHOP_ODDS_BY_LEVEL[8];
  const byCost: Record<number, string[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  for (const c of Object.values(snapshot.champions)) {
    if (c.cost >= 1 && c.cost <= 5) byCost[c.cost].push(c.id);
  }
  return Array.from({ length: 5 }, () => {
    const roll = Math.random() * 100;
    let acc = 0;
    let chosenCost = 1;
    for (let i = 0; i < 5; i++) {
      acc += odds[i];
      if (roll <= acc) {
        chosenCost = i + 1;
        break;
      }
    }
    const pool = byCost[chosenCost];
    return pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : null;
  });
}

export function LiveOverlayHud({
  snapshot,
  gameState,
  advice,
  onUpdateState,
  onOpenScanner,
  onFinishMatch,
  recordedStagesCount,
  activeStream,
  onStopStream,
  isElectronOverlay = false,
  overlayHardLocked = false,
}: LiveOverlayHudProps) {
  const [compact, setCompact] = useState(false);
  const [clickLocked, setClickLocked] = useState(false);
  const [showBottomDrawer, setShowBottomDrawer] = useState(!isElectronOverlay);
  const [hudOpacity, setHudOpacity] = useState(0.9);
  const [showChampPicker, setShowChampPicker] = useState(false);
  const [showCompPicker, setShowCompPicker] = useState(false);
  const [pickerCost, setPickerCost] = useState<number>(0);
  const [champSearch, setChampSearch] = useState('');
  const [activeScenarioId, setActiveScenarioId] = useState<string>(MATCH_SCENARIOS[0].id);
  const videoRef = useRef<HTMLVideoElement>(null);

  const desktopBridge = (window as any).hexveilDesktop as
    | {
        setHardLock?: (locked: boolean) => void;
        hideOverlay?: () => void;
        showAcademy?: () => void;
      }
    | undefined;

  const effectiveClickLocked = desktopBridge ? overlayHardLocked : clickLocked;

  const handleToggleLock = () => {
    if (desktopBridge?.setHardLock) {
      desktopBridge.setHardLock(!overlayHardLocked);
    } else {
      setClickLocked((v) => !v);
    }
  };

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = activeStream;
    }
  }, [activeStream]);

  const ownedChampionIds = useMemo(
    () => new Set(gameState.units.map((u) => u.championId)),
    [gameState.units]
  );

  const activeComp = advice.activeComp;
  const activeCompUnits = activeComp?.comp.units ?? [];

  const filteredChamps = useMemo(() => {
    const q = champSearch.trim().toLowerCase();
    return Object.values(snapshot.champions)
      .filter((c) => {
        if (pickerCost !== 0 && c.cost !== pickerCost) return false;
        if (q && !c.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  }, [snapshot.champions, pickerCost, champSearch]);

  const handleLoadScenario = (scenarioId: string) => {
    const found = MATCH_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) return;
    setActiveScenarioId(scenarioId);
    onUpdateState(() => ({
      ...found.state,
      lastScanAt: new Date().toISOString(),
    }));
  };

  const handleBuyShopSlot = (slotIndex: number) => {
    const champId = gameState.shop[slotIndex];
    if (!champId) return;
    const champ = snapshot.champions[champId];
    if (!champ || gameState.gold < champ.cost) return;

    onUpdateState((prev) => {
      const nextShop = [...prev.shop];
      nextShop[slotIndex] = null;

      // Auto-merge 3x 1-star into 2-star, or 3x 2-star into 3-star
      const nextUnits: OwnedUnit[] = [...prev.units];
      const oneStars = nextUnits.filter((u) => u.championId === champId && u.stars === 1);
      if (oneStars.length >= 2) {
        let removed = 0;
        const mergedItems: string[] = [];
        const filtered = nextUnits.filter((u) => {
          if (u.championId === champId && u.stars === 1 && removed < 2) {
            removed++;
            mergedItems.push(...u.items);
            return false;
          }
          return true;
        });
        const twoStars = filtered.filter((u) => u.championId === champId && u.stars === 2);
        if (twoStars.length >= 2) {
          let rem2 = 0;
          const finalUnits = filtered.filter((u) => {
            if (u.championId === champId && u.stars === 2 && rem2 < 2) {
              rem2++;
              mergedItems.push(...u.items);
              return false;
            }
            return true;
          });
          finalUnits.push({
            championId: champId,
            stars: 3,
            location: 'board',
            items: mergedItems.slice(0, 3),
          });
          return { ...prev, gold: prev.gold - champ.cost, shop: nextShop, units: finalUnits };
        }
        filtered.push({
          championId: champId,
          stars: 2,
          location: 'board',
          items: mergedItems.slice(0, 3),
        });
        return { ...prev, gold: prev.gold - champ.cost, shop: nextShop, units: filtered };
      }

      const boardCount = nextUnits.filter((u) => u.location === 'board').length;
      nextUnits.push({
        championId: champId,
        stars: 1,
        location: boardCount < prev.level ? 'board' : 'bench',
        items: [],
      });
      return { ...prev, gold: prev.gold - champ.cost, shop: nextShop, units: nextUnits };
    });
  };

  const handleRerollShop = () => {
    if (gameState.gold < 2) return;
    onUpdateState((prev) => ({
      ...prev,
      gold: Math.max(0, prev.gold - 2),
      shop: rollRandomShop(prev.level, snapshot),
    }));
  };

  const handleSlamItem = (itemId: string, compPair: [string, string], targetChampId: string | null) => {
    onUpdateState((prev) => {
      const nextComps = [...prev.components];
      for (const cId of compPair) {
        const idx = nextComps.indexOf(cId);
        if (idx !== -1) nextComps.splice(idx, 1);
      }

      const nextUnits = prev.units.map((u) => ({ ...u, items: [...u.items] }));
      const target = targetChampId
        ? nextUnits.find((u) => u.championId === targetChampId && u.items.length < 3)
        : nextUnits.find((u) => u.location === 'board' && u.items.length < 3);

      if (target) {
        target.items.push(itemId);
        return { ...prev, components: nextComps, units: nextUnits };
      }
      return { ...prev, components: nextComps, completedItems: [...prev.completedItems, itemId] };
    });
  };

  const handleCycleUnitStar = (index: number) => {
    onUpdateState((prev) => {
      const nextUnits = prev.units.map((u, idx) => {
        if (idx !== index) return u;
        const nextStar: 1 | 2 | 3 = u.stars === 1 ? 2 : u.stars === 2 ? 3 : 1;
        return { ...u, stars: nextStar };
      });
      return { ...prev, units: nextUnits };
    });
  };

  const handleRemoveUnit = (index: number) => {
    onUpdateState((prev) => ({
      ...prev,
      units: prev.units.filter((_, idx) => idx !== index),
    }));
  };

  const handleAddUnit = (championId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      detectionSource: 'manual',
      units: [
        ...prev.units,
        {
          championId,
          stars: 1,
          location: prev.units.filter((u) => u.location === 'board').length < prev.level ? 'board' : 'bench',
          items: [],
        },
      ],
    }));
    setShowChampPicker(false);
    setChampSearch('');
  };

  const handleAddComponent = (compId: string) => {
    onUpdateState((prev) => ({
      ...prev,
      detectionSource: 'manual',
      components: [...prev.components, compId],
    }));
  };

  const handleRemoveComponent = (idx: number) => {
    onUpdateState((prev) => ({
      ...prev,
      components: prev.components.filter((_, i) => i !== idx),
    }));
  };

  const stepStage = (delta: number) => {
    const idx = STAGES.indexOf(gameState.stage);
    const nextIdx = Math.max(0, Math.min(STAGES.length - 1, (idx === -1 ? 3 : idx) + delta));
    onUpdateState((prev) => ({ ...prev, stage: STAGES[nextIdx] }));
  };

  return (
    <div style={{ '--hud-opacity': hudOpacity } as React.CSSProperties}>
      {/* Scenario & Overlay Control Strip (hidden when Electron native click-through overlay is active) */}
      {!isElectronOverlay && (
        <div className="hv-overlay-toolbar">
          <div className="hv-scenario-strip" role="group" aria-label="Live game scenarios">
            <span className="hv-section-kicker">
              <Compass size={12} /> Scenario
            </span>
            {MATCH_SCENARIOS.map((sc) => {
              const leadChamp = snapshot.champions[sc.state.units[0]?.championId];
              return (
                <button
                  key={sc.id}
                  type="button"
                  className="hv-pill"
                  aria-pressed={activeScenarioId === sc.id && gameState.detectionSource === 'simulator'}
                  onClick={() => handleLoadScenario(sc.id)}
                >
                  {leadChamp && (
                    <img
                      src={leadChamp.icon}
                      alt=""
                      width={16}
                      height={16}
                      style={{ borderRadius: 4, objectFit: 'cover' }}
                    />
                  )}
                  {sc.label.split('•')[0].trim()}
                </button>
              );
            })}
            {activeStream ? (
              <button type="button" className="hv-btn hv-btn-xs" onClick={onStopStream}>
                <X size={12} /> Stop Capture
              </button>
            ) : (
              <button type="button" className="hv-btn hv-btn-primary hv-btn-xs" onClick={onOpenScanner}>
                <ScanEye size={12} /> Live Screen / Screenshot
              </button>
            )}
            <button
              type="button"
              className="hv-btn hv-btn-xs hv-finish-btn"
              onClick={onFinishMatch}
              title="Finish match, save collected stage data, and view a short How to Improve coaching summary"
            >
              <span className="hv-rec-dot" />
              <Flag size={11} />
              <span>Finish ({recordedStagesCount})</span>
            </button>
          </div>

          <div className="hv-hud-controls">
            <label className="hv-opacity-ctrl">
              Glass
              <input
                type="range"
                min={0.55}
                max={0.98}
                step={0.02}
                value={hudOpacity}
                onChange={(e) => setHudOpacity(parseFloat(e.target.value))}
                aria-label="Overlay opacity"
              />
              <span className="mono">{Math.round(hudOpacity * 100)}%</span>
            </label>

            <button
              type="button"
              className="hv-btn hv-btn-xs"
              onClick={() => setCompact((v) => !v)}
              title="Toggle Compact HUD (Ctrl+Shift+M)"
            >
              {compact ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
              {compact ? 'Expand' : 'Compact'}
            </button>

            <button
              type="button"
              className={`hv-btn hv-btn-xs ${effectiveClickLocked ? 'hv-btn-primary' : ''}`}
              onClick={handleToggleLock}
              title="Toggle Click-Through Hard Lock (Ctrl+Shift+L)"
            >
              {effectiveClickLocked ? <Lock size={12} /> : <Unlock size={12} />}
              {effectiveClickLocked ? 'Locked' : 'Interactive'}
            </button>
          </div>
        </div>
      )}

      {/* Floating Overlay Arena Viewport */}
      <div className={`hv-game-canvas ${effectiveClickLocked ? 'click-locked' : ''}`}>
        {!isElectronOverlay && activeStream ? (
          <video ref={videoRef} className="hv-arena-video" autoPlay muted playsInline />
        ) : !isElectronOverlay ? (
          <div className="hv-arena-backdrop" aria-hidden="true">
            <div className="hv-arena-ring">
              <span className="hv-arena-watermark">TFT GAME VIEWPORT • TRANSPARENT OVERLAY LAYER</span>
              <span className="hv-arena-watermark" style={{ opacity: 0.65 }}>
                {effectiveClickLocked ? 'CLICK-THROUGH ACTIVE (CTRL+SHIFT+L)' : 'HOTKEYS: CTRL+SHIFT+O TOGGLE • CTRL+SHIFT+S SCAN'}
              </span>
            </div>
          </div>
        ) : null}

        {/* 1. TOP TELEMETRY & ECON CALLOUT BAR */}
        <section className="hv-hud-panel hv-hud-top" aria-label="Live game status">
          <div className="hv-telemetry-group">
            <div className="hv-stat-pill">
              <span className="label">Stage</span>
              <div className="hv-stepper">
                <button type="button" className="hv-step-btn" onClick={() => stepStage(-1)} aria-label="Previous stage">−</button>
                <span className="mono">{gameState.stage}</span>
                <button type="button" className="hv-step-btn" onClick={() => stepStage(1)} aria-label="Next stage">+</button>
              </div>
            </div>

            <div className="hv-stat-pill">
              <span className="label">Lvl</span>
              <div className="hv-stepper">
                <button
                  type="button"
                  className="hv-step-btn"
                  onClick={() => onUpdateState((p) => ({ ...p, level: Math.max(3, p.level - 1) }))}
                  aria-label="Decrease level"
                >−</button>
                <span className="mono">{gameState.level}</span>
                <button
                  type="button"
                  className="hv-step-btn"
                  onClick={() => onUpdateState((p) => ({ ...p, level: Math.min(10, p.level + 1) }))}
                  aria-label="Increase level"
                >+</button>
              </div>
            </div>

            <div className="hv-stat-pill">
              <Coins size={12} color="var(--warn)" />
              <div className="hv-stepper">
                <button
                  type="button"
                  className="hv-step-btn"
                  onClick={() => onUpdateState((p) => ({ ...p, gold: Math.max(0, p.gold - 10) }))}
                  aria-label="Subtract 10 gold"
                >−</button>
                <span className="mono">{gameState.gold}g</span>
                <button
                  type="button"
                  className="hv-step-btn"
                  onClick={() => onUpdateState((p) => ({ ...p, gold: Math.min(150, p.gold + 10) }))}
                  aria-label="Add 10 gold"
                >+</button>
              </div>
            </div>

            <div className="hv-stat-pill">
              <Heart size={12} color={gameState.hp <= 25 ? 'var(--danger)' : 'var(--ok)'} />
              <div className="hv-stepper">
                <button
                  type="button"
                  className="hv-step-btn"
                  onClick={() => {
                    const nextHp = Math.max(0, gameState.hp - 10);
                    onUpdateState((p) => ({ ...p, hp: nextHp }));
                    if (nextHp === 0) onFinishMatch();
                  }}
                  aria-label="Subtract 10 HP"
                >−</button>
                <span className="mono">{gameState.hp}</span>
                <button
                  type="button"
                  className="hv-step-btn"
                  onClick={() => onUpdateState((p) => ({ ...p, hp: Math.min(100, p.hp + 10) }))}
                  aria-label="Add 10 HP"
                >+</button>
              </div>
            </div>

            <div className="hv-stat-pill" title="Click to toggle Win/Loss streak">
              <Flame size={12} color={gameState.streak >= 0 ? 'var(--warn)' : 'var(--info)'} />
              <button
                type="button"
                className="mono"
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}
                onClick={() =>
                  onUpdateState((p) => ({
                    ...p,
                    streak: p.streak >= 5 ? -4 : p.streak + 2,
                  }))
                }
              >
                {gameState.streak >= 0 ? `${gameState.streak}W` : `${Math.abs(gameState.streak)}L`}
              </button>
            </div>
          </div>

          {/* Primary Tactical Action Callout */}
          <div className={`hv-callout ${advice.econ.urgency}`} role="status">
            {advice.econ.urgency === 'alert' ? (
              <AlertTriangle size={14} />
            ) : advice.econ.urgency === 'act' ? (
              <Zap size={14} />
            ) : (
              <Sparkles size={14} />
            )}
            <span>{advice.econ.action}</span>
            <span className="hv-callout-sub">· {advice.econ.subtag}</span>
          </div>

          {/* Shop Roll Odds for Current Level */}
          <div className="hv-odds-strip" title={`Level ${gameState.level} shop odds`}>
            {advice.econ.shopOdds.map((pct, i) => (
              <span key={i} className="hv-odd-item">
                <span className="hv-odd-dot" style={{ background: COST_COLORS[i] }} />
                <span>{pct}%</span>
              </span>
            ))}
          </div>

          {isElectronOverlay && (
            <div className="hv-pc-overlay-controls" role="group" aria-label="PC Overlay controls">
              {activeStream ? (
                <button type="button" className="hv-btn hv-btn-xs hv-btn-primary" onClick={onStopStream} title="Stop live PC screen scan">
                  <span className="hv-sync-dot" /> Live
                </button>
              ) : (
                <button type="button" className="hv-btn hv-btn-xs hv-btn-primary" onClick={onOpenScanner} title="Start live PC scan (Ctrl+Shift+S)">
                  <ScanEye size={11} /> Scan
                </button>
              )}
              <button
                type="button"
                className={`hv-btn hv-btn-xs ${showBottomDrawer ? 'hv-btn-primary' : ''}`}
                onClick={() => setShowBottomDrawer((v) => !v)}
                title="Show or hide bottom Shop & Board bar (kept hidden by default so TFT shop stays clear)"
              >
                Shop
              </button>
              <button
                type="button"
                className="hv-btn hv-btn-xs"
                onClick={() => setCompact((v) => !v)}
                title="Toggle Positioning Dock"
              >
                {compact ? <Maximize2 size={11} /> : <Minimize2 size={11} />}
              </button>
              <button
                type="button"
                className={`hv-btn hv-btn-xs ${effectiveClickLocked ? 'hv-btn-primary' : ''}`}
                onClick={handleToggleLock}
                title="Hard Click-Through Lock (Ctrl+Shift+L)"
              >
                {effectiveClickLocked ? <Lock size={11} /> : <Unlock size={11} />}
              </button>
              <button
                type="button"
                className="hv-btn hv-btn-xs mono"
                onClick={() =>
                  setHudOpacity((prev) => (prev > 0.82 ? 0.74 : prev > 0.65 ? 0.58 : 0.9))
                }
                title="Cycle HUD opacity"
              >
                {Math.round(hudOpacity * 100)}%
              </button>
              <button
                type="button"
                className="hv-btn hv-btn-xs"
                onClick={() => desktopBridge?.showAcademy?.()}
                title="Open full HEXVEIL Companion window"
              >
                App
              </button>
              <button
                type="button"
                className="hv-btn hv-btn-xs"
                onClick={() => desktopBridge?.hideOverlay?.()}
                title="Hide overlay (reopen anytime with Ctrl+Shift+O)"
                aria-label="Hide overlay"
              >
                <X size={11} />
              </button>
            </div>
          )}
        </section>

        {/* 2. MIDDLE FLOATING DOCKS (Left: Live Comp + Slams | Right: 4x7 Hex + Traits) */}
        <div className={`hv-hud-middle ${compact ? 'compact' : ''}`}>
          {/* Left Dock: Live Comp Recommendation & Slams */}
          <aside className="hv-hud-panel hv-dock" aria-label="Live build suggestions">
            <div className="hv-dock-head">
              <span className="hv-section-kicker">
                <Sparkles size={12} color="var(--amethyst-400)" /> Best Line Now
              </span>
              {activeComp && (
                <button
                  type="button"
                  className="hv-btn hv-btn-xs"
                  onClick={() =>
                    onUpdateState((p) => ({
                      ...p,
                      pinnedCompId: p.pinnedCompId === activeComp.comp.id ? null : activeComp.comp.id,
                    }))
                  }
                >
                  {gameState.pinnedCompId === activeComp.comp.id ? <PinOff size={11} /> : <Pin size={11} />}
                  {gameState.pinnedCompId === activeComp.comp.id ? 'Unpin' : 'Pin'}
                </button>
              )}
            </div>

            {activeComp && (
              <div className="hv-active-comp-card">
                <div className="hv-comp-title-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span className={`hv-tier sm ${activeComp.comp.tier}`}>{activeComp.comp.tier}</span>
                    <h2 className="hv-comp-name">{activeComp.comp.name}</h2>
                  </div>
                  <span className="hv-fit-badge">{activeComp.matchScore}% FIT</span>
                </div>

                <div className="hv-tag-row">
                  <span className="hv-tag">{activeComp.comp.style}</span>
                  <span className="hv-tag mono">Avg {activeComp.comp.avgPlace.toFixed(2)}</span>
                  {activeComp.tags.map((t) => (
                    <span key={t} className="hv-tag ok">{t}</span>
                  ))}
                </div>

                {/* Target Comp Core Unit Strip (owned units glow emerald) */}
                <div className="hv-icon-wrap" style={{ paddingTop: 4 }}>
                  {activeCompUnits.map((champId) => {
                    const champ = snapshot.champions[champId];
                    if (!champ) return null;
                    const build = activeComp.comp.builds.find((b) => b.championId === champId);
                    const is3Star = activeComp.comp.threeStarTargets.includes(champId);
                    const isOwned = ownedChampionIds.has(champId);
                    return (
                      <ChampIcon
                        key={champId}
                        champion={champ}
                        size={36}
                        stars={is3Star ? 3 : undefined}
                        showStarPip={is3Star}
                        owned={isOwned}
                        dimmed={!isOwned}
                        items={build?.items}
                        allItems={snapshot.items}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Pivot Options (Top 4 Situational Comps with Carry Portraits) */}
            <div className="hv-alt-comps" role="group" aria-label="Alternative comp pivots">
              {advice.topComps.slice(0, 4).map((rec) => {
                const carryId = rec.comp.builds[0]?.championId ?? rec.comp.units[0];
                const carry = snapshot.champions[carryId];
                return (
                  <button
                    key={rec.comp.id}
                    type="button"
                    className={`hv-alt-chip ${activeComp?.comp.id === rec.comp.id ? 'selected' : ''}`}
                    onClick={() => onUpdateState((p) => ({ ...p, pinnedCompId: rec.comp.id }))}
                  >
                    {carry ? (
                      <img
                        src={carry.icon}
                        alt={carry.name}
                        width={20}
                        height={20}
                        style={{ borderRadius: 4, objectFit: 'cover', flex: 'none' }}
                      />
                    ) : (
                      <span className={`hv-tier sm ${rec.comp.tier}`} style={{ width: 16, height: 16, fontSize: 9 }}>
                        {rec.comp.tier}
                      </span>
                    )}
                    <span>{rec.comp.name}</span>
                    <span className="mono" style={{ color: 'var(--ok)' }}>{rec.matchScore}%</span>
                  </button>
                );
              })}
            </div>

            {/* Instant Slam Recommendations */}
            <div>
              <div className="hv-dock-head" style={{ marginBottom: 6 }}>
                <span className="hv-section-kicker">
                  <Zap size={12} color="var(--warn)" /> Slam Now
                </span>
                {advice.carouselPriority.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }} title="Carousel Priority">
                    <span className="hv-section-kicker" style={{ fontSize: 9 }}>Next</span>
                    {advice.carouselPriority.slice(0, 3).map((cp) => {
                      const it = snapshot.items[cp.componentId];
                      return it ? <ItemIcon key={cp.componentId} item={it} size={18} /> : null;
                    })}
                  </div>
                )}
              </div>

              {advice.slams.length === 0 ? (
                <div className="hv-slam-row" style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                  Add 2+ components below to compute slams
                </div>
              ) : (
                <div className="hv-slam-list">
                  {advice.slams.slice(0, 3).map((slam) => {
                    const built = snapshot.items[slam.itemId];
                    const c1 = snapshot.items[slam.components[0]];
                    const c2 = snapshot.items[slam.components[1]];
                    const target = slam.targetChampionId ? snapshot.champions[slam.targetChampionId] : null;
                    if (!built || !c1 || !c2) return null;
                    return (
                      <div key={slam.itemId} className={`hv-slam-row ${slam.priority}`}>
                        <div className="hv-slam-formula">
                          <ItemIcon item={c1} size={20} />
                          <span className="hv-slam-op">+</span>
                          <ItemIcon item={c2} size={20} />
                          <span className="hv-slam-op">→</span>
                          <ItemIcon item={built} size={24} />
                          {target && (
                            <>
                              <span className="hv-slam-op">▸</span>
                              <ChampIcon champion={target} size={24} />
                            </>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span className="hv-slam-tag">{slam.reason}</span>
                          <button
                            type="button"
                            className="hv-btn hv-btn-xs"
                            onClick={() => handleSlamItem(slam.itemId, slam.components, slam.targetChampionId)}
                            title={`Craft ${built.name}`}
                          >
                            Slam
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Set 19 Unlock Alerts for Active Comp */}
            {advice.unlockAlerts.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span className="hv-section-kicker">
                  <Lock size={11} color="var(--amethyst-400)" /> Set 19 Unlocks ({advice.unlockAlerts.length})
                </span>
                {advice.unlockAlerts.slice(0, 2).map((u) => {
                  const champ = snapshot.champions[u.championId];
                  if (!champ) return null;
                  return (
                    <div key={u.championId} className={`hv-unlock-row ${u.ready ? 'ready' : ''}`}>
                      <ChampIcon champion={champ} size={22} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{champ.name}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: 10 }}>{u.shortRule}</div>
                      </div>
                      {u.ready && <CheckCircle2 size={14} color="var(--ok)" />}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Center open viewport — stays clear so you can see the actual TFT board underneath! */}
          <div aria-hidden="true" />

          {/* Right Dock: Compact 4x7 Hex Board & Active Synergies (hidden in Compact Mode) */}
          {!compact && (
            <aside className="hv-hud-panel hv-dock" aria-label="Board positioning and synergies">
              <div className="hv-dock-head">
                <span className="hv-section-kicker">
                  <Shield size={12} color="var(--amethyst-400)" /> Positioning
                </span>
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  Green = Owned
                </span>
              </div>

              {activeComp && (
                <HexBoard
                  placements={activeComp.comp.hexBoard}
                  champions={snapshot.champions}
                  items={snapshot.items}
                  ownedChampionIds={ownedChampionIds}
                />
              )}

              <div>
                <div className="hv-dock-head" style={{ marginBottom: 6 }}>
                  <span className="hv-section-kicker">Active Board Traits</span>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    {gameState.units.filter((u) => u.location === 'board').length}/{gameState.level}
                  </span>
                </div>
                <div className="hv-icon-wrap">
                  {advice.activeTraits.slice(0, 8).map((tr) => {
                    const trait = snapshot.traits[tr.traitId];
                    if (!trait) return null;
                    return (
                      <span key={tr.traitId} className={`hv-trait-chip ${tr.activeTier > 0 ? 'active' : ''}`} title={trait.shortEffect}>
                        <img src={trait.icon} alt="" />
                        <span>{trait.name}</span>
                        <span className="mono" style={{ color: tr.activeTier > 0 ? 'var(--amethyst-300)' : 'var(--text-dim)' }}>
                          {tr.count}{tr.nextTier ? `/${tr.nextTier}` : ''}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* 3. BOTTOM LIVE SHOP MARKERS + DETECTED BOARD & ITEM BENCH */}
        {showBottomDrawer && (
          <section className="hv-hud-panel hv-hud-bottom" aria-label="Live shop and detected units">
          {/* Left: Detected Units */}
          <div className="hv-tray">
            <div className="hv-dock-head">
              <span className="hv-section-kicker">
                Your Units ({gameState.units.length})
              </span>
              <button
                type="button"
                className="hv-btn hv-btn-xs"
                onClick={() => setShowChampPicker((v) => !v)}
              >
                <Plus size={11} /> Add
              </button>
            </div>

            <div className="hv-icon-wrap">
              {gameState.units.map((u, idx) => {
                const champ = snapshot.champions[u.championId];
                if (!champ) return null;
                return (
                  <div key={`${u.championId}-${idx}`} style={{ position: 'relative' }}>
                    <ChampIcon
                      champion={champ}
                      size={32}
                      stars={u.stars}
                      showStarPip={u.stars >= 2}
                      items={u.items}
                      allItems={snapshot.items}
                      onClick={() => handleCycleUnitStar(idx)}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveUnit(idx)}
                      aria-label={`Remove ${champ.name}`}
                      style={{
                        position: 'absolute',
                        top: -4,
                        right: -4,
                        width: 14,
                        height: 14,
                        borderRadius: '50%',
                        border: 'none',
                        background: '#1a102b',
                        color: 'var(--text-muted)',
                        fontSize: 9,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>

            {showChampPicker && (
              <div className="hv-quick-picker">
                <div className="hv-icon-wrap" style={{ gap: 4 }}>
                  {[0, 1, 2, 3, 4, 5, 7].map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="hv-pill"
                      style={{ height: 22, padding: '0 7px', fontSize: 10 }}
                      aria-pressed={pickerCost === c}
                      onClick={() => setPickerCost(c)}
                    >
                      {c === 0 ? 'All' : `${c}g`}
                    </button>
                  ))}
                </div>
                <input
                  type="search"
                  className="hv-search"
                  style={{ width: '100%', paddingLeft: 10 }}
                  placeholder="Filter or tap any portrait..."
                  value={champSearch}
                  onChange={(e) => setChampSearch(e.target.value)}
                />
                <div className="hv-icon-wrap" style={{ maxHeight: 160, overflowY: 'auto' }}>
                  {filteredChamps.map((c) => (
                    <ChampIcon key={c.id} champion={c} size={38} onClick={() => handleAddUnit(c.id)} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Center: Live 5-Slot Shop with BUY / UPGRADE / UNLOCK / PIVOT Markers */}
          <div className="hv-tray">
            <div className="hv-dock-head">
              <span className="hv-section-kicker">Live Shop Markers • Click to Buy</span>
              <button
                type="button"
                className="hv-btn hv-btn-xs"
                onClick={handleRerollShop}
                disabled={gameState.gold < 2}
              >
                <RefreshCw size={11} /> Roll (-2g)
              </button>
            </div>
            <div className="hv-shop-row">
              {advice.shopAdvice.map((slot) => {
                const champ = slot.championId ? snapshot.champions[slot.championId] : null;
                if (!champ) {
                  return (
                    <div
                      key={slot.slotIndex}
                      className="hv-shop-card"
                      style={{ opacity: 0.35, justifyContent: 'center', alignItems: 'center', minHeight: 54 }}
                    >
                      <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>Sold</span>
                    </div>
                  );
                }
                return (
                  <button
                    key={slot.slotIndex}
                    type="button"
                    className={`hv-shop-card ${slot.tag ? `sig-${slot.tag}` : ''}`}
                    onClick={() => handleBuyShopSlot(slot.slotIndex)}
                    title={`Buy ${champ.name} (${champ.cost}g)`}
                  >
                    {slot.tag && <span className={`hv-shop-badge ${slot.tag}`}>{slot.tag}</span>}
                    <div className="hv-shop-card-top">
                      <ChampIcon champion={champ} size={34} />
                      <div className="hv-shop-meta">
                        <span className="hv-shop-name">{champ.name}</span>
                        <span className="hv-shop-sub">
                          <span className="mono" style={{ color: 'var(--warn)' }}>{champ.cost}g</span>
                          {slot.note && <span>· {slot.note}</span>}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Detected Item Bench */}
          <div className="hv-tray">
            <div className="hv-dock-head">
              <span className="hv-section-kicker">
                Components ({gameState.components.length})
              </span>
              <button
                type="button"
                className="hv-btn hv-btn-xs"
                onClick={() => setShowCompPicker((v) => !v)}
              >
                <Plus size={11} /> Add
              </button>
            </div>
            <div className="hv-icon-wrap">
              {gameState.components.map((compId, idx) => {
                const it = snapshot.items[compId];
                if (!it) return null;
                return (
                  <div key={`${compId}-${idx}`} style={{ position: 'relative' }}>
                    <ItemIcon item={it} size={28} onClick={() => handleRemoveComponent(idx)} />
                  </div>
                );
              })}
              {gameState.components.length === 0 && (
                <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Bench empty</span>
              )}
            </div>

            {showCompPicker && (
              <div className="hv-quick-picker">
                <div className="hv-icon-wrap">
                  {BASE_COMPONENTS.map((cId) => {
                    const it = snapshot.items[cId];
                    if (!it) return null;
                    return (
                      <button
                        key={cId}
                        type="button"
                        className="hv-comp-btn"
                        style={{ padding: '3px 6px' }}
                        onClick={() => handleAddComponent(cId)}
                      >
                        <ItemIcon item={it} size={18} />
                        <span>{COMPONENT_SHORT[cId]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
        )}
      </div>
    </div>
  );
}
