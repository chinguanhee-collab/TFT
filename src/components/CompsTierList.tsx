import { useState, useMemo } from 'react';
import {
  Search,
  Pin,
  PinOff,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  TrendingDown,
  Lock,
} from 'lucide-react';
import type { CompStyle, LiveGameState, MetaComp, SetSnapshot, TierRank } from '../types/tft';
import { SET_19_UNLOCKS } from '../data/set19-rules';
import { scoreCompMatch } from '../engine/advisorEngine';
import { ChampIcon } from './ChampIcon';
import { ItemIcon } from './ItemIcon';
import { HexBoard } from './HexBoard';

interface CompsTierListProps {
  snapshot: SetSnapshot;
  gameState: LiveGameState;
  onPinComp: (compId: string | null) => void;
  onOpenInOverlay: (compId: string) => void;
}

const TIERS: ('ALL' | TierRank)[] = ['ALL', 'S', 'A', 'B', 'C'];
const STYLES: ('ALL' | CompStyle)[] = ['ALL', 'Lvl 5', 'Lvl 6', 'Lvl 7', 'Fast 8', 'Fast 9'];

export function CompsTierList({
  snapshot,
  gameState,
  onPinComp,
  onOpenInOverlay,
}: CompsTierListProps) {
  const [tierFilter, setTierFilter] = useState<'ALL' | TierRank>('ALL');
  const [styleFilter, setStyleFilter] = useState<'ALL' | CompStyle>('ALL');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(snapshot.comps[0]?.id ?? null);

  const ownedSet = useMemo(() => new Set(gameState.units.map((u) => u.championId)), [gameState.units]);

  const scoredComps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.comps
      .filter((c) => {
        if (tierFilter !== 'ALL' && c.tier !== tierFilter) return false;
        if (styleFilter !== 'ALL' && c.style !== styleFilter) return false;
        if (q) {
          const inName = c.name.toLowerCase().includes(q);
          const inUnits = c.units.some((uId) =>
            snapshot.champions[uId]?.name.toLowerCase().includes(q)
          );
          const inTraits = c.coreTraits.some((t) =>
            snapshot.traits[t.traitId]?.name.toLowerCase().includes(q)
          );
          return inName || inUnits || inTraits;
        }
        return true;
      })
      .map((comp) => ({
        comp,
        rec: scoreCompMatch(comp, gameState, snapshot),
      }));
  }, [snapshot, gameState, tierFilter, styleFilter, query]);

  const getBuildMap = (comp: MetaComp) => {
    const m = new Map<string, string[]>();
    for (const b of comp.builds) m.set(b.championId, b.items);
    return m;
  };

  return (
    <div>
      {/* Clean Filter Bar */}
      <div className="hv-filter-bar">
        <div className="hv-filter-group" role="group" aria-label="Filter by tier">
          {TIERS.map((t) => (
            <button
              key={t}
              type="button"
              className="hv-pill"
              aria-pressed={tierFilter === t}
              onClick={() => setTierFilter(t)}
            >
              {t === 'ALL' ? 'All Tiers' : `${t} Tier`}
            </button>
          ))}
        </div>

        <div className="hv-filter-group" role="group" aria-label="Filter by leveling style">
          {STYLES.map((st) => (
            <button
              key={st}
              type="button"
              className="hv-pill"
              aria-pressed={styleFilter === st}
              onClick={() => setStyleFilter(st)}
            >
              {st === 'ALL' ? 'All Styles' : st}
            </button>
          ))}
        </div>

        <div className="hv-search-wrap">
          <Search size={13} />
          <input
            type="search"
            className="hv-search"
            placeholder="Champion, trait, comp..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search comps"
          />
        </div>
      </div>

      {/* Comps Tier List */}
      <div className="hv-comp-list">
        {scoredComps.map(({ comp, rec }) => {
          const isPinned = gameState.pinnedCompId === comp.id;
          const isExpanded = expandedId === comp.id;
          const buildMap = getBuildMap(comp);
          const starSet = new Set(comp.threeStarTargets);

          return (
            <article key={comp.id} className={`hv-comp-card ${isPinned ? 'pinned' : ''}`}>
              <div
                className="hv-comp-row"
                onClick={() => setExpandedId(isExpanded ? null : comp.id)}
              >
                {/* Left: Tier + Name + Style */}
                <div className="hv-comp-id">
                  <span className={`hv-tier ${comp.tier}`}>{comp.tier}</span>
                  <div className="hv-comp-meta">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <h2>{comp.name}</h2>
                      {comp.trend === 'up' && <TrendingUp size={13} color="var(--ok)" aria-label="Rising" />}
                      {comp.trend === 'down' && <TrendingDown size={13} color="var(--danger)" aria-label="Falling" />}
                    </div>
                    <div className="hv-tag-row">
                      <span className="hv-tag">{comp.style}</span>
                      {rec.matchScore >= 52 && (
                        <span className="hv-tag ok mono">{rec.matchScore}% Fit</span>
                      )}
                      {comp.unlocks.length > 0 && (
                        <span className="hv-tag" title="Uses Set 19 Unlockable champions">
                          <Lock size={9} style={{ verticalAlign: -1 }} /> {comp.unlocks.length}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Middle: Unit Portraits + BIS Mini-Items */}
                <div className="hv-comp-units">
                  {comp.units.map((uId) => {
                    const champ = snapshot.champions[uId];
                    if (!champ) return null;
                    const is3Star = starSet.has(uId);
                    return (
                      <ChampIcon
                        key={uId}
                        champion={champ}
                        size={40}
                        stars={is3Star ? 3 : undefined}
                        showStarPip={is3Star}
                        showName
                        owned={ownedSet.has(uId)}
                        items={buildMap.get(uId)}
                        allItems={snapshot.items}
                      />
                    );
                  })}
                </div>

                {/* Right: Ranked Stats (MetaTFT) */}
                <div className="hv-comp-stats">
                  <div className="hv-stat-col">
                    <span className={`hv-stat-val ${comp.avgPlace <= 4.35 ? 'good' : ''}`}>
                      {comp.avgPlace.toFixed(2)}
                    </span>
                    <span className="hv-stat-lbl">Avg</span>
                  </div>
                  <div className="hv-stat-col">
                    <span className="hv-stat-val">{comp.top4Rate}%</span>
                    <span className="hv-stat-lbl">Top 4</span>
                  </div>
                  <div className="hv-stat-col">
                    <span className="hv-stat-val">{comp.winRate}%</span>
                    <span className="hv-stat-lbl">Win</span>
                  </div>
                </div>

                {/* Actions */}
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className={`hv-btn hv-btn-xs ${isPinned ? 'hv-btn-primary' : ''}`}
                    onClick={() => onPinComp(isPinned ? null : comp.id)}
                    title={isPinned ? 'Unpin from Overlay' : 'Pin to Overlay'}
                  >
                    {isPinned ? <PinOff size={12} /> : <Pin size={12} />}
                    {isPinned ? 'Pinned' : 'Pin'}
                  </button>
                  <button
                    type="button"
                    className="hv-btn hv-btn-icon hv-btn-xs"
                    onClick={() => setExpandedId(isExpanded ? null : comp.id)}
                    aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                    aria-expanded={isExpanded}
                  >
                    {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                </div>
              </div>

              {/* Expanded Tactical View: 4x7 Hex Board + Carry BIS + Traits + Unlocks */}
              {isExpanded && (
                <div className="hv-comp-expand">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="hv-dock-head">
                      <span className="hv-section-kicker">Optimal Positioning</span>
                      <button
                        type="button"
                        className="hv-btn hv-btn-primary hv-btn-xs"
                        onClick={() => onOpenInOverlay(comp.id)}
                      >
                        Track in Overlay
                      </button>
                    </div>
                    <HexBoard
                      placements={comp.hexBoard}
                      champions={snapshot.champions}
                      items={snapshot.items}
                      ownedChampionIds={ownedSet}
                      large
                    />
                    <div className="hv-icon-wrap">
                      {comp.coreTraits.map((ct) => {
                        const tr = snapshot.traits[ct.traitId];
                        if (!tr) return null;
                        return (
                          <span key={ct.traitId} className="hv-trait-chip active" title={tr.shortEffect}>
                            <img src={tr.icon} alt="" />
                            <span>{tr.name}</span>
                            <span className="mono" style={{ color: 'var(--amethyst-300)' }}>{ct.count}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="hv-builds-col">
                    <span className="hv-section-kicker">Core Carry & Tank BIS</span>
                    {comp.builds.map((b) => {
                      const champ = snapshot.champions[b.championId];
                      if (!champ) return null;
                      return (
                        <div key={b.championId} className="hv-build-card">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <ChampIcon
                              champion={champ}
                              size={36}
                              stars={starSet.has(b.championId) ? 3 : 2}
                              showStarPip={starSet.has(b.championId)}
                            />
                            <div>
                              <div style={{ fontWeight: 700 }}>{champ.name}</div>
                              <div className="mono" style={{ fontSize: 11, color: 'var(--ok)' }}>
                                Avg {b.avgPlace.toFixed(2)}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 5 }}>
                            {b.items.map((itemId, idx) => {
                              const it = snapshot.items[itemId];
                              return it ? <ItemIcon key={`${itemId}-${idx}`} item={it} size={30} /> : null;
                            })}
                          </div>
                        </div>
                      );
                    })}

                    {comp.unlocks.length > 0 && (
                      <>
                        <span className="hv-section-kicker" style={{ marginTop: 4 }}>
                          <Lock size={11} /> Required Unlocks
                        </span>
                        {comp.unlocks.map((uId) => {
                          const champ = snapshot.champions[uId];
                          const rule = SET_19_UNLOCKS[uId];
                          if (!champ || !rule) return null;
                          return (
                            <div key={uId} className="hv-unlock-row">
                              <ChampIcon champion={champ} size={26} />
                              <div style={{ flex: 1 }}>
                                <strong>{champ.name}</strong>
                                <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>
                                  {rule.shortRule}
                                </span>
                              </div>
                              {rule.minLevel > 1 && (
                                <span className="hv-tag mono">Lvl {rule.minLevel}+</span>
                              )}
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
