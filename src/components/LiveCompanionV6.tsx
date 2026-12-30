import { useState, useMemo } from 'react';
import { ArrowLeftRight, ScanEye, Flag, ChevronDown, X } from 'lucide-react';
import type { LiveGameState, MetaComp, SetSnapshot, SituationalAdvice, TftItem } from '../types/tft';
import { BASE_COMPONENTS, COMPONENT_SHORT } from '../data/set19-rules';
import { getCompSplashUrl } from '../utils/v6Helpers';

interface LiveCompanionV6Props {
  snapshot: SetSnapshot;
  gameState: LiveGameState;
  advice: SituationalAdvice;
  onUpdateState: (updater: (prev: LiveGameState) => LiveGameState) => void;
  onOpenScanner: () => void;
  onFinishMatch: () => void;
  onSwitchToComps: () => void;
  onPinComp: (compId: string) => void;
  recordedStagesCount: number;
}

const STAGE_PRESETS = [
  { stage: '2-1', level: 4, gold: 16, hp: 96 },
  { stage: '3-2', level: 6, gold: 50, hp: 72 },
  { stage: '4-2', level: 8, gold: 34, hp: 52 },
  { stage: '5-1', level: 8, gold: 22, hp: 36 },
];

const TANK_FLEX_ITEMS = new Set([
  'DA_SteadfastHeart',
  'DA_ProtectorsVow',
  'DA_Crownguard',
  'DA_Evenshroud',
  'DA_IonicSpark',
  'DA_SunfireCape',
  'DA_GargoyleStoneplate',
  'DA_SpiritVisage',
  'DA_WarmogsArmor',
  'DA_BrambleVest',
  'DA_DragonsClaw',
  'DA_AdaptiveHelm',
]);

