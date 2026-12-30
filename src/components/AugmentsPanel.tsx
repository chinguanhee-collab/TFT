import { useState, useMemo } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import type { Augment, SetSnapshot, TierRank } from '../types/tft';
import {
  findCompsForAugment,
  getCompSplashUrl,
  inferAugmentRarity,
  type AugmentRarity,
} from '../utils/v6Helpers';

interface AugmentsPanelProps {
  snapshot: SetSnapshot;
  onOpenComp?: (compId: string) => void;
}

const STYLES: ('ALL' | Augment['styleTag'])[] = ['ALL', 'Combat', 'Econ', 'Item', 'Trait', 'Hero'];
const RARITIES: ('ALL' | AugmentRarity)[] = ['ALL', 'Prismatic', 'Gold', 'Silver'];
const TIER_ORDER: TierRank[] = ['S', 'A', 'B', 'C', 'D'];
const AUGMENT_FALLBACK_ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 36'%3E%3Crect width='36' height='36' rx='7' fill='%2312101e'/%3E%3Cpolygon points='18,6 28,12 28,24 18,30 8,24 8,12' fill='none' stroke='%23a78bfa' stroke-width='2'/%3E%3Ccircle cx='18' cy='18' r='3' fill='%23a78bfa'/%3E%3C/svg%3E";

