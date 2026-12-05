'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { FRIEND_FEEDS, OTTER_LEVELS, isBestFriend, isFriend, nextLevelAt, otterDisplayName, otterLevel } from '@/game/otter';
import { feedOtter, openOtterName } from '@/game/actions';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import { SeedFeedList } from './SeedFeedList';
import ui from '../ui.module.css';

/** Friendship hearts, the seeds you can feed, and what the otter is up to. */
export function OtterPanel() {
  const feeds = useGame((s) => s.otter.feeds);
  const name = useGame((s) => s.otter.name);
  const best = isBestFriend(feeds);
  const busy = useGame((s) => s.otterBusy);
  const friend = isFriend(feeds);
  const level = otterLevel(feeds);
  const next = nextLevelAt(feeds);
  const hearts = friend ? OTTER_LEVELS.length : FRIEND_FEEDS;
  const filled = friend ? level : feeds;

  return (
    <Dialog title={otterDisplayName(name)} onClose={() => useGame.setState({ panel: null })}>
      <div className={ui.row}>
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
          ? t('Feed {name} a seed and they dive into the river to bring you something back. The closer you are, the rarer their finds.', { name })
          : t('{name} watches you from the riverbank. Feed them seeds to win their trust: {n} more to go.', { name, n: FRIEND_FEEDS - feeds })}
      </p>
      <p className={ui.note}>
        {t('Seeds fed: {n}', { n: feeds })}
        {next !== null && ` · ${t('next heart at {n}', { n: next })}`}
      </p>
      {busy ? (
        <p className={`${ui.p} ${ui.good}`} role="status">
          {t('Diving for treasure…')}
        </p>
      ) : (
        <SeedFeedList onFeed={feedOtter} empty={t('You have no seeds. Seeds turn up in bottles while fishing, and {name} finds them too.', { name })} />
      )}
      <div className={ui.spread}>
        <span className={ui.note}>{best ? t('You’re best friends: rename them any time.') : t('Become best friends to rename.')}</span>
        <button
          className={ui.text}
          onClick={() => openOtterName('otter')}
          disabled={!best}
          aria-disabled={!best}
          title={best ? undefined : t('Become best friends to rename.')}
        >
          {t('Rename')}
        </button>
      </div>
    </Dialog>
  );
}
