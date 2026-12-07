'use client';

import { useT } from '@/i18n';
import { ItemIcon } from '@/ui/ItemIcon';
import { BIRD_ONLY, SPECIES } from '@/game/plants';
import { COMPOST_LEVELS } from '@/config/compost';
import { COUNTS, OTTER_NAMES, listOf } from './data';
import s from './landing.module.css';

/**
 * English text with {placeholders}, filled in when shown (see vars below). `wide` spans the whole row:
 * with three cards a row, keep the narrow ones between wide ones in threes so every row is full.
 */
const FEATURES: { icon: string; title: string; text: string; wide?: true }[] = [
  {
    icon: 'otter',
    title: 'A shy otter',
    text: 'Feed it {friendFeeds} seeds and it trusts you, follows you around and dives for treasures. It grows from {otterFirst} to {otterLast}, and its finds get rarer.',
  },
  {
    icon: 'bird',
    title: 'Visiting birds',
    text: 'Now and then a bird lands by the cabin. Feed it a seed and it flies off and brings back a gift, sometimes {birdOnly} seeds.',
  },
  {
    icon: 'fox',
    title: 'Seasonal wildlife',
    text: 'Each season brings its own visitor: ducks on the river in spring, a heron in the shallows in summer, a fox at the forest edge in autumn and a roe deer in winter. Feed one a seed for a small gift and a page in your journal.',
  },
  {
    icon: 'seed',
    title: 'A garden field',
    text: 'Pick seeds the wind leaves in the broadleaf trees, then build raised beds and sow them to grow more seeds of the same kind.',
  },
  {
    icon: 'greenhouse',
    title: 'A greenhouse',
    text: 'A second building for the late game, raised in {greenhouseStages} stages from copper and glass. Its {greenhousePots} pots grow at summer speed all year, even under snow.',
  },
  {
    icon: 'door',
    title: 'A bigger cabin',
    text: 'Fill every plant spot and the workbench can add a wing: a living room by the fire, a garden room and a guest bedroom upstairs, with {wingSpots} more spots for plants. It builds itself over {upgradeDays} in-game days.',
  },
  {
    icon: 'backpack',
    title: 'Guests for the night',
    text: 'Once the cabin has its guest bedroom, travellers knock in the late afternoon: {guests} of them, from a hiker and a painter to a stargazer. Welcome one in and they read, then sleep, in the guest bed, and set off at dawn, leaving a thank-you gift and a signed note. Each one’s first stay also leaves a keepsake in the cabin for good, and a page in your journal’s guest book.',
    wide: true,
  },
  {
    icon: 'book',
    title: 'A naturalist’s journal',
    text: '{journalPages} pages to discover across {journalChapters} chapters: every plant you grow, bird gift, otter find, seasonal animal fed, kind of weather and guest who stays, each dated when you first found it.',
  },
  {
    icon: 'soil',
    title: 'A compost heap',
    text: 'Scoop soil for every pot and bed, and upgrade the heap {compostUpgrades} times so it holds more and refills faster.',
  },
  {
    icon: 'canoe',
    title: 'A canoe',
    text: 'Build a canoe at the workbench and paddle down the river to a lake. Land at the jetties and visit the farmers market for plants, seeds and supplies.',
  },
  {
    icon: 'potted',
    title: 'No two plants alike',
    text: 'Every plant has its own look: a different leaf layout, deeper or brighter greens, variegated leaves or a new flower colour.',
  },
  {
    icon: 'moon',
    title: 'Days and seasons',
    text: 'Mist drifts down the valley, lanterns glow at night, and {seasons} seasons of {daysPerSeason} days turn as you play. Sleep in your bed to wake at sunrise.',
  },
  {
    icon: 'rain',
    title: 'Changing weather',
    text: '{weatherKinds} kinds of weather roll through with the seasons: morning mist, showers, thunderstorms, thick fog, windy days and snow. Rain waters your garden beds, and snow settles on the roofs.',
  },
  {
    icon: 'camera',
    title: 'Photo mode',
    text: 'Stop the clock and frame your valley: turn and tilt the camera freely, zoom in close, pick any time of day and season, and save a {photoSize} picture, without the interface, to share.',
    wide: true,
  },
];

export function Features() {
  const t = useT();
  const lower = (name: string) => t(name).toLowerCase();
  const vars = {
    ...COUNTS,
    otterFirst: lower(OTTER_NAMES[0]),
    otterLast: lower(OTTER_NAMES[OTTER_NAMES.length - 1]),
    birdOnly: listOf(
      BIRD_ONLY.map((id) => lower(SPECIES[id].name)),
      t('and'),
    ),
    compostUpgrades: COMPOST_LEVELS.length - 1,
    photoSize: '4K',
  };
  return (
    <section className={`${s.section} ${s.alt}`} id="features" aria-labelledby="features-title">
      <div className={s.wrap}>
        <div className={s.sectionHead}>
          <p className={s.eyebrow}>{t('More to find')}</p>
          <h2 className={s.h2} id="features-title">
            {t('A valley full of')}
            <span>{t('small surprises')}</span>
          </h2>
        </div>
        <ul className={s.features}>
          {FEATURES.map((f) => (
            <li key={f.title} className={`${s.panel} ${s.feature} ${f.wide ? s.featureWide : ''}`}>
              <span className={s.stepIcon} aria-hidden="true">
                <ItemIcon icon={f.icon} />
              </span>
              <h3>{t(f.title)}</h3>
              <p>{t(f.text, vars)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
