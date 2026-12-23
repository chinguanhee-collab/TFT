import { useState, useMemo } from 'react';
import { Search, Sparkles } from 'lucide-react';
import type { LiveGameState, SetSnapshot } from '../types/tft';
import { BASE_COMPONENTS, COMPONENT_SHORT } from '../data/set19-rules';
import { getCraftableFromComponents } from '../engine/itemSolver';
import { ItemIcon } from './ItemIcon';

interface ItemMatrixProps {
  snapshot: SetSnapshot;
  gameState: LiveGameState;
}

export function ItemMatrix({ snapshot, gameState }: ItemMatrixProps) {
  const [selectedComp, setSelectedComp] = useState<string | null>(null);
  const [category, setCategory] = useState<'craftable' | 'emblem' | 'all'>('craftable');
  const [useBenchOnly, setUseBenchOnly] = useState(false);
  const [query, setQuery] = useState('');

  const liveCraftableIds = useMemo(
    () => new Set(getCraftableFromComponents(gameState.components, snapshot.items).map((c) => c.itemId)),
    [gameState.components, snapshot.items]
  );

  const itemsList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(snapshot.items)
      .filter((it) => {
        if (!it.recipe) return false;
        if (category === 'craftable' && it.category !== 'craftable') return false;
        if (category === 'emblem' && it.category !== 'emblem' && it.category !== 'tactician') return false;
        if (selectedComp && !it.recipe.includes(selectedComp)) return false;
        if (useBenchOnly && !liveCraftableIds.has(it.id)) return false;
        if (q && !it.name.toLowerCase().includes(q) && !it.shortStat.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const aLive = liveCraftableIds.has(a.id) ? 0 : 1;
        const bLive = liveCraftableIds.has(b.id) ? 0 : 1;
        if (aLive !== bLive) return aLive - bLive;
        return (a.avgPlace ?? 4.7) - (b.avgPlace ?? 4.7);
      });
  }, [snapshot.items, category, selectedComp, useBenchOnly, liveCraftableIds, query]);

  return (
    <div>
      {/* Component Selector Bar */}
      <div className="hv-filter-bar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
        <div className="hv-component-selector" role="group" aria-label="Filter by base component">
          <button
            type="button"
            className="hv-comp-btn"
            aria-pressed={selectedComp === null}
            onClick={() => setSelectedComp(null)}
          >
            All Components
          </button>
          {BASE_COMPONENTS.map((cId) => {
            const it = snapshot.items[cId];
            if (!it) return null;
            return (
              <button
                key={cId}
                type="button"
                className="hv-comp-btn"
                aria-pressed={selectedComp === cId}
                onClick={() => setSelectedComp(selectedComp === cId ? null : cId)}
              >
                <ItemIcon item={it} size={20} />
                <span>{COMPONENT_SHORT[cId]}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div className="hv-filter-group">
            <button
              type="button"
              className="hv-pill"
              aria-pressed={category === 'craftable'}
              onClick={() => setCategory('craftable')}
            >
              Combat Items (36)
            </button>
            <button
              type="button"
              className="hv-pill"
              aria-pressed={category === 'emblem'}
              onClick={() => setCategory('emblem')}
            >
              Set 19 Emblems
            </button>
            <button
              type="button"
              className="hv-pill"
              aria-pressed={category === 'all'}
              onClick={() => setCategory('all')}
            >
              All Recipes
            </button>
            <button
              type="button"
              className="hv-pill"
              aria-pressed={useBenchOnly}
              onClick={() => setUseBenchOnly((v) => !v)}
            >
              <Sparkles size={11} /> Craftable from My Bench ({liveCraftableIds.size})
            </button>
          </div>

          <div className="hv-search-wrap">
            <Search size={13} />
            <input
              type="search"
              className="hv-search"
              placeholder="Search item or effect..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Item Recipe Grid */}
      {itemsList.length === 0 ? (
        <div
          className="hv-filter-bar"
          style={{ justifyContent: 'center', padding: '28px 16px', flexDirection: 'column', gap: 10 }}
        >
          <span style={{ color: 'var(--text-muted)' }}>No craftable recipes match this filter</span>
          <button
            type="button"
            className="hv-btn hv-btn-xs"
            onClick={() => {
              setSelectedComp(null);
              setUseBenchOnly(false);
              setQuery('');
              setCategory('all');
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="hv-item-grid">
          {itemsList.map((item) => {
            const isLiveCraftable = liveCraftableIds.has(item.id);
            const c1 = item.recipe ? snapshot.items[item.recipe[0]] : null;
            const c2 = item.recipe ? snapshot.items[item.recipe[1]] : null;

            return (
              <div key={item.id} className={`hv-item-card ${isLiveCraftable ? 'craftable-now' : ''}`}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <ItemIcon item={item} size={36} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.shortStat}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flex: 'none' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    {c1 && <ItemIcon item={c1} size={18} />}
                    <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>+</span>
                    {c2 && <ItemIcon item={c2} size={18} />}
                  </div>
                  {item.avgPlace && (
                    <span
                      className="mono"
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: item.avgPlace <= 4.3 ? 'var(--ok)' : 'var(--text-secondary)',
                      }}
                    >
                      {item.avgPlace.toFixed(2)} Avg
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
