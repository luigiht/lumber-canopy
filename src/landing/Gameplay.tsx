import { ItemIcon } from '@/ui/ItemIcon';
import { COUNTS } from './data';
import s from './landing.module.css';

const STEPS = [
  {
    icon: 'plank',
    title: 'Fish the river',
    text: `Reel in driftwood, scrap and rope from the bridge in a quick timing game (debris only, never fish), and gather loose stones the river leaves behind. ${COUNTS.materials} materials in all.`,
  },
  {
    icon: 'hammer',
    title: 'Raise your cabin',
    text: `Spend what you find on ${COUNTS.stages} build stages, from a stone footing to a porch with planters, then step inside a two-floor cabin.`,
  },
  {
    icon: 'sprout',
    title: 'Grow and propagate',
    text: 'Start plants from seeds and cuttings at the potting table, take cuttings from the grown ones, and sell or trade them for tool upgrades.',
  },
];

export function Gameplay() {
  return (
    <section className={s.section} id="gameplay" aria-labelledby="gameplay-title">
      <div className={s.wrap}>
        <div className={s.sectionHead}>
          <p className={s.eyebrow}>Gameplay</p>
          <h2 className={s.h2} id="gameplay-title">
            Easy to start
            <span>Hard to put down</span>
          </h2>
          <p className={s.lead}>Three things to do, and every one feeds the next.</p>
        </div>
        <ol className={s.steps}>
          {STEPS.map((step, i) => (
            <li key={step.title} className={`${s.panel} ${s.step}`}>
              <div className={s.stepTop}>
                <span className={s.stepNum} aria-hidden="true">
                  {i + 1}
                </span>
                <span className={s.stepIcon} aria-hidden="true">
                  <ItemIcon icon={step.icon} />
                </span>
              </div>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
