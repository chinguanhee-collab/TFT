import type { TftItem } from '../types/tft';

interface ItemIconProps {
  item: TftItem;
  size?: number;
  onClick?: () => void;
}

export function ItemIcon({ item, size = 26, onClick }: ItemIconProps) {
  const title = item.shortStat && item.shortStat !== item.name
    ? `${item.name} — ${item.shortStat}`
    : item.name;

  return (
    <span
      className="hv-item-tile"
      style={{ width: size, height: size, cursor: onClick ? 'pointer' : undefined }}
      title={title}
      onClick={onClick}
    >
      <img src={item.icon} alt={item.name} loading="lazy" />
    </span>
  );
}
