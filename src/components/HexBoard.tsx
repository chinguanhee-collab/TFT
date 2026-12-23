import type { Champion, HexPlacement, TftItem } from '../types/tft';
import { ItemIcon } from './ItemIcon';

interface HexBoardProps {
  placements: HexPlacement[];
  champions: Record<string, Champion>;
  items: Record<string, TftItem>;
  ownedChampionIds?: Set<string>;
  large?: boolean;
}

export function HexBoard({
  placements,
  champions,
  items,
  ownedChampionIds,
  large = false,
}: HexBoardProps) {
  const map = new Map<string, HexPlacement>();
  for (const p of placements) {
    map.set(`${p.row},${p.col}`, p);
  }

  return (
    <div className={`hv-hex-board ${large ? 'large' : ''}`} role="grid" aria-label="4 by 7 hex positioning board">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className={`hv-hex-row ${row % 2 === 1 ? 'odd' : ''}`} role="row">
          {[0, 1, 2, 3, 4, 5, 6].map((col) => {
            const p = map.get(`${row},${col}`);
            const champ = p ? champions[p.championId] : null;
            const isOwned = Boolean(champ && ownedChampionIds?.has(champ.id));
            const isMissing = Boolean(champ && ownedChampionIds && !isOwned);
            const costClass = champ
              ? `cost-${champ.cost === 7 ? 7 : Math.min(5, Math.max(1, champ.cost))}`
              : '';

            return (
              <div
                key={col}
                role="gridcell"
                className={`hv-hex-cell ${champ ? 'occupied' : ''} ${costClass} ${
                  isOwned ? 'owned-glow' : ''
                } ${isMissing ? 'missing' : ''}`}
                title={
                  champ
                    ? `${champ.name} (${champ.cost}g)${p?.starTarget === 3 ? ' • 3★ Target' : ''}${
                        isOwned ? ' • Owned' : ''
                      }`
                    : undefined
                }
              >
                <div className="hv-hex-poly" />
                {champ && (
                  <>
                    {p?.starTarget === 3 && (
                      <span className="hv-star-pip" aria-label="3 star target">
                        ★★★
                      </span>
                    )}
                    <img className="hv-hex-img" src={champ.icon} alt={champ.name} loading="lazy" />
                    {p?.items && p.items.length > 0 && (
                      <div className="hv-hex-items">
                        {p.items.slice(0, 3).map((itemId, idx) => {
                          const it = items[itemId];
                          if (!it) return null;
                          return <ItemIcon key={`${itemId}-${idx}`} item={it} size={large ? 15 : 12} />;
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
