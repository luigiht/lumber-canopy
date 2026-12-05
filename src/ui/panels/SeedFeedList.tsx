'use client';

import { t } from '@/i18n';
import { useGame } from '@/game/store';
import { itemDef, parsePlantItem, type ItemId } from '@/game/items';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';

/** The seeds in the bag, each with a Feed button; `empty` is said when there are none. */
export function SeedFeedList({ onFeed, empty }: { onFeed: (id: ItemId) => void; empty: string }) {
  const inventory = useGame((s) => s.inventory);
  const seeds = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'seed' && inventory[id] > 0) as ItemId[];
  if (seeds.length === 0) return <p className={ui.p}>{empty}</p>;
  return (
    <ul className={ui.list}>
      {seeds.map((id) => (
        <li key={id} className={ui.spread}>
          <span>
            <ItemIcon icon={itemDef(id).icon} /> {itemDef(id).name} × {inventory[id]}
          </span>
          <button className={`${ui.text} ${ui.primary}`} onClick={() => onFeed(id)}>
            {t('Feed')}
          </button>
        </li>
      ))}
    </ul>
  );
}
