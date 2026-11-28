'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { itemDef, parsePlantItem, type ItemId } from '@/game/items';
import { FRIEND_FEEDS, OTTER_LEVELS, isFriend, nextLevelAt, otterLevel } from '@/game/otter';
import { feedOtter } from '@/game/actions';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';

/** Friendship hearts, the seeds you can feed, and what the otter is up to. */
export function OtterPanel() {
  const feeds = useGame((s) => s.otter.feeds);
  const busy = useGame((s) => s.otterBusy);
  const inventory = useGame((s) => s.inventory);
  const friend = isFriend(feeds);
  const level = otterLevel(feeds);
  const next = nextLevelAt(feeds);
  const seeds = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'seed' && inventory[id] > 0) as ItemId[];
  const hearts = friend ? OTTER_LEVELS.length : FRIEND_FEEDS;
  const filled = friend ? level : feeds;

  return (
    <Dialog title={friend ? t('Your otter friend') : t('River otter')} onClose={() => useGame.setState({ panel: null })}>
      <div className={ui.spread}>
        <span className={ui.row} aria-label={t('{n} of {total} hearts', { n: filled, total: hearts })}>
          {Array.from({ length: hearts }, (_, i) => (
            <span key={i} className={ui.icon} style={{ opacity: i < filled ? 1 : 0.28 }}>
              <ItemIcon icon="heart" />
            </span>
          ))}
        </span>
        <span className={ui.heading}>{friend ? t(OTTER_LEVELS[level - 1].name) : t('Shy')}</span>
      </div>
      <p className={ui.p}>
        {friend
          ? t('Feed it a seed and it dives into the river to bring you something back. The closer you are, the rarer its finds.')
          : t('This otter watches you from the riverbank. Feed it seeds to win its trust: {n} more to go.', { n: FRIEND_FEEDS - feeds })}
      </p>
      <p className={ui.note}>
        {t('Seeds fed: {n}', { n: feeds })}
        {next !== null && ` · ${t('next heart at {n}', { n: next })}`}
      </p>
      {busy ? (
        <p className={`${ui.p} ${ui.good}`} role="status">
          {t('Diving for treasure…')}
        </p>
      ) : seeds.length === 0 ? (
        <p className={ui.p}>{t('You have no seeds. Seeds turn up in bottles while fishing, and your otter friend finds them too.')}</p>
      ) : (
        <ul className={ui.list}>
          {seeds.map((id) => (
            <li key={id} className={ui.spread}>
              <span>
                <ItemIcon icon={itemDef(id).icon} /> {itemDef(id).name} × {inventory[id]}
              </span>
              <button className={`${ui.text} ${ui.primary}`} onClick={() => feedOtter(id)}>
                {t('Feed')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
