'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { formatCost } from '@/game/items';
import { MAX_TOOL_LEVEL, TOOLS, TOOL_IDS } from '@/game/tools';
import {
  POT_COST,
  canAfford,
  compostEffect,
  count,
  craftPot,
  greenhouseUnlocked,
  markGreenhouseSeen,
  missingFor,
  stageCost,
  startGreenhouse,
  upgradeCompost,
  upgradeTool,
} from '@/game/actions';
import { GREENHOUSE, GREENHOUSE_CAPACITY } from '@/config/greenhouse';
import { useEffect, useId, useState } from 'react';
import hud from '../hud.module.css';
import { COMPOST_LEVELS, MAX_COMPOST_LEVEL } from '@/config/compost';
import { ItemIcon } from '../ItemIcon';
import { Dialog, Section } from '../Dialog';
import ui from '../ui.module.css';

/** The compost heap's level, what it does now and next, and the upgrade button. */
function CompostUpgrade() {
  const level = useGame((s) => s.compostLevel);
  const maxed = level >= MAX_COMPOST_LEVEL;
  const cost = maxed ? null : COMPOST_LEVELS[level].cost;
  return (
    <li className={ui.card}>
      <div className={ui.cardTitle}>
        <span>
          <span className={ui.icon}>
            <ItemIcon icon="soil" />
          </span>{' '}
          {t('Compost heap')}
        </span>
        <span>{t('Level {n} of {max}', { n: level, max: MAX_COMPOST_LEVEL })}</span>
      </div>
      <p className={ui.note}>{t('Now: {effect}', { effect: compostEffect(level) })}</p>
      {cost ? (
        <>
          <p className={ui.note}>{t('Next: {effect}', { effect: compostEffect(level + 1) })}</p>
          <div className={ui.costRow}>
            <span className={`${ui.small} ${canAfford(cost) ? ui.good : ui.warn}`}>
              {formatCost(cost)}
              {!canAfford(cost) && ` ${t('(need {cost} more)', { cost: formatCost(missingFor(cost)) })}`}
            </span>
            <button className={`${ui.text} ${canAfford(cost) ? ui.primary : ''}`} onClick={upgradeCompost} disabled={!canAfford(cost)}>
              {t('Upgrade')}
            </button>
          </div>
        </>
      ) : (
        <p className={`${ui.note} ${ui.good}`}>{t('Fully upgraded.')}</p>
      )}
    </li>
  );
}

/**
 * The greenhouse project: start it here (which makes the starter components), then follow how far
 * it's got and what the stage in hand still needs. The building itself goes up at the plot.
 */
function GreenhouseProject() {
  const project = useGame((s) => s.greenhouse);
  const build = useGame((s) => s.greenhouseBuild);
  const id = useId();
  // "New" shows the first time the section is seen, and stays for as long as this panel is open.
  const [isNew] = useState(!project.seen);
  useEffect(markGreenhouseSeen, []);
  const { cost, gives } = GREENHOUSE.start;
  const done = build.phase === 'done';
  const stage = stageCost(build.stageNumber - 1, 'greenhouse');
  const missing = build.stagePaid ? {} : missingFor(stage);
  const short = Object.keys(missing).length > 0;

  return (
    <section className={hud.section} aria-labelledby={id}>
      <h3 id={id} className={hud.sectionTitle}>
        {t('Greenhouse')}
        {isNew && <span className={ui.newBadge}>{t('New')}</span>}
      </h3>
      <ul className={ui.list}>
        <li className={ui.card}>
          <div className={ui.cardTitle}>
            <span>
              <span className={ui.icon}>
                <ItemIcon icon="greenhouse" />
              </span>{' '}
              {t('Greenhouse')}
            </span>
            <span>
              {done
                ? t('Built')
                : project.started
                  ? t('Stage {n} of {total}', { n: build.stageNumber, total: build.stageCount })
                  : t('Not started')}
            </span>
          </div>
          {!project.started ? (
            <>
              <p className={ui.note}>
                {t('A second building, beside the garden field. Under its glass, pots grow at summer speed all year, and it holds {n} of them.', {
                  n: GREENHOUSE_CAPACITY,
                })}
              </p>
              <p className={ui.note}>{t('Starting makes {items} here. The rest is built at the plot, where the log pile is.', { items: formatCost(gives) })}</p>
              <div className={ui.costRow}>
                <span className={`${ui.small} ${canAfford(cost) ? ui.good : ui.warn}`}>
                  {formatCost(cost)}
                  {!canAfford(cost) && ` ${t('(need {cost} more)', { cost: formatCost(missingFor(cost)) })}`}
                </span>
                <button className={`${ui.text} ${canAfford(cost) ? ui.primary : ''}`} onClick={startGreenhouse} disabled={!canAfford(cost)}>
                  {t('Start project')}
                </button>
              </div>
            </>
          ) : done ? (
            <p className={`${ui.note} ${ui.good}`}>{t('Finished. Everything on its benches grows at summer speed, all year round.')}</p>
          ) : (
            <>
              <p className={ui.note}>
                {build.phase === 'plot' ? t('Project started. Next: {stage}', { stage: t(build.stageName) }) : t('Now: {stage}', { stage: t(build.stageName) })}
              </p>
              <div
                className={hud.progress}
                role="progressbar"
                aria-label={t('Greenhouse progress')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(build.progress * 100)}
              >
                <div className={hud.progressFill} style={{ width: `${build.progress * 100}%` }} />
              </div>
              <p className={`${ui.note} ${short ? ui.warn : ui.good}`}>
                {build.stagePaid
                  ? t('Materials for this stage are in. Keep building at the plot.')
                  : short
                    ? t('This stage needs {cost}: you still need {missing}.', { cost: formatCost(stage), missing: formatCost(missing) })
                    : t('This stage needs {cost}: you have it all. Build it at the plot by the garden field.', { cost: formatCost(stage) })}
              </p>
            </>
          )}
        </li>
      </ul>
    </section>
  );
}

