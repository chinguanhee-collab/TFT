import { useState, useMemo } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import type { Augment, SetSnapshot, TierRank } from '../types/tft';

interface AugmentsPanelProps {
  snapshot: SetSnapshot;
}

const STYLES: ('ALL' | Augment['styleTag'])[] = ['ALL', 'Combat', 'Econ', 'Item', 'Trait', 'Hero'];
const TIER_ORDER: TierRank[] = ['S', 'A', 'B', 'C', 'D'];

export function AugmentsPanel({ snapshot }: AugmentsPanelProps) {
  const [style, setStyle] = useState<'ALL' | Augment['styleTag']>('ALL');
  const [query, setQuery] = useState('');

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map: Record<TierRank, Augment[]> = { S: [], A: [], B: [], C: [], D: [] };
    for (const aug of snapshot.augments) {
      if (style !== 'ALL' && aug.styleTag !== style) continue;
      if (q && !aug.name.toLowerCase().includes(q)) continue;
      map[aug.tier].push(aug);
    }
    return map;
  }, [snapshot.augments, style, query]);

  return (
    <div>
      <div className="hv-filter-bar">
        <div className="hv-filter-group">
          {STYLES.map((st) => (
            <button
              key={st}
              type="button"
              className="hv-pill"
              aria-pressed={style === st}
              onClick={() => setStyle(st)}
            >
              {st === 'ALL' ? 'All Types' : st}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="hv-tag ok" title="Riot TFT Policy compliant: qualitative tiers only, no augment winrates">
            <ShieldCheck size={11} style={{ verticalAlign: -2 }} /> Riot Compliant Tiers
          </span>
          <div className="hv-search-wrap">
            <Search size={13} />
            <input
              type="search"
              className="hv-search"
              placeholder="Search augment..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {TIER_ORDER.map((tier) => {
        const list = grouped[tier];
        if (list.length === 0) return null;
        return (
          <section key={tier} className="hv-tier-section">
            <h2 className="hv-tier-heading">
              <span className={`hv-tier sm ${tier}`}>{tier}</span>
              <span>{tier} Tier</span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>({list.length})</span>
            </h2>
            <div className="hv-aug-grid">
              {list.map((aug) => (
                <div key={aug.id} className="hv-aug-card">
                  <img
                    src={aug.icon}
                    alt={aug.name}
                    width={32}
                    height={32}
                    loading="lazy"
                    style={{ borderRadius: 6, border: '1px solid var(--border-subtle)', background: '#090611' }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {aug.name}
                    </div>
                    <span className="hv-tag" style={{ marginTop: 2, display: 'inline-block' }}>{aug.styleTag}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
