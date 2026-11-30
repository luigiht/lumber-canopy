import { ItemIcon } from '@/ui/ItemIcon';
import { BIRD_ONLY, SPECIES } from '@/game/plants';
import { COMPOST_LEVELS } from '@/config/compost';
import { COUNTS, OTTER_NAMES } from './data';
import s from './landing.module.css';

const birdOnly = BIRD_ONLY.map((id) => SPECIES[id].name.toLowerCase()).join(' and ');

const FEATURES = [
  {
    icon: 'otter',
    title: 'A shy otter',
    text: `Feed it ${COUNTS.friendFeeds} seeds and it trusts you, follows you around and dives for treasures. It grows from ${OTTER_NAMES.map((n) => n.toLowerCase()).join(' to ')}, and its finds get rarer.`,
  },
  {
    icon: 'bird',
    title: 'Visiting birds',
    text: `Now and then a bird lands by the cabin. Feed it a seed and it flies off and brings back a gift. Only birds know where to find ${birdOnly} seeds.`,
  },
  {
    icon: 'seed',
    title: 'A garden field',
    text: 'Pick seeds the wind leaves in the broadleaf trees, then build raised beds and sow them to grow more seeds of the same kind.',
  },
  {
    icon: 'soil',
    title: 'A compost heap',
    text: `Scoop soil for every pot and bed, and upgrade the heap ${COMPOST_LEVELS.length - 1} times so it holds more and refills faster.`,
  },
  {
    icon: 'potted',
    title: 'No two plants alike',
    text: 'Every plant has its own look: a different leaf layout, deeper or brighter greens, variegated leaves or a new flower colour.',
  },
  {
    icon: 'moon',
    title: 'Days and seasons',
    text: `Mist drifts down the valley, lanterns glow at night, and ${COUNTS.seasons} seasons of ${COUNTS.daysPerSeason} days turn as you play. Sleep in your bed to wake at sunrise.`,
  },
];

export function Features() {
  return (
    <section className={`${s.section} ${s.alt}`} id="features" aria-labelledby="features-title">
      <div className={s.wrap}>
        <div className={s.sectionHead}>
          <p className={s.eyebrow}>More to find</p>
          <h2 className={s.h2} id="features-title">
            A valley full of
            <span>small surprises</span>
          </h2>
        </div>
        <ul className={s.features}>
          {FEATURES.map((f) => (
            <li key={f.title} className={`${s.panel} ${s.feature}`}>
              <span className={s.stepIcon} aria-hidden="true">
                <ItemIcon icon={f.icon} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
