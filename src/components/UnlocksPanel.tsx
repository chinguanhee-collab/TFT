import { useState, useMemo } from 'react';
import { Lock, Search } from 'lucide-react';
import type { SetSnapshot } from '../types/tft';
import { SET_19_UNLOCKS } from '../data/set19-rules';
import { ChampIcon } from './ChampIcon';

interface UnlocksPanelProps {
  snapshot: SetSnapshot;
}

const COSTS = [0, 1, 2, 3, 4, 5, 7];

export function UnlocksPanel({ snapshot }: UnlocksPanelProps) {
  const [costFilter, setCostFilter] = useState(0);
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(SET_19_UNLOCKS)
      .map((rule) => ({ rule, champ: snapshot.champions[rule.championId] }))
      .filter((x) => {
        if (!x.champ) return false;
        if (costFilter !== 0 && x.champ.cost !== costFilter) return false;
        if (q) {
          return (
            x.champ.name.toLowerCase().includes(q) ||
            x.rule.shortRule.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.champ.cost - b.champ.cost || a.champ.name.localeCompare(b.champ.name));
  }, [snapshot.champions, costFilter, query]);

  return (
    <div>
      <div className="hv-filter-bar">
        <div className="hv-filter-group">
          {COSTS.map((c) => (
            <button
              key={c}
              type="button"
              className="hv-pill"
              aria-pressed={costFilter === c}
              onClick={() => setCostFilter(c)}
            >
              {c === 0 ? 'All 32 Unlocks' : `${c}-Cost`}
            </button>
          ))}
        </div>

        <div className="hv-search-wrap">
          <Search size={13} />
          <input
            type="search"
            className="hv-search"
            placeholder="Champion or trigger..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="hv-unlock-grid">
        {list.map(({ rule, champ }) => (
          <div key={rule.championId} className="hv-unlock-card">
            <ChampIcon champion={champ} size={44} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <strong style={{ fontSize: 13 }}>{champ.name}</strong>
                <div style={{ display: 'flex', gap: 4 }}>
                  <span className="hv-tag mono">{champ.cost}g</span>
                  {rule.minLevel > 1 && <span className="hv-tag warn mono">Lvl {rule.minLevel}+</span>}
                </div>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Lock size={11} color="var(--amethyst-400)" style={{ flex: 'none' }} />
                <span>{rule.shortRule}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
