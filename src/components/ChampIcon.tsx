import { Lock } from 'lucide-react';
import type { Champion, TftItem } from '../types/tft';
import { ItemIcon } from './ItemIcon';

interface ChampIconProps {
  champion: Champion;
  size?: number;
  stars?: 1 | 2 | 3;
  showStarPip?: boolean;
  showName?: boolean;
  owned?: boolean;
  dimmed?: boolean;
  items?: string[];
  allItems?: Record<string, TftItem>;
  onClick?: () => void;
}

export function ChampIcon({
  champion,
  size = 42,
  stars,
  showStarPip = false,
  showName = false,
  owned = false,
  dimmed = false,
  items,
  allItems,
  onClick,
}: ChampIconProps) {
  const starText = stars === 3 ? '★★★' : stars === 2 ? '★★' : '';
  const costClass = `cost-${champion.cost === 7 ? 7 : Math.min(5, Math.max(1, champion.cost))}`;
  const tooltip = champion.unlock
    ? `${champion.name} (${champion.cost}g) • Unlock: ${champion.unlock.shortRule}`
    : `${champion.name} (${champion.cost}g)`;

  return (
    <div
      className="hv-champ-tile"
      title={tooltip}
      onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
    >
      <div
        className={`hv-champ-frame ${costClass} ${owned ? 'owned' : ''} ${dimmed ? 'dimmed' : ''}`}
        style={{ width: size, height: size }}
      >
        {showStarPip && starText && (
          <span className={`hv-star-pip ${stars === 2 ? 'star-2' : ''}`} aria-label={`${stars} star`}>
            {starText}
          </span>
        )}
        <img src={champion.icon} alt={champion.name} loading="lazy" />
        {champion.unlock && (
          <span className="hv-unlock-pip" aria-label="Unlockable">
            <Lock size={8} />
          </span>
        )}
      </div>

      {items && items.length > 0 && allItems && (
        <div className="hv-mini-items">
          {items.slice(0, 3).map((itemId, idx) => {
            const item = allItems[itemId];
            if (!item) return null;
            return <ItemIcon key={`${itemId}-${idx}`} item={item} size={14} />;
          })}
        </div>
      )}

      {showName && <span className="hv-champ-label">{champion.name}</span>}
    </div>
  );
}
