'use client';

import { useEffect, useRef, useState } from 'react';
import { useGame } from '@/game/store';
import { formatCost } from '@/game/items';
import { goBuild, missingFor, stageCost, type BuildSiteId } from '@/game/actions';
import type { Engine } from '@/engine/Engine';
import styles from './hud.module.css';
import ui from './ui.module.css';
import { ItemIcon } from './ItemIcon';
import { t } from '@/i18n';

const HammerIcon = () => <ItemIcon icon="hammer" />;

interface Site {
  anchor: (engine: Engine) => { x: number; y: number } | null;
  start: string;
  progress: string;
  built: string;
  /** The label over the plot before work starts (shown until the player has been there, or always). */
  plot?: { icon: string; name: string; always?: boolean };
}

/** What differs between the building sites: where the prompt floats and what it says. */
const SITES: Record<BuildSiteId, Site> = {
  cabin: { anchor: (e) => e.buildAnchor(), start: 'Build cabin', progress: 'Cabin progress', built: 'Cabin built!' },
  greenhouse: {
    anchor: (e) => e.greenhouseAnchor(),
    start: 'Clear the log pile',
    progress: 'Greenhouse progress',
    built: 'Greenhouse built!',
    plot: { icon: 'greenhouse', name: 'Greenhouse plot' },
  },
  spireHouse: {
    anchor: (e) => e.spireHouseAnchor(),
    start: 'Clear the rubble',
    progress: 'Spire house progress',
    built: 'Spire house rebuilt!',
    plot: { icon: 'spireHouse', name: 'Spire house ruins', always: true },
  },
};

/**
 * Prompt floating above a building site (the cabin's, the greenhouse's once that project is
 * started at the workbench, or the spire house's ruins at the lake): a button to go and build (with the first stage's materials) before
 * work starts, then the current stage, progress and any missing materials. Until the player first
 * gets to the greenhouse plot, a marker over it shows where to go.
 */
export function BuildPrompt({ site = 'cabin' }: { site?: BuildSiteId }) {
  const cfg = SITES[site];
  const engine = useGame((s) => s.engine);
  const build = useGame((s) => (site === 'greenhouse' ? s.greenhouseBuild : site === 'spireHouse' ? s.spireHouseBuild : s.build));
  const started = useGame((s) => site !== 'greenhouse' || s.greenhouse.started);
  const visited = useGame((s) => site !== 'greenhouse' || s.greenhouse.visited);
  useGame((s) => s.inventory); // re-check materials as they change
  const cost = stageCost(build.stageNumber - 1, site);
  const missing = missingFor(cost);
  const short = !build.stagePaid && Object.keys(missing).length > 0;
  const anchor = useRef<HTMLDivElement>(null);
  const [celebrate, setCelebrate] = useState(false);
  const wasBuilding = useRef(false);

  // Follow the site on screen every frame without re-rendering React.
  useEffect(() => {
    if (!engine) return;
    let raf = 0;
    const tick = () => {
      const p = SITES[site].anchor(engine);
      const el = anchor.current;
      if (el) {
        el.style.visibility = p ? 'visible' : 'hidden';
        if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [engine, site]);

  // A short "Cabin built!" when construction finishes.
  useEffect(() => {
    if (build.phase === 'building') wasBuilding.current = true;
    if (build.phase === 'done' && wasBuilding.current) {
      wasBuilding.current = false;
      setCelebrate(true);
      const timer = setTimeout(() => setCelebrate(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [build.phase]);

  if (!engine || !started || (build.phase === 'done' && !celebrate)) return null;

  return (
    <div ref={anchor} className={styles.worldAnchor}>
      {build.phase === 'plot' && (
        <>
          {cfg.plot && (!visited || cfg.plot.always) && (
            <div className={`${styles.panel} ${styles.buildCard} ${styles.buildTitle}`} style={{ marginBottom: 12 }}>
              <span>
                <ItemIcon icon={cfg.plot.icon} /> {t(cfg.plot.name)}
              </span>
            </div>
          )}
          <button className={styles.worldButton} onClick={() => goBuild(site)} disabled={build.heading}>
            <HammerIcon />
            <span>{build.heading ? t('On the way…') : t(cfg.start)}</span>
          </button>
          <div className={`${styles.panel} ${styles.buildCard}`} style={{ marginTop: 12 }}>
            <span className={ui.small}>{t('First: {cost}', { cost: formatCost(cost) })}</span>
            {short && <span className={`${ui.small} ${ui.warn}`}>{t('Need {cost} more', { cost: formatCost(missing) })}</span>}
          </div>
        </>
      )}
      {build.phase === 'building' && (
        <div className={`${styles.panel} ${styles.buildCard}`} role="status" aria-live="polite">
          <div className={styles.buildTitle}>
            {build.waiting ? t('Needs materials') : build.paused ? t('Paused') : t(build.stageName)}
            <span className={styles.buildStep}>
              {t('{n} of {total}', { n: build.stageNumber, total: build.stageCount })}
            </span>
          </div>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label={t(cfg.progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(build.progress * 100)}
          >
            <div className={styles.progressFill} style={{ width: `${build.progress * 100}%` }} />
          </div>
          {short && (
            <span className={`${ui.small} ${ui.warn}`}>
              {t('{stage}: need {cost} more', { stage: t(build.stageName), cost: formatCost(missing) })}
            </span>
          )}
          {build.paused && (
            <button className={styles.resume} onClick={() => goBuild(site)}>
              {t('Back to work')}
            </button>
          )}
        </div>
      )}
      {build.phase === 'done' && celebrate && (
        <div className={`${styles.panel} ${styles.buildCard} ${styles.buildTitle}`}>{t(cfg.built)}</div>
      )}
    </div>
  );
}
