import { useState, useMemo, useEffect } from 'react';
import { Search, Sparkles, Grid, List, Layers, X } from 'lucide-react';
import type { LiveGameState, SetSnapshot, TftItem, TierRank } from '../types/tft';
import { BASE_COMPONENTS, COMPONENT_SHORT } from '../data/set19-rules';
import { getCraftableFromComponents } from '../engine/itemSolver';
import {
  computeItemTierMap,
  findHoldersAndCompsForItem,
  getCompSplashUrl,
  getEnrichedItemStat,
  getItemCoaching,
  getNormalizedItemCategory,
  isRankedEquipItem,
  type ItemTierCategory,
} from '../utils/v6Helpers';

interface ItemMatrixProps {
  snapshot: SetSnapshot;
  gameState: LiveGameState;
  onOpenComp?: (compId: string) => void;
}

type ItemsViewMode = 'tierlist' | 'matrix' | 'component';
type MatrixFilter = 'ALL' | 'S' | 'BIS';

const TIER_ORDER: TierRank[] = ['S', 'A', 'B', 'C', 'D'];
const CORE_8_COMPONENTS = BASE_COMPONENTS.filter(
  (id) => !id.includes('Spatula') && !id.includes('FryingPan')
);

const CATEGORY_LABELS: Record<ItemTierCategory, string> = {
  all: 'All Items',
  craftable: 'Craftable',
  radiant: 'Radiant',
  artifact: 'Artifact',
  emblem: 'Emblem',
  support: 'Support',
};

