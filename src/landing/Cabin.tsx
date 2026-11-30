'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ItemIcon } from '@/ui/ItemIcon';
import { COUNTS, STAGES, TOOL_CARDS } from './data';
import s from './landing.module.css';

/** The cabin, one build stage at a time (screenshots from the game), then the tools that speed it up. */
export function Cabin() {
  const [i, setI] = useState(0);
  const stage = STAGES[i];
  const go = (d: number) => setI((n) => (n + d + STAGES.length) % STAGES.length);

  return (
    <section className={s.section} id="cabin" aria-labelledby="cabin-title">
      <div className={s.wrap}>
        <div className={s.sectionHead}>
          <p className={s.eyebrow}>Cabin</p>
          <h2 className={s.h2} id="cabin-title">
            {COUNTS.stages} stages
            <span>from bare plot to home</span>
          </h2>
          <p className={s.lead}>
            Every board and stone comes from the river. Pay for a stage, swing the hammer, and watch the cabin rise, from
            a stone footing to a porch with planters.
          </p>
        </div>

        <div
          className={`${s.panel} ${s.carousel}`}
          role="region"
          aria-roledescription="carousel"
          aria-label="Cabin build stages"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') go(-1);
            else if (e.key === 'ArrowRight') go(1);
          }}
        >
          <div className={s.slideImage}>
            <Image
              key={stage.id}
              src={`/landing/cabin/${stage.n}.png`}
              alt={`The cabin at the ${stage.name.toLowerCase()} stage, as it looks in the game`}
              fill
              sizes="(min-width: 860px) 600px, 100vw"
              priority={i === 0}
            />
          </div>
          <div aria-live="polite">
            <span className={s.counter}>
              {stage.n} / {String(STAGES.length).padStart(2, '0')}
            </span>
            <h3 className={s.slideTitle}>{stage.name}</h3>
            <p className={s.slideText}>{stage.line}</p>
            <p className={s.cost}>
              Costs <strong>{stage.cost}</strong>
            </p>
            <div className={s.pips} aria-hidden="true">
              {STAGES.map((st, n) => (
                <span key={st.id} className={`${s.pip} ${n <= i ? s.pipOn : ''}`} />
              ))}
            </div>
            <div className={s.carouselButtons}>
              <button type="button" className={`${s.btn} ${s.small}`} onClick={() => go(-1)} aria-label="Previous stage">
                ← Back
              </button>
              <button type="button" className={`${s.btn} ${s.small}`} onClick={() => go(1)} aria-label="Next stage">
                Next →
              </button>
            </div>
          </div>
        </div>

        <h3 className={s.subhead}>Tools that grow with you</h3>
        <p className={s.lead}>
          {COUNTS.tools} tools, {COUNTS.toolLevels} levels each. Upgrade them at the workbench with materials and the coins
          your plants earn.
        </p>
        <ul className={s.tools}>
          {TOOL_CARDS.map((tool) => (
            <li key={tool.id} className={`${s.panel} ${s.tool}`}>
              <h3>
                <span className={s.stepIcon} aria-hidden="true">
                  <ItemIcon icon={tool.icon} />
                </span>
                {tool.name}
              </h3>
              <ol className={s.levels}>
                {tool.effects.map((effect, level) => (
                  <li key={level} className={s.level}>
                    <span className={s.levelLabel}>Lv {level + 1}</span>
                    <span className={s.bar} aria-hidden="true">
                      {tool.effects.map((_, n) => (
                        <span key={n} className={n <= level ? s.on : ''} />
                      ))}
                    </span>
                    <p>{effect}</p>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
