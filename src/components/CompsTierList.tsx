import { useState, useMemo } from 'react';
import { Search, ChevronDown, Lock } from 'lucide-react';
import type { LiveGameState, MetaComp, SetSnapshot, TierRank } from '../types/tft';
import { BASE_COMPONENTS, COMPONENT_SHORT, SET_19_UNLOCKS } from '../data/set19-rules';
import { getCompSplashUrl, getCompStarChampion } from '../utils/v6Helpers';

interface CompsTierListProps {
  snapshot: SetSnapshot;
  gameState: LiveGameState;
  design?: 'obsidian' | 'blitz' | 'metatft';
  onPinComp: (compId: string | null) => void;
  onOpenInOverlay: (compId: string) => void;
}

type TierStyleFilter = 'ALL' | 'S' | 'A' | 'B' | 'REROLL' | 'FAST';

export function CompsTierList({
  snapshot,
  gameState,
  design = 'obsidian',
  onPinComp,
  onOpenInOverlay,
}: CompsTierListProps) {
  const [heroCompId, setHeroCompId] = useState<string>(snapshot.comps[0]?.id ?? '');
  const [filter, setFilter] = useState<TierStyleFilter>('ALL');
  const [compIconFilter, setCompIconFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(snapshot.comps[0]?.id ?? null);

  const heroComp = useMemo(
    () => snapshot.comps.find((c) => c.id === heroCompId) ?? snapshot.comps[0],
    [snapshot.comps, heroCompId]
  );

  const top3 = useMemo(() => snapshot.comps.slice(0, 3), [snapshot.comps]);

  const filteredComps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.comps.filter((c) => {
      if (filter === 'S' && c.tier !== 'S') return false;
      if (filter === 'A' && c.tier !== 'A') return false;
      if (filter === 'B' && c.tier !== 'B') return false;
      if (filter === 'REROLL' && !c.style.startsWith('Lvl')) return false;
      if (filter === 'FAST' && !c.style.startsWith('Fast')) return false;
      if (compIconFilter !== 'ALL') {
        const usesComp = c.builds.some((b) =>
          b.items.some((itemId) => snapshot.items[itemId]?.recipe?.includes(compIconFilter))
        );
        if (!usesComp) return false;
      }
      if (q) {
        const inName = c.name.toLowerCase().includes(q);
        const inUnits = c.units.some((uId) => snapshot.champions[uId]?.name.toLowerCase().includes(q));
        const inTraits = c.coreTraits.some((t) => snapshot.traits[t.traitId]?.name.toLowerCase().includes(q));
        return inName || inUnits || inTraits;
      }
      return true;
    });
  }, [snapshot, filter, compIconFilter, query]);

  const renderUnitTile = (unitId: string, comp: MetaComp, small = false) => {
    const ch = snapshot.champions[unitId];
    if (!ch) return null;
    const build = comp.builds.find((b) => b.championId === unitId);
    const items = build?.items.slice(0, 3) ?? [];
    const isThree = comp.threeStarTargets.includes(unitId);
    const cost = ch.cost === 7 ? 7 : Math.min(5, Math.max(1, ch.cost));

    return (
      <div key={unitId} className="v6-unit" title={`${ch.name} (${ch.cost}g)`}>
        <div className="v6-unit-stars">{isThree ? '★★★' : ''}</div>
        <div className={`v6-unit-frame ${small ? 'sm' : ''} v6-cost-${cost}`}>
          <img src={ch.icon} alt={ch.name} loading="lazy" />
        </div>
        <div className="v6-unit-items">
          {items.map((itId, i) => {
            const it = snapshot.items[itId];
            if (!it) return null;
            return <img key={`${itId}-${i}`} src={it.icon} alt={it.name} title={it.name} loading="lazy" />;
          })}
        </div>
        <span className="v6-unit-name">{ch.name}</span>
      </div>
    );
  };

  const renderFramelessHex = (comp: MetaComp) => {
    const map = new Map(comp.hexBoard.map((p) => [`${p.row}-${p.col}`, p]));
    return (
      <div className="v6-hex-grid" role="grid" aria-label={`${comp.name} 4 by 7 positioning`}>
        {[0, 1, 2, 3].map((r) => (
          <div key={r} className={`v6-hex-row ${r % 2 === 1 ? 'odd' : 'even'}`} role="row">
            {[0, 1, 2, 3, 4, 5, 6].map((c) => {
              const u = map.get(`${r}-${c}`);
              const ch = u ? snapshot.champions[u.championId] : null;
              if (!u || !ch) return <div key={c} className="v6-hex" aria-hidden="true" />;
              const cls = u.isCarry ? 'carry' : u.isTank ? 'tank' : 'filled';
              return (
                <div key={c} className={`v6-hex ${cls}`} title={`${ch.name} (${ch.cost}g)`}>
                  <img src={ch.icon} alt={ch.name} loading="lazy" />
                  {u.isCarry && <span className="v6-hex-tag">CARRY</span>}
                  {!u.isCarry && u.isTank && <span className="v6-hex-tag tank">TANK</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  const sAugments = useMemo(
    () => snapshot.augments.filter((a) => a.tier === 'S').slice(0, 3),
    [snapshot.augments]
  );

  return (
    <div>
      {/* Hero Banner: Dual Split S-Tier on Blitz Rail, Full-Bleed Splash on Obsidian Pro / MetaTFT */}
      {design === 'blitz' ? (
        <section className="v6-dual-hero" aria-label="Featured S-Tier Comps">
          {snapshot.comps.slice(0, 2).map((c) => (
            <article key={c.id} className="v6-dual-card">
              <div
                className="v6-hero-bg"
                style={{ backgroundImage: `url('${getCompSplashUrl(c, snapshot.champions)}')`, opacity: 0.54 }}
              />
              <div className="v6-hero-scrim" />
              <div className="v6-hero-fg v6-between">
                <div className="v6-row" style={{ gap: 10 }}>
                  <span className={`v6-tier ${c.tier}`}>{c.tier}</span>
                  <div>
                    <div className="v6-disp" style={{ fontSize: 21, fontWeight: 700, color: '#fff' }}>
                      {c.name}
                    </div>
                    <div className="v6-row" style={{ gap: 8, marginTop: 3 }}>
                      <span className="v6-eyebrow" style={{ color: '#cbd5e1' }}>
                        {c.style}
                      </span>
                      <span className="v6-num" style={{ fontSize: 12, fontWeight: 700, color: '#34d399' }}>
                        {c.avgPlace.toFixed(2)} avg
                      </span>
                      <span className="v6-num" style={{ fontSize: 12, color: '#cbd5e1' }}>
                        {c.top4Rate}% Top 4
                      </span>
                    </div>
                  </div>
                </div>
                <button type="button" className="v6-btn v6-btn-primary" onClick={() => onOpenInOverlay(c.id)}>
                  Pin Live →
                </button>
              </div>
              <div className="v6-hero-fg v6-roster-strip" style={{ gap: 7 }}>
                {c.units.map((u) => renderUnitTile(u, c, true))}
              </div>
            </article>
          ))}
        </section>
      ) : (
        heroComp && (
          <section className="v6-hero" aria-label="Featured S-Tier Comp">
            <div
              className="v6-hero-bg"
              style={{ backgroundImage: `url('${getCompSplashUrl(heroComp, snapshot.champions)}')` }}
            />
            <div className="v6-hero-scrim" />

            <div className="v6-hero-fg v6-between" style={{ alignItems: 'flex-start' }}>
              <div>
                <div className="v6-row" style={{ gap: 10, marginBottom: 8 }}>
                  <span className={`v6-tier ${heroComp.tier}`}>{heroComp.tier}</span>
                  <span className="v6-eyebrow" style={{ color: '#e2e8f0' }}>
                    {heroComp.style}
                  </span>
                  <span className="v6-num" style={{ fontSize: 13, fontWeight: 700, color: '#34d399' }}>
                    {heroComp.avgPlace.toFixed(2)} AVG
                  </span>
                  <span className="v6-num" style={{ fontSize: 13, color: '#cbd5e1' }}>
                    {heroComp.top4Rate}% TOP 4
                  </span>
                </div>
                <h1 className="v6-hero-title">{heroComp.name}</h1>
              </div>

              <div className="v6-row" style={{ gap: 8 }}>
                <button type="button" className="v6-btn v6-btn-primary" onClick={() => onOpenInOverlay(heroComp.id)}>
                  Pin to Live →
                </button>
                <button
                  type="button"
                  className="v6-btn"
                  onClick={() => setExpandedId(expandedId === heroComp.id ? null : heroComp.id)}
                >
                  Board &amp; Recipes
                </button>
              </div>
            </div>

            <div className="v6-hero-fg v6-roster-strip" style={{ gap: 10 }}>
              {heroComp.units.map((u) => renderUnitTile(u, heroComp, false))}
            </div>

            <div className="v6-hero-fg v6-row" style={{ gap: 8 }}>
              {top3.map((c) => {
                const star = getCompStarChampion(c, snapshot.champions);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className="v6-hero-pick"
                    aria-pressed={heroComp.id === c.id}
                    onClick={() => setHeroCompId(c.id)}
                  >
                    {star && <img src={star.icon} alt="" />}
                    <span>{c.name}</span>
                    <span className="v6-num" style={{ fontSize: 10.5, opacity: 0.78 }}>
                      {c.avgPlace.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )
      )}

      {/* Single-Row Visual Filter Bar (Tiers + Styles + 8 Component Icons + Search) */}
      <div className="v6-toolbar">
        <div className="v6-row" role="group" aria-label="Filter comps by tier or style" style={{ gap: 5 }}>
          {(
            [
              ['ALL', `All (${snapshot.comps.length})`],
              ['S', 'S Tier'],
              ['A', 'A Tier'],
              ['B', 'B Tier'],
              ['REROLL', 'Reroll'],
              ['FAST', 'Fast 8/9'],
            ] as [TierStyleFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="v6-pill"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="v6-row" style={{ gap: 5 }}>
          <button
            type="button"
            className="v6-pill"
            aria-pressed={compIconFilter === 'ALL'}
            onClick={() => setCompIconFilter('ALL')}
          >
            Any Item
          </button>
          {BASE_COMPONENTS.filter((id) => !id.includes('Spatula') && !id.includes('FryingPan')).map((cid) => (
            <button
              key={cid}
              type="button"
              className="v6-icon-btn"
              aria-pressed={compIconFilter === cid}
              onClick={() => setCompIconFilter(compIconFilter === cid ? 'ALL' : cid)}
              title={`Filter comps using ${COMPONENT_SHORT[cid]}`}
            >
              <img src={snapshot.items[cid]?.icon} alt={COMPONENT_SHORT[cid]} />
            </button>
          ))}
          <div className="v6-search" style={{ marginLeft: 4 }}>
            <Search size={13} />
            <input
              type="search"
              placeholder="Comp or unit..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search comps"
            />
          </div>
        </div>
      </div>

      {/* Full-Width Expandable Comp Tier List */}
      <section className="v6-comp-list" aria-label="Meta Comps Tier List">
        {filteredComps.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--v6-muted)' }}>
            No comps match that filter.{' '}
            <button
              type="button"
              className="v6-btn"
              style={{ marginLeft: 8 }}
              onClick={() => {
                setFilter('ALL');
                setCompIconFilter('ALL');
                setQuery('');
              }}
            >
              Show All
            </button>
          </div>
        ) : (
          filteredComps.map((comp) => {
            const isOpen = expandedId === comp.id;
            const isPinned = gameState.pinnedCompId === comp.id;
            const opener = comp.units.slice(0, 4);
            const unlockCount = comp.units.filter((u) => Boolean(SET_19_UNLOCKS[u])).length;

            return (
              <article key={comp.id} className="v6-comp-row">
                <div
                  className="v6-row-splash"
                  style={{ backgroundImage: `url('${getCompSplashUrl(comp, snapshot.champions)}')` }}
                />

                <button
                  type="button"
                  className="v6-comp-head"
                  aria-expanded={isOpen}
                  onClick={() => setExpandedId(isOpen ? null : comp.id)}
                >
                  <div className="v6-row" style={{ gap: 12, flexWrap: 'nowrap', minWidth: 0 }}>
                    <span className={`v6-tier ${comp.tier as TierRank}`}>{comp.tier}</span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        className="v6-disp"
                        style={{
                          fontSize: 15.5,
                          fontWeight: 700,
                          color: '#fff',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {comp.name}
                      </div>
                      <div className="v6-row" style={{ gap: 6, marginTop: 3, flexWrap: 'nowrap' }}>
                        <span className="v6-eyebrow" style={{ color: '#cbd5e1', whiteSpace: 'nowrap', flex: 'none' }}>
                          {comp.style}
                        </span>
                        {comp.coreTraits.slice(0, 2).map((t) => (
                          <span
                            key={t.traitId}
                            style={{
                              fontSize: 11,
                              color: 'var(--v6-muted)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {t.count} {snapshot.traits[t.traitId]?.name ?? ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="v6-roster-strip">{comp.units.map((u) => renderUnitTile(u, comp, false))}</div>

                  <div className="v6-row" style={{ justifyContent: 'flex-end', gap: 18, flexWrap: 'nowrap' }}>
                    <div style={{ textAlign: 'right' }}>
                      <div className="v6-num" style={{ fontSize: 15, fontWeight: 700, color: '#34d399' }}>
                        {comp.avgPlace.toFixed(2)}
                      </div>
                      <div className="v6-eyebrow" style={{ fontSize: 9.5 }}>
                        Avg
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="v6-num" style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>
                        {comp.top4Rate}%
                      </div>
                      <div className="v6-eyebrow" style={{ fontSize: 9.5 }}>
                        Top 4
                      </div>
                    </div>
                  </div>

                  <ChevronDown
                    size={16}
                    style={{
                      color: isOpen ? '#ffffff' : 'var(--v6-muted)',
                      transform: isOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 150ms ease',
                      justifySelf: 'end',
                    }}
                  />
                </button>

                {isOpen && (
                  <div className="v6-drawer">
                    <div>
                      <div className="v6-eyebrow" style={{ marginBottom: 10 }}>
                        Positioning (4 × 7)
                      </div>
                      {renderFramelessHex(comp)}
                    </div>

                    <div>
                      <div className="v6-eyebrow" style={{ marginBottom: 10 }}>
                        Carry Item Recipes
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {comp.builds.slice(0, 3).map((b) => {
                          const ch = snapshot.champions[b.championId];
                          if (!ch) return null;
                          return (
                            <div
                              key={b.championId}
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 6,
                                paddingBottom: 10,
                                borderBottom: '1px solid var(--v6-line-soft)',
                              }}
                            >
                              <div className="v6-row" style={{ gap: 7 }}>
                                <img src={ch.icon} alt={ch.name} style={{ width: 22, height: 22, borderRadius: 5 }} />
                                <span style={{ fontSize: 12.5, fontWeight: 700 }}>{ch.name}</span>
                              </div>
                              <div className="v6-row" style={{ gap: 6 }}>
                                {b.items.slice(0, 3).map((itId, idx) => {
                                  const it = snapshot.items[itId];
                                  if (!it) return null;
                                  const rec = it.recipe;
                                  return (
                                    <span key={`${itId}-${idx}`} className="v6-recipe-inline" title={it.name}>
                                      <img className="main" src={it.icon} alt={it.name} />
                                      {rec && rec.length === 2 && (
                                        <>
                                          <span style={{ fontSize: 10, color: 'var(--v6-muted)' }}>=</span>
                                          <img className="sub" src={snapshot.items[rec[0]]?.icon} alt="" />
                                          <span style={{ fontSize: 10, color: 'var(--v6-muted)' }}>+</span>
                                          <img className="sub" src={snapshot.items[rec[1]]?.icon} alt="" />
                                        </>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                      <div>
                        <div className="v6-eyebrow" style={{ marginBottom: 10 }}>
                          Early Opener (Stage 2–3)
                        </div>
                        <div className="v6-row" style={{ gap: 8, marginBottom: 14 }}>
                          {opener.map((u) => {
                            const ch = snapshot.champions[u];
                            if (!ch) return null;
                            const cost = ch.cost === 7 ? 7 : Math.min(5, Math.max(1, ch.cost));
                            return (
                              <div key={u} className="v6-unit">
                                <div className={`v6-unit-frame sm v6-cost-${cost}`}>
                                  <img src={ch.icon} alt={ch.name} loading="lazy" />
                                </div>
                                <span className="v6-unit-name">{ch.name}</span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="v6-eyebrow" style={{ marginBottom: 8 }}>
                          Top S-Tier Augments
                        </div>
                        <div className="v6-row" style={{ gap: 8 }}>
                          {sAugments.map((a) => (
                            <span key={a.id} className="v6-row" style={{ gap: 6, fontSize: 11.5, color: '#e2e8f0' }}>
                              <img src={a.icon} alt="" style={{ width: 22, height: 22, borderRadius: 5, background: '#090b12' }} />
                              <span>{a.name}</span>
                            </span>
                          ))}
                        </div>

                        {unlockCount > 0 && (
                          <div className="v6-row" style={{ gap: 5, marginTop: 10, fontSize: 11.5, color: '#fbbf24' }}>
                            <Lock size={12} />
                            <span>Uses {unlockCount} Set 19 Unlockable unit</span>
                          </div>
                        )}
                      </div>

                      <div className="v6-row" style={{ gap: 8 }}>
                        <button
                          type="button"
                          className="v6-btn v6-btn-primary"
                          style={{ flex: 1 }}
                          onClick={() => {
                            onPinComp(comp.id);
                            onOpenInOverlay(comp.id);
                          }}
                        >
                          {isPinned ? 'Open Pinned in Live Match →' : 'Pin to Live Match →'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