export function LiveCompanionV6({
  snapshot,
  gameState,
  advice,
  onUpdateState,
  onOpenScanner,
  onFinishMatch,
  onSwitchToComps,
  onPinComp,
  recordedStagesCount,
}: LiveCompanionV6Props) {
  const [mirrored, setMirrored] = useState(false);
  const [showHud, setShowHud] = useState(false);
  const [showPivots, setShowPivots] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  const activeComp: MetaComp = useMemo(() => {
    if (gameState.pinnedCompId) {
      const pinned = snapshot.comps.find((c) => c.id === gameState.pinnedCompId);
      if (pinned) return pinned;
    }
    return advice.activeComp?.comp ?? snapshot.comps[0];
  }, [gameState.pinnedCompId, advice.activeComp, snapshot.comps]);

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

  const spotlightUnitId = useMemo(() => {
    if (selectedUnitId && activeComp.units.includes(selectedUnitId)) return selectedUnitId;
    return activeComp.builds[0]?.championId ?? activeComp.units[0];
  }, [selectedUnitId, activeComp]);

  const spotlightChamp = snapshot.champions[spotlightUnitId];
  const spotlightBuild = activeComp.builds.find((b) => b.championId === spotlightUnitId);

  // Compute ready slams (BiS + smart flex) & 1-away BiS from current multi-count bench
  const { readySlams, partialSlams, carouselRec } = useMemo(() => {
    const tankId =
      activeComp.hexBoard.find((h) => h.isTank)?.championId ??
      activeComp.builds.find((b) => snapshot.champions[b.championId]?.role === 'tank')?.championId ??
      activeComp.units[0];
    const carryId =
      activeComp.builds.find((b) => b.championId !== tankId)?.championId ?? activeComp.units[0];

    const ready: { item: TftItem; holderId: string; tag: 'BIS' | 'FLEX' }[] = [];
    const partial: { item: TftItem; holderId: string; missingId: string }[] = [];
    const seenReady = new Set<string>();
    const seenPartial = new Set<string>();
    const missingVotes = new Map<string, { count: number; item: TftItem }>();

    const canCraft = (r1: string, r2: string) =>
      r1 === r2 ? (benchCounts[r1] ?? 0) >= 2 : (benchCounts[r1] ?? 0) >= 1 && (benchCounts[r2] ?? 0) >= 1;

    // 1. Check comp BiS builds first
    for (const b of activeComp.builds) {
      for (const itemId of b.items) {
        const it = snapshot.items[itemId];
        if (!it?.recipe || it.recipe.length !== 2) continue;
        const [r1, r2] = it.recipe;
        if (canCraft(r1, r2)) {
          if (!seenReady.has(it.id)) {
            seenReady.add(it.id);
            ready.push({ item: it, holderId: b.championId, tag: 'BIS' });
          }
        } else if ((benchCounts[r1] ?? 0) >= 1 || (benchCounts[r2] ?? 0) >= 1) {
          const missing = (benchCounts[r1] ?? 0) >= 1 ? r2 : r1;
          if (!seenPartial.has(it.id)) {
            seenPartial.add(it.id);
            partial.push({ item: it, holderId: b.championId, missingId: missing });
          }
          const prev = missingVotes.get(missing);
          missingVotes.set(missing, { count: (prev?.count ?? 0) + 1, item: prev?.item ?? it });
        }
      }
    }

    // 2. Add top flex craftables from bench (routing tank items cleanly to tankId)
    for (const it of Object.values(snapshot.items)) {
      if (it.category !== 'craftable' || !it.recipe || it.recipe.length !== 2) continue;
      if (seenReady.has(it.id)) continue;
      if (canCraft(it.recipe[0], it.recipe[1])) {
        seenReady.add(it.id);
        const holder = TANK_FLEX_ITEMS.has(it.id) ? tankId : carryId;
        ready.push({ item: it, holderId: holder, tag: 'FLEX' });
      }
    }

    let bestCarousel: { compId: string; item: TftItem } | null = null;
    let bestScore = -1;
    for (const [compId, info] of missingVotes.entries()) {
      if (info.count > bestScore) {
        bestScore = info.count;
        bestCarousel = { compId, item: info.item };
      }
    }

    return {
      readySlams: ready.slice(0, 4),
      partialSlams: partial.slice(0, 3),
      carouselRec: bestCarousel,
    };
  }, [activeComp, benchCounts, snapshot.items, snapshot.champions]);

  const flexPivots = useMemo(
    () => advice.topComps.filter((r) => r.comp.id !== activeComp.id).slice(0, 2),
    [advice.topComps, activeComp.id]
  );

  const handleBenchClick = (compId: string, decrement = false) => {
    onUpdateState((prev) => {
      const currentCount = prev.components.filter((c) => c === compId).length;
      if (decrement || currentCount >= 2) {
        // Remove one (or reset from 2 -> 0 on left-click)
        const next = [...prev.components];
        if (!decrement && currentCount >= 2) {
          return { ...prev, components: next.filter((c) => c !== compId) };
        }
        const idx = next.lastIndexOf(compId);
        if (idx >= 0) next.splice(idx, 1);
        return { ...prev, components: next };
      }
      return { ...prev, components: [...prev.components, compId] };
    });
  };

  const handleAutoBench = () => {
    const firstBuild = activeComp.builds[0]?.items ?? [];
    const seeded: string[] = [];
    for (const itemId of firstBuild.slice(0, 2)) {
      const rec = snapshot.items[itemId]?.recipe;
      if (rec) seeded.push(...rec);
    }
    onUpdateState((prev) => ({ ...prev, components: seeded.slice(0, 3) }));
  };

  const handleCycleShopStar = (champId: string) => {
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

  const hexMap = useMemo(() => {
    const map = new Map<string, (typeof activeComp.hexBoard)[number]>();
    for (const p of activeComp.hexBoard) {
      const col = mirrored ? 6 - p.col : p.col;
      map.set(`${p.row}-${col}`, p);
    }
    return map;
  }, [activeComp.hexBoard, mirrored]);

  const hitCount = activeComp.units.filter((u) => ownedStarMap.has(u)).length;

  return (
    <div>
      {/* Compact Splash Hero */}
      <section className="v6-hero" style={{ minHeight: 136, paddingTop: 20, paddingBottom: 16 }}>
        <div
          className="v6-hero-bg"
          style={{ backgroundImage: `url('${getCompSplashUrl(activeComp, snapshot.champions)}')` }}
        />
        <div className="v6-hero-scrim" />

        <div className="v6-hero-fg v6-between">
          <div className="v6-row" style={{ gap: 12 }}>
            <span className={`v6-tier ${activeComp.tier}`}>{activeComp.tier}</span>
            <div>
              <div className="v6-row" style={{ gap: 8, marginBottom: 4 }}>
                <span className="v6-eyebrow" style={{ color: '#34d399' }}>
                  ● LIVE
                </span>
                <span className="v6-eyebrow">· {activeComp.style}</span>
                {activeComp.coreTraits.slice(0, 2).map((t) => (
                  <span key={t.traitId} className="v6-eyebrow">
                    · {t.count} {snapshot.traits[t.traitId]?.name ?? ''}
                  </span>
                ))}
              </div>
              <h1 className="v6-hero-title" style={{ fontSize: 28 }}>
                {activeComp.name}
              </h1>
            </div>
          </div>

          <div className="v6-row" style={{ gap: 8 }}>
            <button type="button" className="v6-pill" aria-pressed={showHud} onClick={() => setShowHud((v) => !v)}>
              {showHud ? '● Overlay HUD' : '○ Overlay HUD'}
            </button>
            <button type="button" className="v6-btn" onClick={onOpenScanner}>
              <ScanEye size={13} />
              Scan
            </button>
            <button type="button" className="v6-btn" onClick={onFinishMatch} title={`Save match (${recordedStagesCount} stages recorded)`}>
              <Flag size={13} />
              Log Match
            </button>
            <button type="button" className="v6-btn" onClick={onSwitchToComps}>
              <ArrowLeftRight size={13} />
              Comps
            </button>
          </div>
        </div>
      </section>

      {/* Single-Row Stage & Tempo Strip */}
      <div className="v6-toolbar">
        <div className="v6-row" style={{ gap: 4 }}>
          {STAGE_PRESETS.map((p) => {
            const active = gameState.stage === p.stage;
            return (
              <button
                key={p.stage}
                type="button"
                className="v6-utab v6-num"
                aria-selected={active}
                style={{ marginRight: 10, padding: '4px 2px', fontSize: 12 }}
                onClick={() =>
                  onUpdateState((prev) => ({
                    ...prev,
                    stage: p.stage,
                    level: p.level,
                    gold: p.gold,
                    hp: p.hp,
                  }))
                }
              >
                {p.stage}
              </button>
            );
          })}
        </div>

        <div className="v6-row v6-num" style={{ gap: 14, fontSize: 12.5 }}>
          <span>LVL {gameState.level}</span>
          <span style={{ color: '#fbbf24' }}>{gameState.gold}g</span>
          <span style={{ color: '#34d399' }}>{gameState.hp} HP</span>
          <span style={{ color: 'var(--v6-accent-text)', fontWeight: 600 }}>{advice.econ.action}</span>
        </div>

        <div className="v6-row v6-num" style={{ gap: 12, fontSize: 12 }}>
          <span style={{ color: '#34d399', fontWeight: 700 }}>{activeComp.avgPlace.toFixed(2)} AVG</span>
          <span style={{ color: '#cbd5e1' }}>{activeComp.top4Rate}% TOP 4</span>
        </div>
      </div>

      {/* Progressive Disclosure: Compact Translucent Overlay HUD Preview (OFF by default) */}
      {showHud && (
        <div
          className="v6-toolbar"
          style={{
            background: 'rgba(9, 10, 18, 0.85)',
            borderBottom: '1px solid var(--v6-line)',
            padding: '8px 28px',
          }}
        >
          <div className="v6-row" style={{ gap: 10 }}>
            <span className={`v6-tier sm ${activeComp.tier}`}>{activeComp.tier}</span>
            <span className="v6-num" style={{ fontSize: 11.5, color: '#e2e8f0' }}>
              {gameState.stage} · {advice.econ.action}
            </span>
          </div>
          <div className="v6-row" style={{ gap: 6 }}>
            {activeComp.units.map((uId) => {
              const ch = snapshot.champions[uId];
              if (!ch) return null;
              const star = ownedStarMap.get(uId) ?? 0;
              return (
                <img
                  key={uId}
                  src={ch.icon}
                  alt={ch.name}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 6,
                    border: star > 0 ? '1.5px solid #fbbf24' : '1px solid var(--v6-line)',
                    opacity: star > 0 ? 1 : 0.55,
                  }}
                />
              );
            })}
          </div>
          <div className="v6-row" style={{ gap: 8 }}>
            {readySlams.slice(0, 2).map((s) => (
              <span key={s.item.id} className="v6-row" style={{ gap: 4 }}>
                <img src={s.item.icon} alt={s.item.name} style={{ width: 22, height: 22, borderRadius: 5 }} />
                <span style={{ fontSize: 10, color: 'var(--v6-muted)' }}>→</span>
                <img
                  src={snapshot.champions[s.holderId]?.icon}
                  alt=""
                  style={{ width: 22, height: 22, borderRadius: 5 }}
                />
              </span>
            ))}
            <button
              type="button"
              className="v6-icon-btn"
              style={{ width: 26, height: 26 }}
              onClick={() => setShowHud(false)}
              aria-label="Close overlay HUD preview"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Frameless 2-Column Workspace */}
      <div className="v6-live-split">
        {/* Left: Frameless 4×7 Board + Inline Unit Spotlight */}
        <div>
          <div className="v6-between" style={{ marginBottom: 14 }}>
            <span className="v6-eyebrow">Positioning · 4 × 7</span>
            <button type="button" className="v6-btn" onClick={() => setMirrored((m) => !m)}>
              <ArrowLeftRight size={12} />
              {mirrored ? 'Mirrored' : 'Mirror'}
            </button>
          </div>

          <div className="v6-hex-grid" role="grid" aria-label="Live positioning hex board">
            {[0, 1, 2, 3].map((r) => (
              <div key={r} className={`v6-hex-row ${r % 2 === 1 ? 'odd' : 'even'}`} role="row">
                {[0, 1, 2, 3, 4, 5, 6].map((c) => {
                  const p = hexMap.get(`${r}-${c}`);
                  const ch = p ? snapshot.champions[p.championId] : null;
                  if (!p || !ch) return <div key={c} className="v6-hex" aria-hidden="true" />;
                  const isActive = spotlightUnitId === p.championId;
                  const cls = isActive ? 'active' : p.isCarry ? 'carry' : p.isTank ? 'tank' : 'filled';
                  return (
                    <button
                      key={c}
                      type="button"
                      className={`v6-hex ${cls}`}
                      onClick={() => setSelectedUnitId(p.championId)}
                      title={`${ch.name} (${ch.cost}g)`}
                    >
                      <img src={ch.icon} alt={ch.name} />
                      {p.isCarry && <span className="v6-hex-tag">CARRY</span>}
                      {!p.isCarry && p.isTank && <span className="v6-hex-tag tank">TANK</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Unboxed Inline Unit Spotlight */}
          {spotlightChamp && (
            <div className="v6-between" style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--v6-line-soft)' }}>
              <div className="v6-row" style={{ gap: 10 }}>
                <img
                  src={spotlightChamp.icon}
                  alt={spotlightChamp.name}
                  style={{ width: 34, height: 34, borderRadius: 7 }}
                />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff' }}>
                    {spotlightChamp.name}{' '}
                    <span className="v6-num" style={{ fontSize: 11, color: 'var(--v6-muted)' }}>
                      · {spotlightChamp.cost}g
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--v6-muted)' }}>
                    {spotlightChamp.traits.map((tId) => snapshot.traits[tId]?.name ?? '').filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
              <div className="v6-row" style={{ gap: 6 }}>
                {(spotlightBuild?.items ?? []).slice(0, 3).map((itId, i) => {
                  const it = snapshot.items[itId];
                  if (!it) return null;
                  return (
                    <span key={`${itId}-${i}`} className="v6-recipe-inline" title={it.name}>
                      <img className="main" src={it.icon} alt={it.name} />
                      {it.recipe && (
                        <>
                          <span style={{ fontSize: 10, color: 'var(--v6-muted)' }}>=</span>
                          <img className="sub" src={snapshot.items[it.recipe[0]]?.icon} alt="" />
                          <span style={{ fontSize: 10, color: 'var(--v6-muted)' }}>+</span>
                          <img className="sub" src={snapshot.items[it.recipe[1]]?.icon} alt="" />
                        </>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Single-Row 8-Icon Bench + Hairline Slams */}
        <div className="v6-live-col-right">
          <div className="v6-between" style={{ marginBottom: 8 }}>
            <span className="v6-eyebrow">
              Bench Slams · <span className="v6-num">{gameState.components.length}</span>
            </span>
            <div className="v6-row" style={{ gap: 10 }}>
              <button
                type="button"
                onClick={handleAutoBench}
                style={{ border: 'none', background: 'transparent', color: 'var(--v6-muted)', fontSize: 11.5, cursor: 'pointer' }}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => onUpdateState((p) => ({ ...p, components: [] }))}
                style={{ border: 'none', background: 'transparent', color: 'var(--v6-muted)', fontSize: 11.5, cursor: 'pointer' }}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="v6-bench-bar" role="group" aria-label="Tap bench components (left-click +1, right-click -1)">
            {BASE_COMPONENTS.filter((id) => !id.includes('Spatula') && !id.includes('FryingPan')).map((cid) => {
              const cnt = benchCounts[cid] ?? 0;
              return (
                <button
                  key={cid}
                  type="button"
                  className="v6-icon-btn"
                  style={{ width: 40, height: 40 }}
                  aria-pressed={cnt > 0}
                  title={`${COMPONENT_SHORT[cid]} (left-click +1, right-click -1)`}
                  onClick={() => handleBenchClick(cid, false)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    handleBenchClick(cid, true);
                  }}
                >
                  <img src={snapshot.items[cid]?.icon} alt={COMPONENT_SHORT[cid]} style={{ width: 30, height: 30 }} />
                  {cnt > 0 && <span className="v6-bench-cnt">×{cnt}</span>}
                </button>
              );
            })}
          </div>

          {/* Inline Whisper Carousel Pick */}
          {carouselRec && (
            <div
              className="v6-row"
              style={{
                padding: '10px 0',
                borderBottom: '1px solid var(--v6-line-soft)',
                fontSize: 12,
                color: '#cbd5e1',
                gap: 7,
              }}
            >
              <img
                src={snapshot.items[carouselRec.compId]?.icon}
                alt=""
                style={{ width: 20, height: 20, borderRadius: 4 }}
              />
              <span style={{ color: 'var(--v6-muted)' }}>Carousel:</span>
              <strong style={{ color: '#fff' }}>{COMPONENT_SHORT[carouselRec.compId]}</strong>
              <span style={{ color: 'var(--v6-muted)' }}>→</span>
              <img src={carouselRec.item.icon} alt="" style={{ width: 18, height: 18, borderRadius: 4 }} />
              <span>{carouselRec.item.name}</span>
            </div>
          )}

          {/* Hairline Craft Now Rows */}
          <div style={{ marginTop: 14 }}>
            <div className="v6-between" style={{ marginBottom: 4 }}>
              <span className="v6-eyebrow" style={{ color: '#34d399' }}>
                Craft Now
              </span>
              <span className="v6-num" style={{ fontSize: 11, color: 'var(--v6-muted)' }}>
                {readySlams.length}
              </span>
            </div>
            {readySlams.length === 0 ? (
              <div style={{ padding: '10px 0', fontSize: 12, color: 'var(--v6-muted)' }}>
                Tap 2+ bench icons above to match craftable slams.
              </div>
            ) : (
              readySlams.map((s) => (
                <div key={s.item.id} className="v6-slam-row ready">
                  <div className="v6-row" style={{ gap: 10, flexWrap: 'nowrap', minWidth: 0 }}>
                    <img src={s.item.icon} alt={s.item.name} style={{ width: 32, height: 32, borderRadius: 6 }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>{s.item.name}</div>
                      <div className="v6-row" style={{ gap: 5, marginTop: 2 }}>
                        {s.item.recipe && (
                          <>
                            <img src={snapshot.items[s.item.recipe[0]]?.icon} alt="" style={{ width: 14, height: 14, borderRadius: 3 }} />
                            <span style={{ fontSize: 10, color: 'var(--v6-muted)' }}>+</span>
                            <img src={snapshot.items[s.item.recipe[1]]?.icon} alt="" style={{ width: 14, height: 14, borderRadius: 3 }} />
                          </>
                        )}
                        <span className="v6-num" style={{ fontSize: 10, fontWeight: 700, color: s.tag === 'BIS' ? '#34d399' : '#cbd5e1' }}>
                          {s.tag}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="v6-row" style={{ gap: 6, flex: 'none' }}>
                    <span style={{ color: 'var(--v6-muted)', fontSize: 11 }}>→</span>
                    <img
                      src={snapshot.champions[s.holderId]?.icon}
                      alt={snapshot.champions[s.holderId]?.name ?? ''}
                      title={snapshot.champions[s.holderId]?.name ?? ''}
                      style={{ width: 28, height: 28, borderRadius: 6 }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* 1-Away Muted Hairline Rows */}
          {partialSlams.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <span className="v6-eyebrow">1-Away BiS</span>
              {partialSlams.map((p) => (
                <div key={p.item.id} className="v6-slam-row partial" style={{ paddingLeft: 0 }}>
                  <div className="v6-row" style={{ gap: 8 }}>
                    <img src={p.item.icon} alt={p.item.name} style={{ width: 26, height: 26, borderRadius: 5 }} />
                    <span style={{ fontSize: 12.5, color: '#e2e8f0' }}>{p.item.name}</span>
                    <span style={{ fontSize: 11, color: 'var(--v6-muted)' }}>Need</span>
                    <img src={snapshot.items[p.missingId]?.icon} alt="" style={{ width: 16, height: 16, borderRadius: 3 }} />
                  </div>
                  <img
                    src={snapshot.champions[p.holderId]?.icon}
                    alt=""
                    style={{ width: 24, height: 24, borderRadius: 5 }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Borderless Horizontal Shop Watch Strip */}
      <section className="v6-shop-section" aria-label="Shop watch star tracker">
        <div className="v6-between">
          <div className="v6-row" style={{ gap: 10 }}>
            <span className="v6-eyebrow">Shop Watch</span>
            <span className="v6-num" style={{ fontSize: 12, color: '#e2e8f0' }}>
              {hitCount}/{activeComp.units.length} hit
            </span>
          </div>
          <span style={{ fontSize: 11, color: 'var(--v6-muted)' }}>Tap portrait to cycle Need → ★ → ★★ → ★★★</span>
        </div>

        <div className="v6-shop-row">
          {activeComp.units.map((uId) => {
            const ch = snapshot.champions[uId];
            if (!ch) return null;
            const star = ownedStarMap.get(uId) ?? 0;
            const isThreeTarget = activeComp.threeStarTargets.includes(uId);
            const cost = ch.cost === 7 ? 7 : Math.min(5, Math.max(1, ch.cost));
            return (
              <button
                key={uId}
                type="button"
                className={`v6-shop-unit ${star === 0 ? 'dim' : ''}`}
                onClick={() => handleCycleShopStar(uId)}
              >
                <div className="v6-unit-stars">{isThreeTarget ? '3★' : ''}</div>
                <div className={`v6-unit-frame v6-cost-${cost}`}>
                  <img src={ch.icon} alt={ch.name} />
                </div>
                <span className="v6-unit-name">{ch.name}</span>
                <span
                  className="v6-num"
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: star === 3 ? '#fbbf24' : star > 0 ? '#38bdf8' : 'var(--v6-muted)',
                  }}
                >
                  {star === 0 ? 'Need' : '★'.repeat(star)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Collapsed-by-Default Quick Flex Pivots Disclosure */}
      {flexPivots.length > 0 && (
        <section style={{ borderTop: '1px solid var(--v6-line-soft)', padding: '12px 28px 22px' }}>
          <button
            type="button"
            className="v6-between"
            style={{ width: '100%', border: 'none', background: 'transparent', color: 'inherit', padding: 0, cursor: 'pointer' }}
            aria-expanded={showPivots}
            onClick={() => setShowPivots((v) => !v)}
          >
            <span style={{ fontSize: 12, color: 'var(--v6-muted)' }}>
              <strong style={{ color: '#e2e8f0' }}>Flex Pivots ({flexPivots.length})</strong> · Shared items:{' '}
              {flexPivots.map((f) => f.comp.name).join(', ')}
            </span>
            <span className="v6-row" style={{ gap: 4, fontSize: 12, color: 'var(--v6-muted)' }}>
              {showPivots ? 'Hide' : 'Show'}
              <ChevronDown
                size={14}
                style={{ transform: showPivots ? 'rotate(180deg)' : 'none', transition: 'transform 140ms ease' }}
              />
            </span>
          </button>

          {showPivots && (
            <div style={{ marginTop: 10 }}>
              {flexPivots.map(({ comp, matchScore }) => (
                <div key={comp.id} className="v6-hairline-row" style={{ cursor: 'default' }}>
                  <div className="v6-row" style={{ gap: 10 }}>
                    <span className={`v6-tier sm ${comp.tier}`}>{comp.tier}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>{comp.name}</span>
                    <span className="v6-num" style={{ fontSize: 11.5, color: '#34d399' }}>
                      {comp.avgPlace.toFixed(2)} avg
                    </span>
                    <span className="v6-num" style={{ fontSize: 11, color: 'var(--v6-muted)' }}>
                      {matchScore}% fit
                    </span>
                  </div>
                  <button type="button" className="v6-btn" onClick={() => onPinComp(comp.id)}>
                    Pivot →
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
