'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { t } from '@/i18n';
import { useGame } from '@/game/store';
import { markJournalSeen, openOtterName } from '@/game/actions';
import {
  CHAPTER_HINTS,
  CHAPTER_IDS,
  CHAPTER_NAMES,
  PAGES,
  TOTAL_PAGES,
  chapterComplete,
  chapterFound,
  dateLabel,
  journalComplete,
  pageIcon,
  pageId,
  pageName,
  rewardText,
  totalFound,
  type Chapter,
  type JournalSave,
} from '@/game/journal';
import { OTTER_LEVELS, isBestFriend, otterDisplayName, otterLevel } from '@/game/otter';
import { SPECIES, type SpeciesId } from '@/game/plants';
import { itemDef, type ItemId } from '@/game/items';
import { SEASONS, SEASON_IDS, WEATHER, type WeatherKind } from '@/config/seasons';
import { WILDLIFE_BY_SEASON, WILDLIFE_DEFS, type WildlifeId } from '@/config/wildlife';
import { GUEST_DEFS, type GuestId } from '@/config/guests';
import { CloseIcon, Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import hud from '../hud.module.css';
import book from './journal.module.css';

type Tab = Chapter | 'otter';

/** Each chapter's index-tab colour, and the icon on its title page. */
const TAB_COLOR: Record<Tab, string> = {
  plants: '#5f8a3f',
  gifts: '#b8432a',
  finds: '#3f6a7a',
  wildlife: '#7a6a3a',
  weather: '#5b6f9e',
  guests: '#7a4a5e',
  otter: '#a8743f',
};
const CHAPTER_ICON: Record<Chapter, string> = { plants: 'potted', gifts: 'bird', finds: 'otter', wildlife: 'fox', weather: 'cloud', guests: 'book' };

/**
 * The naturalist's journal, drawn as an open book: index tabs for each chapter (plants grown, bird
 * gifts, otter finds, animals fed, weather seen) and the otter's own; the left page lists the chapter's entries,
 * the right page shows the open one. Entries unlock as they're discovered.
 */
export function JournalPanel() {
  const journal = useGame((s) => s.journal);
  const otterName = useGame((s) => s.otter.name);
  const [tab, setTab] = useState<Tab>('plants');
  const [open, setOpen] = useState<string | null>(null);
  const found = totalFound(journal);
  const close = () => useGame.setState({ panel: null });

  const choose = (next: Tab) => {
    setTab(next);
    setOpen(null);
  };
  const tabs: Tab[] = [...CHAPTER_IDS, 'otter'];

  return (
    <Dialog title={t('Naturalist’s journal')} onClose={close} frame={book.book}>
      <div className={book.cover}>
        <h2 className={book.title}>{t('Naturalist’s journal')}</h2>
        <div className={book.progressWrap}>
          <span>{t('{n} of {total} pages found', { n: found, total: TOTAL_PAGES })}</span>
          <div
            className={hud.progress}
            role="progressbar"
            aria-label={t('Journal progress')}
            aria-valuemin={0}
            aria-valuemax={TOTAL_PAGES}
            aria-valuenow={found}
          >
            <div className={hud.progressFill} style={{ width: `${(found / TOTAL_PAGES) * 100}%` }} />
          </div>
        </div>
        {journalComplete(journal) && <span className={book.goldStamp}>{t('Naturalist')}</span>}
        <button className={book.clasp} onClick={close} aria-label={t('Close {name}', { name: t('Naturalist’s journal').toLowerCase() })}>
          <CloseIcon />
        </button>
      </div>

      <div className={book.tabs} role="tablist" aria-label={t('Chapters')}>
        {tabs.map((id) => {
          const fresh = id !== 'otter' && journal.unseen.some((u) => u.startsWith(`${id}:`));
          return (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={book.tab}
              style={{ '--tab': TAB_COLOR[id] } as CSSProperties}
              onClick={() => choose(id)}
            >
              {id === 'otter' ? (
                <>
                  <ItemIcon icon="otter" /> {otterName}
                </>
              ) : (
                <>
                  {t(CHAPTER_NAMES[id])}
                  <span className={book.tabCount}>
                    {chapterFound(journal, id)}/{PAGES[id].length}
                  </span>
                </>
              )}
              {fresh && <span className={book.tabNew}>{t('New')}</span>}
            </button>
          );
        })}
      </div>

      <div className={book.spread} data-view={tab === 'otter' ? 'both' : open ? 'entry' : 'index'} style={{ '--tab': TAB_COLOR[tab] } as CSSProperties}>
        {tab === 'otter' ? (
          <OtterPages journal={journal} />
        ) : (
          <>
            <ChapterIndex chapter={tab} journal={journal} open={open} onOpen={setOpen} />
            <EntryPage chapter={tab} entry={open} journal={journal} onGo={setOpen} />
          </>
        )}
      </div>
      <span className={book.ribbon} aria-hidden="true" />
    </Dialog>
  );
}

/** The left page: the chapter's title, how much is found, its reward, and every entry. */
function ChapterIndex({
  chapter,
  journal,
  open,
  onOpen,
}: {
  chapter: Chapter;
  journal: JournalSave;
  open: string | null;
  onOpen: (key: string) => void;
}) {
  const complete = chapterComplete(journal, chapter);
  return (
    <section className={`${book.page} ${book.left}`} aria-label={t(CHAPTER_NAMES[chapter])}>
      <div className={book.headRow}>
        <h3 className={book.heading}>{t(CHAPTER_NAMES[chapter])}</h3>
        {complete && <span className={book.stamp}>{t('Complete')}</span>}
      </div>
      <p className={book.inkSoft}>
        {t('{n} of {total} found', { n: chapterFound(journal, chapter), total: PAGES[chapter].length })} ·{' '}
        {complete
          ? t('Chapter complete! You received {reward}.', { reward: rewardText(chapter) })
          : t('Complete this chapter to receive {reward}.', { reward: rewardText(chapter) })}
      </p>
      <hr className={book.rule} />
      <div className={book.entries} role="list">
        {PAGES[chapter].map((key) => {
          const known = key in journal[chapter];
          const fresh = journal.unseen.includes(pageId(chapter, key));
          const name = known ? pageName(chapter, key) : t('Undiscovered');
          return (
            <button
              key={key}
              role="listitem"
              className={`${book.entry} ${known ? book.found : book.locked} ${open === key ? book.selected : ''}`}
              onClick={() => onOpen(key)}
              aria-current={open === key ? 'page' : undefined}
              aria-label={fresh ? t('{name} (new)', { name }) : name}
            >
              {known ? (
                <span className={book.entryIcon} aria-hidden="true">
                  <ItemIcon icon={pageIcon(chapter, key)} />
                </span>
              ) : (
                <span className={book.question} aria-hidden="true">
                  ?
                </span>
              )}
              <span className={known ? undefined : book.lockedName}>{name}</span>
              {fresh && <span className={book.newMark}>{t('New')}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The right page: the open entry (or, before one is picked, the chapter's title page), with page turns. */
function EntryPage({
  chapter,
  entry,
  journal,
  onGo,
}: {
  chapter: Chapter;
  entry: string | null;
  journal: JournalSave;
  onGo: (key: string | null) => void;
}) {
  const otterName = useGame((s) => s.otter.name);
  const keys = PAGES[chapter];
  const i = entry ? keys.indexOf(entry) : -1;
  const known = !!entry && entry in journal[chapter];

  useEffect(() => {
    if (entry && known) markJournalSeen(chapter, entry);
  }, [chapter, entry, known]);

  return (
    <section className={`${book.page} ${book.right}`} aria-live="polite">
      <button className={`${book.inkButton} ${book.backLink}`} onClick={() => onGo(null)}>
        ‹ {t('All {chapter}', { chapter: t(CHAPTER_NAMES[chapter]).toLowerCase() })}
      </button>
      {!entry ? (
        <>
          <div className={book.specimen}>
            <span className={book.plate} aria-hidden="true">
              <ItemIcon icon={CHAPTER_ICON[chapter]} />
            </span>
            <span className={book.entryTitle}>
              <h3 className={book.heading}>{t(CHAPTER_NAMES[chapter])}</h3>
              <span className={book.date}>{t('{n} of {total} found', { n: chapterFound(journal, chapter), total: keys.length })}</span>
            </span>
          </div>
          <hr className={book.rule} />
          <p className={book.ink}>{t(CHAPTER_HINTS[chapter])}</p>
          <p className={book.inkSoft}>{t('Choose an entry on the left page to read it.')}</p>
        </>
      ) : known ? (
        <>
          <div className={book.specimen}>
            <span className={book.plate} aria-hidden="true">
              <ItemIcon icon={pageIcon(chapter, entry)} />
            </span>
            <span className={book.entryTitle}>
              <h3 className={book.heading}>{pageName(chapter, entry)}</h3>
              <span className={book.date}>
                {dateLabel(journal[chapter][entry])
                  ? chapter === 'wildlife'
                    ? t('First fed: {date}', { date: dateLabel(journal[chapter][entry])! })
                    : chapter === 'guests'
                      ? t('First stayed: {date}', { date: dateLabel(journal[chapter][entry])! })
                      : t('First found: {date}', { date: dateLabel(journal[chapter][entry])! })
                  : t('Found before you started this journal.')}
              </span>
            </span>
          </div>
          <hr className={book.rule} />
          <EntryText chapter={chapter} entry={entry} journal={journal} otterName={otterName} />
        </>
      ) : (
        <>
          <div className={book.specimen}>
            <span className={`${book.plate} ${book.plateLocked}`} aria-hidden="true">
              ?
            </span>
            <span className={book.entryTitle}>
              <h3 className={book.heading}>{t('Undiscovered')}</h3>
            </span>
          </div>
          <hr className={book.rule} />
          <p className={book.ink}>{t(CHAPTER_HINTS[chapter])}</p>
        </>
      )}
      <div className={book.turns}>
        <button
          className={book.turn}
          onClick={() => onGo(keys[i <= 0 ? keys.length - 1 : i - 1])}
          aria-label={t('Previous page')}
        >
          ‹
        </button>
        {/* Which entry of the chapter is open; an empty span keeps the arrows in their corners otherwise. */}
        <span className={book.entryCount}>{entry ? `${i + 1}/${keys.length}` : ''}</span>
        <button className={book.turn} onClick={() => onGo(keys[(i + 1) % keys.length])} aria-label={t('Next page')}>
          ›
        </button>
      </div>
    </section>
  );
}

/** What a discovered entry says, per chapter. */
function EntryText({ chapter, entry, journal, otterName }: { chapter: Chapter; entry: string; journal: JournalSave; otterName: string }) {
  if (chapter === 'plants') {
    const sp = SPECIES[entry as SpeciesId];
    return (
      <>
        <p className={book.ink}>{t(sp.blurb)}</p>
        <p className={book.inkSoft}>
          {t('Grows from a cutting in about {h} in-game hours. Gives {n} cuttings when propagated, and sells for {coins} coins.', {
            h: sp.hours,
            n: sp.cuttings,
            coins: sp.price,
          })}
        </p>
      </>
    );
  }
  if (chapter === 'weather') {
    const w = entry as WeatherKind;
    const seasons = SEASON_IDS.filter((s) => w in SEASONS[s].weather).map((s) => t(s));
    return (
      <>
        <p className={book.ink}>{t(WEATHER[w].note)}</p>
        <p className={book.inkSoft}>{t('Seen in: {seasons}', { seasons: seasons.join(', ') })}</p>
      </>
    );
  }
  if (chapter === 'wildlife') {
    const def = WILDLIFE_DEFS[entry as WildlifeId];
    const season = SEASON_IDS.find((s) => WILDLIFE_BY_SEASON[s] === entry) ?? 'Spring';
    return (
      <>
        <p className={book.ink}>{t(def.blurb)}</p>
        <p className={book.inkSoft}>{t('Visits in {season}, {place}.', { season: t(season).toLowerCase(), place: t(def.place) })}</p>
        <p className={book.inkSoft}>{t(def.gifts)}</p>
      </>
    );
  }
  if (chapter === 'guests') return <GuestEntry id={entry as GuestId} />;
  if (chapter === 'finds' && (entry === 'seeds' || entry === 'cuttings')) {
    const list = journal.findSpecies[entry];
    return (
      <>
        <p className={book.ink}>
          {entry === 'seeds'
            ? t('{name} knows where seeds wash up along the banks.', { name: otterName })
            : t('Now and then {name} brings back a cutting snapped off by the current.', { name: otterName })}
        </p>
        <p className={book.inkSoft}>
          {t('Kinds found so far: {list}', { list: list.length ? list.map((s) => t(SPECIES[s].name)).join(', ') : t('none yet') })}
        </p>
      </>
    );
  }
  const def = itemDef(entry as ItemId);
  return (
    <>
      <p className={book.ink}>
        {chapter === 'gifts' ? t('A gift from a visiting bird, in thanks for a seed.') : t('Brought up from the river by {name}.', { name: otterName })}
      </p>
      <p className={book.inkSoft}>{def.use}</p>
    </>
  );
}

/** The otter's spread: its portrait and name on the left, your friendship so far on the right. */
function OtterPages({ journal }: { journal: JournalSave }) {
  const otter = useGame((s) => s.otter);
  const level = otterLevel(otter.feeds);
  const best = isBestFriend(otter.feeds);
  const o = journal.otter;
  const milestones: { label: string; day: number | undefined }[] = [
    { label: t('First met by the river'), day: o.met },
    { label: t('Became friends'), day: o.friend },
    { label: t('Became good friends'), day: o.goodFriend },
    { label: t('Became best friends'), day: o.bestFriend },
  ];
  const when = (day: number | undefined) => (day === undefined ? t('Not yet') : (dateLabel(day) ?? t('Before this journal')));

  return (
    <>
      <section className={`${book.page} ${book.left}`} aria-label={otterDisplayName(otter.name)}>
        <div className={book.specimen}>
          <span className={book.plate} aria-hidden="true">
            <ItemIcon icon="otter" />
          </span>
          <span className={book.entryTitle}>
            <h3 className={book.heading}>{otterDisplayName(otter.name)}</h3>
            <span className={book.date}>{level > 0 ? t(OTTER_LEVELS[level - 1].name) : t('Shy')}</span>
          </span>
        </div>
        <hr className={book.rule} />
        <span className={book.hearts} aria-label={t('{n} of {total} hearts', { n: level, total: OTTER_LEVELS.length })}>
          {OTTER_LEVELS.map((_, i) => (
            <span key={i} style={{ opacity: i < level ? 1 : 0.28 }}>
              <ItemIcon icon="heart" />
            </span>
          ))}
        </span>
        <p className={book.ink}>{t('Seeds shared: {n} · Finds brought back: {f}', { n: otter.feeds, f: o.finds })}</p>
        <p className={book.inkSoft}>{best ? t('You’re best friends: rename them any time.') : t('Become best friends to rename.')}</p>
        <button className={book.inkButton} onClick={() => openOtterName('journal')} disabled={!best}>
          {t('Rename')}
        </button>
      </section>
      <section className={`${book.page} ${book.right}`} aria-label={t('Our friendship')}>
        <h3 className={book.heading}>{t('Our friendship')}</h3>
        <hr className={book.rule} />
        <ul className={book.timeline}>
          {milestones.map((m) => (
            <li key={m.label} className={m.day === undefined ? book.pending : undefined}>
              <span>{m.label}</span>
              <span className={book.date}>{when(m.day)}</span>
            </li>
          ))}
          {o.names.map((n, i) => (
            <li key={`${n.name}-${i}`}>
              <span>{t('Renamed {name}', { name: n.name })}</span>
              <span className={book.date}>{dateLabel(n.day) ?? t('Before this journal')}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** A guest book page: who they are, the note they left, how often they've stayed, and their keepsake. */
function GuestEntry({ id }: { id: GuestId }) {
  const stays = useGame((s) => s.guests.stays[id] ?? 0);
  const def = GUEST_DEFS[id];
  return (
    <>
      <p className={book.ink}>
        {t(def.role)}. {t(def.blurb)}
      </p>
      <p className={book.ink}>
        “{t(def.note)}” <span className={book.date}>{def.name}</span>
      </p>
      <p className={book.inkSoft}>{stays === 1 ? t('Has stayed one night.') : t('Has stayed {n} nights.', { n: stays })}</p>
      <p className={book.inkSoft}>{t(def.gifts)}</p>
      <p className={book.inkSoft}>{t(def.keepsakeText)}</p>
    </>
  );
}