export function ItemMatrix({ snapshot, gameState, onOpenComp }: ItemMatrixProps) {
  const [viewMode, setViewMode] = useState<ItemsViewMode>('tierlist');
  const [category, setCategory] = useState<ItemTierCategory>('all');
  const [tierFilter, setTierFilter] = useState<'ALL' | TierRank>('ALL');
  const [matrixFilter, setMatrixFilter] = useState<MatrixFilter>('ALL');
  const [selectedCompFilter, setSelectedCompFilter] = useState<string>('ALL');
  const [benchOnly, setBenchOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [sideTab, setSideTab] = useState<'slotA' | 'slotB' | 'topS'>('slotA');
  const [swapSlot, setSwapSlot] = useState<'A' | 'B' | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ r: number; c: number } | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const tierMap = useMemo(() => computeItemTierMap(snapshot.items), [snapshot.items]);

  const rankedItems = useMemo(
    () =>
      Object.values(snapshot.items)
        .filter(isRankedEquipItem)
        .sort((a, b) => (a.avgPlace ?? 4.65) - (b.avgPlace ?? 4.65)),
    [snapshot.items]
  );

  const craftableByPair = useMemo(() => {
    const map = new Map<string, TftItem>();
    for (const it of Object.values(snapshot.items)) {
      if (it.category === 'craftable' && it.recipe && it.recipe.length === 2) {
        const [a, b] = it.recipe;
        map.set(`${a}|${b}`, it);
        map.set(`${b}|${a}`, it);
      }
    }
    return map;
  }, [snapshot.items]);

  const bisItemIds = useMemo(() => {
    const set = new Set<string>();
    for (const comp of snapshot.comps) {
      for (const b of comp.builds) {
        for (const id of b.items) set.add(id);
      }
    }
    return set;
  }, [snapshot.comps]);

  const liveCraftableIds = useMemo(
    () => new Set(getCraftableFromComponents(gameState.components, snapshot.items).map((c) => c.itemId)),
    [gameState.components, snapshot.items]
  );

  const defaultItemId = useMemo(() => {
    if (snapshot.items['DA_EdgeOfNight']) return 'DA_EdgeOfNight';
    return rankedItems[0]?.id ?? Object.keys(snapshot.items)[0];
  }, [snapshot.items, rankedItems]);

  const [selectedItemId, setSelectedItemId] = useState<string>(defaultItemId);
  const selectedItem = snapshot.items[selectedItemId] ?? rankedItems[0];

  const selectItem = (id: string) => {
    setSelectedItemId(id);
    setInspectorOpen(true);
  };

  useEffect(() => {
    if (!inspectorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectorOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectorOpen]);

  const selectedTier: TierRank = selectedItem ? (tierMap[selectedItem.id] ?? 'B') : 'S';
  const selectedInfo = useMemo(
    () => (selectedItem ? findHoldersAndCompsForItem(selectedItem, snapshot) : { holders: [], comps: [] }),
    [selectedItem, snapshot]
  );
  const selectedCoaching = useMemo(
    () => (selectedItem ? getItemCoaching(selectedItem, snapshot) : null),
    [selectedItem, snapshot]
  );
  const heroSplash = useMemo(() => {
    const leadComp = selectedInfo.comps[0] ?? snapshot.comps[0];
    return leadComp ? getCompSplashUrl(leadComp, snapshot.champions) : '';
  }, [selectedInfo.comps, snapshot.comps, snapshot.champions]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ItemTierCategory, number> = {
      all: rankedItems.length,
      craftable: 0,
      radiant: 0,
      artifact: 0,
      emblem: 0,
      support: 0,
    };
    for (const it of rankedItems) {
      counts[getNormalizedItemCategory(it)] += 1;
    }
    return counts;
  }, [rankedItems]);

  // Tier-list filtered shelves
  const tierGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const groups: Record<TierRank, TftItem[]> = { S: [], A: [], B: [], C: [], D: [] };
    for (const it of rankedItems) {
      const cat = getNormalizedItemCategory(it);
      if (category !== 'all' && cat !== category) continue;
      const t = tierMap[it.id] ?? 'B';
      if (tierFilter !== 'ALL' && t !== tierFilter) continue;
      if (benchOnly && !liveCraftableIds.has(it.id)) continue;
      if (q) {
        const stat = getEnrichedItemStat(it, snapshot.items).toLowerCase();
        if (!it.name.toLowerCase().includes(q) && !stat.includes(q)) continue;
      }
      groups[t].push(it);
    }
    return groups;
  }, [rankedItems, category, tierFilter, benchOnly, liveCraftableIds, query, tierMap, snapshot.items]);

  // Matrix active slots (defaults to Edge of Night's Sword + Vest when viewing non-craftable)
  const baseCompList = CORE_8_COMPONENTS as readonly string[];
  const matrixSlotA = selectedItem?.recipe?.[0] && baseCompList.includes(selectedItem.recipe[0])
    ? selectedItem.recipe[0]
    : 'DA_Component_BFSword';
  const matrixSlotB = selectedItem?.recipe?.[1] && baseCompList.includes(selectedItem.recipe[1])
    ? selectedItem.recipe[1]
    : 'DA_Component_ChainVest';

  const matrixSideItems = useMemo(() => {
    const craftables = rankedItems.filter((it) => it.category === 'craftable');
    if (sideTab === 'topS') {
      return craftables.filter((it) => tierMap[it.id] === 'S').slice(0, 10);
    }
    const targetComp = sideTab === 'slotA' ? matrixSlotA : matrixSlotB;
    return craftables.filter((it) => it.recipe?.includes(targetComp));
  }, [rankedItems, sideTab, matrixSlotA, matrixSlotB, tierMap]);

  // By-Component hairline list
  const byComponentItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rankedItems.filter((it) => {
      if (!it.recipe) return false;
      if (selectedCompFilter !== 'ALL' && !it.recipe.includes(selectedCompFilter)) return false;
      if (benchOnly && !liveCraftableIds.has(it.id)) return false;
      if (q) {
        const stat = getEnrichedItemStat(it, snapshot.items).toLowerCase();
        if (!it.name.toLowerCase().includes(q) && !stat.includes(q)) return false;
      }
      return true;
    });
  }, [rankedItems, selectedCompFilter, benchOnly, liveCraftableIds, query, snapshot.items]);

  const handleSwapComponent = (compId: string) => {
    const nextA = swapSlot === 'A' ? compId : matrixSlotA;
    const nextB = swapSlot === 'B' ? compId : matrixSlotB;
    const result = craftableByPair.get(`${nextA}|${nextB}`);
    if (result) setSelectedItemId(result.id);
    setSwapSlot(null);
  };

  const hoveredItem = hoveredCell
    ? craftableByPair.get(`${CORE_8_COMPONENTS[hoveredCell.r]}|${CORE_8_COMPONENTS[hoveredCell.c]}`)
    : null;

  return (
    <div>
      {/* Unboxed Splash-Lit Item Spotlight & Combiner Hero */}
      {selectedItem && (
        <section className="v6-hero" style={{ minHeight: 168 }} aria-label="Selected item spotlight">
          {heroSplash && <div className="v6-hero-bg" style={{ backgroundImage: `url('${heroSplash}')` }} />}
          <div className="v6-hero-scrim" />

          <div className="v6-hero-fg v6-between" style={{ alignItems: 'center', gap: 20 }}>
            <div className="v6-row" style={{ gap: 16, alignItems: 'center' }}>
              {selectedItem.recipe && selectedItem.recipe.length === 2 ? (
                <div className="v6-row" style={{ gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="v6-icon-btn"
                    style={{ width: 44, height: 44, borderColor: swapSlot === 'A' ? 'var(--v6-accent)' : 'var(--v6-line)' }}
                    aria-label={`Swap component A (${snapshot.items[selectedItem.recipe[0]]?.name ?? ''})`}
                    onClick={() => setSwapSlot(swapSlot === 'A' ? null : 'A')}
                  >
                    <img
                      src={snapshot.items[selectedItem.recipe[0]]?.icon}
                      alt=""
                      style={{ width: 34, height: 34, opacity: 1 }}
                    />
                  </button>
                  <span style={{ color: 'var(--v6-muted)', fontWeight: 700 }}>+</span>
                  <button
                    type="button"
                    className="v6-icon-btn"
                    style={{ width: 44, height: 44, borderColor: swapSlot === 'B' ? 'var(--v6-accent)' : 'var(--v6-line)' }}
                    aria-label={`Swap component B (${snapshot.items[selectedItem.recipe[1]]?.name ?? ''})`}
                    onClick={() => setSwapSlot(swapSlot === 'B' ? null : 'B')}
                  >
                    <img
                      src={snapshot.items[selectedItem.recipe[1]]?.icon}
                      alt=""
                      style={{ width: 34, height: 34, opacity: 1 }}
                    />
                  </button>
                  <span style={{ color: 'var(--v6-muted)', fontWeight: 700 }}>=</span>
                  <img
                    src={selectedItem.icon}
                    alt={selectedItem.name}
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 10,
                      border: '2px solid var(--v6-accent)',
                      background: '#090b12',
                    }}
                  />
                </div>
              ) : (
                <img
                  src={selectedItem.icon}
                  alt={selectedItem.name}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 10,
                    border: '2px solid var(--v6-accent)',
                    background: '#090b12',
                  }}
                />
              )}

              <div>
                <h1 className="v6-hero-title" style={{ fontSize: 28 }}>
                  {selectedItem.name}
                </h1>
                <div className="v6-row" style={{ gap: 10, marginTop: 6 }}>
                  <span className={`v6-tier sm ${selectedTier}`}>{selectedTier}</span>
                  <span className="v6-eyebrow" style={{ color: 'var(--v6-accent-text)' }}>
                    {CATEGORY_LABELS[getNormalizedItemCategory(selectedItem)]}
                  </span>
                  {typeof selectedItem.avgPlace === 'number' && (
                    <span className="v6-num" style={{ fontSize: 13, fontWeight: 700, color: '#34d399' }}>
                      {selectedItem.avgPlace.toFixed(2)} AVG
                    </span>
                  )}
                  <span style={{ fontSize: 12.5, color: '#cbd5e1' }}>
                    {getEnrichedItemStat(selectedItem, snapshot.items)}
                  </span>
                </div>
              </div>
            </div>

            {/* Frameless Best Carriers & Comps directly on splash */}
            {selectedInfo.holders.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                <span className="v6-eyebrow">Best On · Tap to Pin</span>
                <div className="v6-row" style={{ gap: 10 }}>
                  {selectedInfo.holders.map(({ champion, comp }) => (
                    <button
                      key={champion.id}
                      type="button"
                      onClick={() => onOpenComp?.(comp.id)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 3,
                        border: 'none',
                        background: 'transparent',
                        color: 'inherit',
                        padding: 0,
                        cursor: 'pointer',
                      }}
                      title={`Open ${comp.name} in Live Match`}
                    >
                      <div className={`v6-unit-frame sm v6-cost-${champion.cost === 7 ? 7 : Math.min(5, Math.max(1, champion.cost))}`}>
                        <img src={champion.icon} alt={champion.name} />
                      </div>
                      <span style={{ fontSize: 11, color: '#e2e8f0', whiteSpace: 'nowrap' }}>{champion.name}</span>
                    </button>
                  ))}
                </div>
                {selectedInfo.comps.length > 0 && (
                  <div className="v6-row" style={{ gap: 12 }}>
                    {selectedInfo.comps.slice(0, 2).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onOpenComp?.(c.id)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#cbd5e1',
                          fontSize: 12,
                          padding: 0,
                          cursor: 'pointer',
                        }}
                      >
                        {c.name}{' '}
                        <span className="v6-num" style={{ color: '#34d399', fontWeight: 600 }}>
                          {c.avgPlace.toFixed(2)}
                        </span>{' '}
                        →
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Inline collapsible component slot swapper */}
          {swapSlot && (
            <div className="v6-hero-fg v6-row" style={{ gap: 6, paddingTop: 6, borderTop: '1px solid var(--v6-line-soft)' }}>
              <span className="v6-eyebrow" style={{ marginRight: 6 }}>
                Swap Slot {swapSlot}:
              </span>
              {CORE_8_COMPONENTS.map((cid) => (
                <button
                  key={cid}
                  type="button"
                  className="v6-icon-btn"
                  aria-pressed={(swapSlot === 'A' ? matrixSlotA : matrixSlotB) === cid}
                  onClick={() => handleSwapComponent(cid)}
                  title={COMPONENT_SHORT[cid]}
                >
                  <img src={snapshot.items[cid]?.icon} alt={COMPONENT_SHORT[cid]} />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Single-Row Mode & Filter Toolbar */}
      <div className="v6-toolbar">
        <div className="v6-row" role="tablist" aria-label="Items view mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'tierlist'}
            aria-pressed={viewMode === 'tierlist'}
            className="v6-pill"
            onClick={() => setViewMode('tierlist')}
          >
            <Layers size={12} style={{ verticalAlign: -2, marginRight: 5 }} />
            All Item Tier List ({rankedItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'matrix'}
            aria-pressed={viewMode === 'matrix'}
            className="v6-pill"
            onClick={() => setViewMode('matrix')}
          >
            <Grid size={12} style={{ verticalAlign: -2, marginRight: 5 }} />
            8×8 Matrix
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'component'}
            aria-pressed={viewMode === 'component'}
            className="v6-pill"
            onClick={() => setViewMode('component')}
          >
            <List size={12} style={{ verticalAlign: -2, marginRight: 5 }} />
            By Component
          </button>
        </div>

        <div className="v6-row" style={{ gap: 6 }}>
          {viewMode === 'matrix' && (
            <>
              <button type="button" className="v6-pill" aria-pressed={matrixFilter === 'ALL'} onClick={() => setMatrixFilter('ALL')}>
                All (36)
              </button>
              <button type="button" className="v6-pill" aria-pressed={matrixFilter === 'S'} onClick={() => setMatrixFilter('S')}>
                S-Tier
              </button>
              <button type="button" className="v6-pill" aria-pressed={matrixFilter === 'BIS'} onClick={() => setMatrixFilter('BIS')}>
                BiS Meta
              </button>
            </>
          )}

          {viewMode === 'component' && (
            <>
              <button
                type="button"
                className="v6-pill"
                aria-pressed={selectedCompFilter === 'ALL'}
                onClick={() => setSelectedCompFilter('ALL')}
              >
                All
              </button>
              {BASE_COMPONENTS.map((cid) => (
                <button
                  key={cid}
                  type="button"
                  className="v6-icon-btn"
                  aria-pressed={selectedCompFilter === cid}
                  onClick={() => setSelectedCompFilter(selectedCompFilter === cid ? 'ALL' : cid)}
                  title={COMPONENT_SHORT[cid]}
                >
                  <img src={snapshot.items[cid]?.icon} alt={COMPONENT_SHORT[cid]} />
                </button>
              ))}
            </>
          )}

          {viewMode !== 'matrix' && (
            <>
              <button
                type="button"
                className="v6-pill"
                aria-pressed={benchOnly}
                onClick={() => setBenchOnly((v) => !v)}
                title="Show only items craftable from your Live Match bench"
              >
                <Sparkles size={11} style={{ verticalAlign: -1, marginRight: 4 }} />
                Bench ({liveCraftableIds.size})
              </button>
              <div className="v6-search">
                <Search size={13} />
                <input
                  type="search"
                  placeholder="Search item..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search items"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* MODE 1: ALL-ITEM TIER LIST (Craftable, Radiant, Artifact, Emblem, Support) */}
      {viewMode === 'tierlist' && (
        <>
          <div className="v6-toolbar" style={{ paddingTop: 8, paddingBottom: 8 }}>
            <div className="v6-row" role="group" aria-label="Item category filter">
              {(['all', 'craftable', 'radiant', 'artifact', 'emblem', 'support'] as ItemTierCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className="v6-pill"
                  aria-pressed={category === cat}
                  onClick={() => setCategory(cat)}
                >
                  {CATEGORY_LABELS[cat]} ({categoryCounts[cat]})
                </button>
              ))}
            </div>
            <div className="v6-row" role="group" aria-label="Item tier filter">
              <button type="button" className="v6-pill" aria-pressed={tierFilter === 'ALL'} onClick={() => setTierFilter('ALL')}>
                All Tiers
              </button>
              {TIER_ORDER.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="v6-pill"
                  aria-pressed={tierFilter === t}
                  onClick={() => setTierFilter(tierFilter === t ? 'ALL' : t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="v6-tier-shelves">
            {TIER_ORDER.map((tier) => {
              const list = tierGroups[tier];
              if (list.length === 0) return null;
              return (
                <section key={tier} className="v6-tier-band" aria-label={`${tier} Tier Items`}>
                  <div className="v6-row" style={{ gap: 8 }}>
                    <span className={`v6-tier ${tier}`}>{tier}</span>
                    <span className="v6-num" style={{ fontSize: 11, color: 'var(--v6-muted)' }}>
                      {list.length}
                    </span>
                  </div>
                  <div className="v6-shelf-grid">
                    {list.map((it) => {
                      const isSel = selectedItem?.id === it.id;
                      const cat = getNormalizedItemCategory(it);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className={`v6-shelf-item ${isSel ? 'selected' : ''}`}
                          onClick={() => selectItem(it.id)}
                        >
                          <img
                            src={it.icon}
                            alt={it.name}
                            width={36}
                            height={36}
                            loading="lazy"
                            style={{ borderRadius: 7, flex: 'none', background: '#0b0d14' }}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontSize: 12.5,
                                fontWeight: 600,
                                color: '#f8fafc',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {it.name}
                            </div>
                            <div className="v6-row" style={{ gap: 6, marginTop: 2, flexWrap: 'nowrap' }}>
                              <span
                                style={{
                                  fontSize: 10.5,
                                  color: 'var(--v6-muted)',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {cat === 'craftable' && it.recipe
                                  ? `${COMPONENT_SHORT[it.recipe[0]] ?? ''} + ${COMPONENT_SHORT[it.recipe[1]] ?? ''}`
                                  : CATEGORY_LABELS[cat]}
                              </span>
                              {typeof it.avgPlace === 'number' && (
                                <span
                                  className="v6-num"
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    marginLeft: 'auto',
                                    color: tier === 'S' ? '#34d399' : '#cbd5e1',
                                    flex: 'none',
                                  }}
                                >
                                  {it.avgPlace.toFixed(2)}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {/* MODE 2: ICON-ONLY 8×8 MATRIX + FOCUS-DIMMING CROSSHAIR */}
      {viewMode === 'matrix' && (
        <div className="v6-matrix-split">
          <div>
            <div
              className="v6-matrix-grid"
              onMouseLeave={() => setHoveredCell(null)}
              role="grid"
              aria-label="8 by 8 item recipe matrix"
            >
              <div aria-hidden="true" style={{ textAlign: 'center', color: 'var(--v6-muted)', fontSize: 12 }}>
                +
              </div>
              {CORE_8_COMPONENTS.map((colId, cIdx) => (
                <button
                  key={`col-${colId}`}
                  type="button"
                  className={`v6-matrix-axis ${matrixSlotB === colId || hoveredCell?.c === cIdx ? 'active' : ''}`}
                  title={COMPONENT_SHORT[colId]}
                  onClick={() => {
                    const hit = craftableByPair.get(`${matrixSlotA}|${colId}`);
                    if (hit) setSelectedItemId(hit.id);
                    setSideTab('slotB');
                  }}
                >
                  <img src={snapshot.items[colId]?.icon} alt={COMPONENT_SHORT[colId]} />
                </button>
              ))}

              {CORE_8_COMPONENTS.map((rowId, rIdx) => (
                <div key={`row-${rowId}`} style={{ display: 'contents' }}>
                  <button
                    type="button"
                    className={`v6-matrix-axis ${matrixSlotA === rowId || hoveredCell?.r === rIdx ? 'active' : ''}`}
                    title={COMPONENT_SHORT[rowId]}
                    onClick={() => {
                      const hit = craftableByPair.get(`${rowId}|${matrixSlotB}`);
                      if (hit) setSelectedItemId(hit.id);
                      setSideTab('slotA');
                    }}
                  >
                    <img src={snapshot.items[rowId]?.icon} alt={COMPONENT_SHORT[rowId]} />
                  </button>
                  {CORE_8_COMPONENTS.map((colId, cIdx) => {
                    const it = craftableByPair.get(`${rowId}|${colId}`);
                    if (!it) return <div key={`${rIdx}-${cIdx}`} />;
                    const isExact = rowId === matrixSlotA && colId === matrixSlotB;
                    const isMirror = !isExact && rowId === matrixSlotB && colId === matrixSlotA;
                    const isHovered = hoveredCell?.r === rIdx && hoveredCell?.c === cIdx;
                    const inCross = hoveredCell ? hoveredCell.r === rIdx || hoveredCell.c === cIdx : true;
                    const passesFilter =
                      matrixFilter === 'ALL' ||
                      (matrixFilter === 'S' && tierMap[it.id] === 'S') ||
                      (matrixFilter === 'BIS' && bisItemIds.has(it.id));

                    const cls = [
                      'v6-matrix-cell',
                      isExact ? 'selected' : '',
                      isMirror ? 'mirror' : '',
                      isHovered ? 'hovered' : '',
                      hoveredCell && !inCross ? 'dimmed' : '',
                      !passesFilter ? 'filtered-out' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return (
                      <button
                        key={`${rIdx}-${cIdx}`}
                        type="button"
                        className={cls}
                        title={`${it.name} (${COMPONENT_SHORT[rowId]} + ${COMPONENT_SHORT[colId]})`}
                        onMouseEnter={() => setHoveredCell({ r: rIdx, c: cIdx })}
                        onFocus={() => setHoveredCell({ r: rIdx, c: cIdx })}
                        onClick={() => selectItem(it.id)}
                      >
                        <img src={it.icon} alt={it.name} loading="lazy" />
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="v6-num" style={{ marginTop: 12, fontSize: 11.5, color: 'var(--v6-muted)' }}>
              {hoveredItem
                ? `${hoveredItem.name} · ${COMPONENT_SHORT[hoveredItem.recipe?.[0] ?? ''] ?? ''} + ${COMPONENT_SHORT[hoveredItem.recipe?.[1] ?? ''] ?? ''} · ${(hoveredItem.avgPlace ?? 4.1).toFixed(2)} AVG`
                : `${selectedItem?.name ?? ''} · Click any icon to inspect best holders & slam timing`}
            </div>
          </div>

          {/* Frameless Right Companion Hairline List */}
          <div>
            <div style={{ borderBottom: '1px solid var(--v6-line-soft)', marginBottom: 6 }}>
              <button type="button" className="v6-utab" aria-selected={sideTab === 'slotA'} onClick={() => setSideTab('slotA')}>
                <img src={snapshot.items[matrixSlotA]?.icon} alt="" style={{ width: 16, height: 16, borderRadius: 3 }} />
                {COMPONENT_SHORT[matrixSlotA]}
              </button>
              <button type="button" className="v6-utab" aria-selected={sideTab === 'slotB'} onClick={() => setSideTab('slotB')}>
                <img src={snapshot.items[matrixSlotB]?.icon} alt="" style={{ width: 16, height: 16, borderRadius: 3 }} />
                {COMPONENT_SHORT[matrixSlotB]}
              </button>
              <button type="button" className="v6-utab" aria-selected={sideTab === 'topS'} onClick={() => setSideTab('topS')}>
                ★ Top S
              </button>
            </div>

            <div>
              {matrixSideItems.map((it) => {
                const partner =
                  sideTab === 'topS'
                    ? it.recipe?.[1]
                    : it.recipe?.[0] === (sideTab === 'slotA' ? matrixSlotA : matrixSlotB)
                      ? it.recipe?.[1]
                      : it.recipe?.[0];
                const isSel = selectedItem?.id === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    className={`v6-hairline-row ${isSel ? 'active' : ''}`}
                    onClick={() => selectItem(it.id)}
                  >
                    <div className="v6-row" style={{ gap: 10, flexWrap: 'nowrap', minWidth: 0 }}>
                      <img src={it.icon} alt={it.name} style={{ width: 32, height: 32, borderRadius: 6, flex: 'none' }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#f8fafc' }}>{it.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--v6-muted)' }}>{getEnrichedItemStat(it, snapshot.items)}</div>
                      </div>
                    </div>
                    <div className="v6-row" style={{ gap: 12, flexWrap: 'nowrap', flex: 'none' }}>
                      {partner && snapshot.items[partner] && (
                        <img
                          src={snapshot.items[partner].icon}
                          alt={COMPONENT_SHORT[partner] ?? ''}
                          title={`+ ${COMPONENT_SHORT[partner] ?? ''}`}
                          style={{ width: 22, height: 22, borderRadius: 4, opacity: 0.88 }}
                        />
                      )}
                      <span
                        className="v6-num"
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: (it.avgPlace ?? 4.5) <= 3.92 ? '#34d399' : '#cbd5e1',
                          minWidth: 36,
                          textAlign: 'right',
                        }}
                      >
                        {(it.avgPlace ?? 4.2).toFixed(2)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: SEAMLESS HAIRLINE BY-COMPONENT LIST */}
      {viewMode === 'component' && (
        <div style={{ padding: '4px 0 32px' }}>
          {byComponentItems.map((it) => {
            const tier = tierMap[it.id] ?? 'B';
            const holders = findHoldersAndCompsForItem(it, snapshot).holders.slice(0, 3);
            return (
              <div
                key={it.id}
                className={`v6-hairline-row ${selectedItem?.id === it.id ? 'active' : ''}`}
                style={{ padding: '11px 28px', cursor: 'pointer' }}
                onClick={() => selectItem(it.id)}
              >
                <div className="v6-row" style={{ gap: 12, minWidth: 220, flex: 1 }}>
                  <span className={`v6-tier sm ${tier}`}>{tier}</span>
                  <img src={it.icon} alt={it.name} style={{ width: 34, height: 34, borderRadius: 7 }} />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: '#f8fafc' }}>{it.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--v6-muted)' }}>{getEnrichedItemStat(it, snapshot.items)}</div>
                  </div>
                </div>

                <div className="v6-row" style={{ gap: 6, flex: 'none' }}>
                  {it.recipe?.[0] && (
                    <img src={snapshot.items[it.recipe[0]]?.icon} alt="" style={{ width: 22, height: 22, borderRadius: 4 }} />
                  )}
                  <span style={{ color: 'var(--v6-muted)', fontSize: 11 }}>+</span>
                  {it.recipe?.[1] && (
                    <img src={snapshot.items[it.recipe[1]]?.icon} alt="" style={{ width: 22, height: 22, borderRadius: 4 }} />
                  )}
                </div>

                <span
                  className="v6-num"
                  style={{
                    fontSize: 13.5,
                    fontWeight: 700,
                    color: tier === 'S' ? '#34d399' : '#e2e8f0',
                    minWidth: 54,
                    textAlign: 'right',
                  }}
                >
                  {(it.avgPlace ?? 4.2).toFixed(2)}
                </span>

                <div className="v6-row" style={{ gap: 6, minWidth: 116, justifyContent: 'flex-end' }}>
                  {holders.map(({ champion, comp }) => (
                    <button
                      key={champion.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenComp?.(comp.id);
                      }}
                      title={`${champion.name} (${comp.name})`}
                      style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
                    >
                      <img
                        src={champion.icon}
                        alt={champion.name}
                        style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid var(--v6-line)' }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Click-to-Inspect Item Drawer (Visible even when scrolled down!) */}
      {inspectorOpen && selectedItem && selectedCoaching && (
        <aside className="v6-inspector" role="dialog" aria-label={`${selectedItem.name} item guide`}>
          <div className="v6-inspector-head">
            <div className="v6-row" style={{ gap: 10, minWidth: 0, flex: 1, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
              <img
                src={selectedItem.icon}
                alt={selectedItem.name}
                style={{ width: 42, height: 42, borderRadius: 8, border: '1.5px solid var(--v6-accent)', flexShrink: 0 }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="v6-row" style={{ gap: 8 }}>
                  <span className={`v6-tier sm ${selectedTier}`}>{selectedTier}</span>
                  <strong className="v6-disp" style={{ fontSize: 17, color: '#fff' }}>
                    {selectedItem.name}
                  </strong>
                  {typeof selectedItem.avgPlace === 'number' && (
                    <span className="v6-num" style={{ fontSize: 12.5, fontWeight: 700, color: '#34d399' }}>
                      {selectedItem.avgPlace.toFixed(2)} AVG
                    </span>
                  )}
                  {selectedItem.recipe && selectedItem.recipe.length === 2 && (
                    <span className="v6-row" style={{ gap: 4 }}>
                      <img src={snapshot.items[selectedItem.recipe[0]]?.icon} alt="" style={{ width: 18, height: 18, borderRadius: 4 }} />
                      <span style={{ fontSize: 10, color: 'var(--v6-muted)' }}>+</span>
                      <img src={snapshot.items[selectedItem.recipe[1]]?.icon} alt="" style={{ width: 18, height: 18, borderRadius: 4 }} />
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--v6-muted)', marginTop: 2 }}>
                  {selectedCoaching.roleFit} · {getEnrichedItemStat(selectedItem, snapshot.items)}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="v6-icon-btn"
              style={{ flexShrink: 0 }}
              onClick={() => setInspectorOpen(false)}
              aria-label="Close item inspector"
            >
              <X size={16} />
            </button>
          </div>

          <div className="v6-inspector-grid">
            {/* Col 1: Who it's good on */}
            <div>
              <div className="v6-eyebrow" style={{ marginBottom: 8 }}>
                Best Champions · Tap to Pin Comp
              </div>
              <div className="v6-row" style={{ gap: 12 }}>
                {selectedInfo.holders.map(({ champion, comp }) => {
                  const cost = champion.cost === 7 ? 7 : Math.min(5, Math.max(1, champion.cost));
                  return (
                    <button
                      key={champion.id}
                      type="button"
                      onClick={() => {
                        setInspectorOpen(false);
                        onOpenComp?.(comp.id);
                      }}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                        border: 'none',
                        background: 'transparent',
                        color: 'inherit',
                        padding: 0,
                        cursor: 'pointer',
                      }}
                    >
                      <div className={`v6-unit-frame sm v6-cost-${cost}`}>
                        <img src={champion.icon} alt={champion.name} />
                      </div>
                      <span style={{ fontSize: 11.5, fontWeight: 600, color: '#fff' }}>{champion.name}</span>
                      <span style={{ fontSize: 10, color: 'var(--v6-muted)', maxWidth: 82, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {comp.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Col 2: When to slam */}
            <div>
              <div className="v6-eyebrow" style={{ marginBottom: 8 }}>
                When to Slam
              </div>
              <div className="v6-coach-line">{selectedCoaching.whenToSlam}</div>
            </div>

            {/* Col 3: Best paired items & comps */}
            <div>
              <div className="v6-eyebrow" style={{ marginBottom: 8 }}>
                Pairs Best With
              </div>
              {selectedCoaching.pairedItems.length > 0 ? (
                <div className="v6-row" style={{ gap: 8, marginBottom: 10 }}>
                  {selectedCoaching.pairedItems.map((pair) => (
                    <button
                      key={pair.id}
                      type="button"
                      className="v6-recipe-inline"
                      onClick={() => selectItem(pair.id)}
                      style={{ border: 'none', color: '#e2e8f0', fontSize: 11.5, cursor: 'pointer' }}
                    >
                      <img className="main" src={pair.icon} alt={pair.name} />
                      <span>{pair.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--v6-muted)', marginBottom: 10 }}>
                  Flexible standalone slam on core carries or tanks.
                </div>
              )}
              {selectedInfo.comps[0] && (
                <button
                  type="button"
                  className="v6-btn v6-btn-primary"
                  onClick={() => {
                    setInspectorOpen(false);
                    onOpenComp?.(selectedInfo.comps[0].id);
                  }}
                >
                  Pin {selectedInfo.comps[0].name} →
                </button>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