export function AugmentsPanel({ snapshot, onOpenComp }: AugmentsPanelProps) {
  const [style, setStyle] = useState<'ALL' | Augment['styleTag']>('ALL');
  const [rarity, setRarity] = useState<'ALL' | AugmentRarity>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | TierRank>('ALL');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(snapshot.augments[0]?.id ?? '');

  const enrichedAugs = useMemo(
    () =>
      snapshot.augments.map((aug) => ({
        aug,
        rarity: inferAugmentRarity(aug),
      })),
    [snapshot.augments]
  );

  const selectedEntry = useMemo(
    () => enrichedAugs.find((e) => e.aug.id === selectedId) ?? enrichedAugs[0],
    [enrichedAugs, selectedId]
  );

  const matchedComps = useMemo(
    () => (selectedEntry ? findCompsForAugment(selectedEntry.aug, snapshot) : []),
    [selectedEntry, snapshot]
  );

  const heroSplash = useMemo(() => {
    const leadComp = matchedComps[0] ?? snapshot.comps[0];
    return leadComp ? getCompSplashUrl(leadComp, snapshot.champions) : '';
  }, [matchedComps, snapshot.comps, snapshot.champions]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map: Record<TierRank, { aug: Augment; rarity: AugmentRarity }[]> = {
      S: [],
      A: [],
      B: [],
      C: [],
      D: [],
    };
    for (const entry of enrichedAugs) {
      if (style !== 'ALL' && entry.aug.styleTag !== style) continue;
      if (rarity !== 'ALL' && entry.rarity !== rarity) continue;
      if (tierFilter !== 'ALL' && entry.aug.tier !== tierFilter) continue;
      if (q && !entry.aug.name.toLowerCase().includes(q)) continue;
      map[entry.aug.tier].push(entry);
    }
    return map;
  }, [enrichedAugs, style, rarity, tierFilter, query]);

  const totalVisible =
    grouped.S.length + grouped.A.length + grouped.B.length + grouped.C.length + grouped.D.length;

  return (
    <div>
      {/* Unboxed Splash-Lit Augment Spotlight Hero */}
      {selectedEntry && (
        <section className="v6-hero" style={{ minHeight: 162 }} aria-label="Selected augment spotlight">
          {heroSplash && <div className="v6-hero-bg" style={{ backgroundImage: `url('${heroSplash}')` }} />}
          <div className="v6-hero-scrim" />

          <div className="v6-hero-fg v6-between" style={{ alignItems: 'center', gap: 20 }}>
            <div className="v6-row" style={{ gap: 16, alignItems: 'center' }}>
              <img
                src={selectedEntry.aug.icon}
                alt={selectedEntry.aug.name}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = AUGMENT_FALLBACK_ICON;
                }}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 10,
                  border: '2px solid var(--v6-accent)',
                  background: '#090b12',
                  flex: 'none',
                }}
              />
              <div>
                <div className="v6-row" style={{ gap: 10, marginBottom: 4 }}>
                  <span className={`v6-tier sm ${selectedEntry.aug.tier}`}>{selectedEntry.aug.tier}</span>
                  <span className="v6-row" style={{ gap: 5 }}>
                    <span className={`v6-rarity-dot ${selectedEntry.rarity}`} />
                    <span className="v6-eyebrow" style={{ color: '#e2e8f0' }}>
                      {selectedEntry.rarity}
                    </span>
                  </span>
                  <span className="v6-eyebrow">· {selectedEntry.aug.styleTag}</span>
                  <span
                    className="v6-eyebrow"
                    style={{ color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    title="Riot TFT Policy compliant: qualitative tiers only, no raw augment winrates"
                  >
                    <ShieldCheck size={12} /> Riot Compliant
                  </span>
                </div>
                <h1 className="v6-hero-title" style={{ fontSize: 28 }}>
                  {selectedEntry.aug.name}
                </h1>
              </div>
            </div>

            {/* Frameless Best Matching Comps */}
            {matchedComps.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                <span className="v6-eyebrow">Best Synergy Comps · Tap to Pin</span>
                <div className="v6-row" style={{ gap: 12 }}>
                  {matchedComps.map((c) => {
                    const carry = snapshot.champions[c.builds[0]?.championId ?? c.units[0]];
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onOpenComp?.(c.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          border: 'none',
                          background: 'transparent',
                          color: '#f1f5f9',
                          fontSize: 12.5,
                          fontWeight: 600,
                          padding: '3px 0',
                          cursor: 'pointer',
                        }}
                      >
                        {carry && (
                          <img
                            src={carry.icon}
                            alt=""
                            style={{ width: 24, height: 24, borderRadius: 6, border: '1px solid var(--v6-line)' }}
                          />
                        )}
                        <span>{c.name}</span>
                        <span className="v6-num" style={{ color: '#34d399', fontSize: 11.5 }}>
                          {c.avgPlace.toFixed(2)}
                        </span>
                        <span style={{ color: 'var(--v6-muted)' }}>→</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Single-Row Style & Search Toolbar */}
      <div className="v6-toolbar">
        <div className="v6-row" role="group" aria-label="Filter augments by style">
          {STYLES.map((st) => (
            <button
              key={st}
              type="button"
              className="v6-pill"
              aria-pressed={style === st}
              onClick={() => setStyle(st)}
            >
              {st === 'ALL' ? `All (${snapshot.augments.length})` : st}
            </button>
          ))}
        </div>

        <div className="v6-row" style={{ gap: 8 }}>
          <div className="v6-row" role="group" aria-label="Filter augments by rarity" style={{ gap: 5 }}>
            {RARITIES.map((r) => (
              <button
                key={r}
                type="button"
                className="v6-pill"
                aria-pressed={rarity === r}
                onClick={() => setRarity(r)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                {r !== 'ALL' && <span className={`v6-rarity-dot ${r}`} />}
                <span>{r === 'ALL' ? 'Any Rarity' : r}</span>
              </button>
            ))}
          </div>

          <div className="v6-search">
            <Search size={13} />
            <input
              type="search"
              placeholder={`Search ${snapshot.augments.length} augments...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search augments"
            />
          </div>
        </div>
      </div>

      {/* Compact Tier Jump Strip */}
      <div className="v6-toolbar" style={{ paddingTop: 7, paddingBottom: 7 }}>
        <div className="v6-row" role="group" aria-label="Filter augments by tier">
          <button type="button" className="v6-pill" aria-pressed={tierFilter === 'ALL'} onClick={() => setTierFilter('ALL')}>
            All Tiers ({totalVisible})
          </button>
          {TIER_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              className="v6-pill"
              aria-pressed={tierFilter === t}
              onClick={() => setTierFilter(tierFilter === t ? 'ALL' : t)}
            >
              {t} ({grouped[t].length})
            </button>
          ))}
        </div>
        <span className="v6-eyebrow" style={{ opacity: 0.75 }}>
          Qualitative Tiers · Patch {snapshot.patch}
        </span>
      </div>

      {/* Open Hairline S / A / B / C / D Augment Shelves */}
      <div className="v6-tier-shelves">
        {totalVisible === 0 ? (
          <div style={{ padding: '36px 0', textAlign: 'center', color: 'var(--v6-muted)' }}>
            No augments match that filter.{' '}
            <button
              type="button"
              className="v6-btn"
              style={{ marginLeft: 8 }}
              onClick={() => {
                setStyle('ALL');
                setRarity('ALL');
                setTierFilter('ALL');
                setQuery('');
              }}
            >
              Reset
            </button>
          </div>
        ) : (
          TIER_ORDER.map((tier) => {
            const list = grouped[tier];
            if (list.length === 0) return null;
            return (
              <section key={tier} className="v6-tier-band" aria-label={`${tier} Tier Augments`}>
                <div className="v6-row" style={{ gap: 8 }}>
                  <span className={`v6-tier ${tier}`}>{tier}</span>
                  <span className="v6-num" style={{ fontSize: 11, color: 'var(--v6-muted)' }}>
                    {list.length}
                  </span>
                </div>

                <div className="v6-shelf-grid">
                  {list.map(({ aug, rarity: r }) => {
                    const isSel = selectedEntry?.aug.id === aug.id;
                    return (
                      <button
                        key={aug.id}
                        type="button"
                        className={`v6-shelf-item ${isSel ? 'selected' : ''}`}
                        onClick={() => setSelectedId(aug.id)}
                      >
                        <img
                          src={aug.icon}
                          alt={aug.name}
                          width={34}
                          height={34}
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = AUGMENT_FALLBACK_ICON;
                          }}
                          style={{ borderRadius: 7, flex: 'none', background: '#090b12' }}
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
                            {aug.name}
                          </div>
                          <div className="v6-row" style={{ gap: 6, marginTop: 2 }}>
                            <span className={`v6-rarity-dot ${r}`} />
                            <span style={{ fontSize: 10.5, color: 'var(--v6-muted)' }}>
                              {r} · {aug.styleTag}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