/** Upgrade tools with materials and coins from plant sales; make planter pots from scrap wood; start the greenhouse. */
export function WorkbenchPanel() {
  const tools = useGame((s) => s.tools);
  useGame((s) => s.inventory); // re-render when materials change
  useGame((s) => s.build.phase);

  return (
    <Dialog title="Workbench" onClose={() => useGame.setState({ panel: null })} wide>
      <Section title="Upgrade tools">
        <ul className={ui.list}>
          {TOOL_IDS.map((id) => {
            const tool = TOOLS[id];
            const level = tools[id];
            const maxed = level >= MAX_TOOL_LEVEL;
            const cost = maxed ? null : tool.upgrades[level - 1];
            const missing = cost ? missingFor(cost) : {};
            return (
              <li key={id} className={ui.card}>
                <div className={ui.cardTitle}>
                  <span>
                    <span className={ui.icon}>
                      <ItemIcon icon={tool.icon} />
                    </span> {t(tool.name)}
                  </span>
                  <span>
                    {t('Level {n} of {max}', { n: level, max: MAX_TOOL_LEVEL })}
                  </span>
                </div>
                <p className={ui.note}>{t('Now: {effect}', { effect: t(tool.effects[level - 1]) })}</p>
                {cost ? (
                  <>
                    <p className={ui.note}>{t('Next: {effect}', { effect: t(tool.effects[level]) })}</p>
                    <div className={ui.costRow}>
                      <span className={`${ui.small} ${canAfford(cost) ? ui.good : ui.warn}`}>
                        {formatCost(cost)}
                        {!canAfford(cost) && ` ${t('(need {cost} more)', { cost: formatCost(missing) })}`}
                      </span>
                      <button
                        className={`${ui.text} ${canAfford(cost) ? ui.primary : ''}`}
                        onClick={() => upgradeTool(id)}
                        disabled={!canAfford(cost)}
                      >
                        {t('Upgrade')}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className={`${ui.note} ${ui.good}`}>{t('Fully upgraded.')}</p>
                )}
              </li>
            );
          })}
        </ul>
      </Section>
      <Section title="Upgrade the garden">
        <ul className={ui.list}>
          <CompostUpgrade />
        </ul>
      </Section>
      {greenhouseUnlocked() && <GreenhouseProject />}
      <Section title="Make">
        <ul className={ui.list}>
          <li className={ui.card}>
            <div className={ui.cardTitle}>
              <span>
                <span className={ui.icon}>
                  <ItemIcon icon="pot" />
                </span>{' '}
                {t('Planter pot')}
              </span>
              <span>{t('You have {n}', { n: count('pot') })}</span>
            </div>
            <p className={ui.note}>{t('Every plant on the potting table needs one.')}</p>
            <div className={ui.costRow}>
              <span className={`${ui.small} ${canAfford(POT_COST) ? ui.good : ui.warn}`}>
                {formatCost(POT_COST)}
                {!canAfford(POT_COST) && ` ${t('(need {cost} more)', { cost: formatCost(missingFor(POT_COST)) })}`}
              </span>
              <button
                className={`${ui.text} ${canAfford(POT_COST) ? ui.primary : ''}`}
                onClick={craftPot}
                disabled={!canAfford(POT_COST)}
              >
                {t('Make pot')}
              </button>
            </div>
          </li>
        </ul>
      </Section>
    </Dialog>
  );
}
