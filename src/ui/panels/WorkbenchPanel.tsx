'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { formatCost } from '@/game/items';
import { MAX_TOOL_LEVEL, TOOLS, TOOL_IDS } from '@/game/tools';
import {
  POT_COST,
  basePlacedCount,
  buildCanoe,
  cabinUpgradeHoursLeft,
  cabinUpgradeOffered,
  cabinUpgradeProgress,
  cabinUpgradeUnlocked,
  canAfford,
  compostEffect,
  count,
  craftPot,
  greenhouseUnlocked,
  hoursText,
  markCabinUpgradeSeen,
  markGreenhouseSeen,
  missingFor,
  stageCost,
  startCabinUpgrade,
  startGreenhouse,
  upgradeCompost,
  upgradeTool,
} from '@/game/actions';
import { GREENHOUSE, GREENHOUSE_CAPACITY } from '@/config/greenhouse';
import { CABIN_UPGRADE } from '@/config/cabinUpgrade';
import { CANOE } from '@/config/canoe';
import { BASE_DECOR_COUNT } from '@/config/stations';
import { useEffect, useId, useRef, useState, type ComponentType, type KeyboardEvent } from 'react';
import hud from '../hud.module.css';
import { COMPOST_LEVELS, MAX_COMPOST_LEVEL } from '@/config/compost';
import { ItemIcon } from '../ItemIcon';
import { CloseIcon, Dialog } from '../Dialog';
import ui from '../ui.module.css';
import bench from './workbench.module.css';

/** Make planter pots from scrap wood, and the canoe (once). */
function MakeTab() {
  return (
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
          <button className={`${ui.text} ${canAfford(POT_COST) ? ui.primary : ''}`} onClick={craftPot} disabled={!canAfford(POT_COST)}>
            {t('Make pot')}
          </button>
        </div>
      </li>
      <CanoeCard />
    </ul>
  );
}

/** The canoe: paid once, hammered together here, then it's slot 4 of the toolbar. */
function CanoeCard() {
  const canoe = useGame((s) => s.canoe);
  useGame((s) => s.inventory);
  const affordable = canoe === 'paid' || canAfford(CANOE.cost);
  return (
    <li className={ui.card}>
      <div className={ui.cardTitle}>
        <span>
          <span className={ui.icon}>
            <ItemIcon icon="canoe" />
          </span>{' '}
          {t('Canoe')}
        </span>
        {canoe === 'built' && <span className={ui.stamp}>{t('Ready')}</span>}
      </div>
      <p className={ui.note}>{t('Driftwood lashed together with rope into a little canoe. Soon you’ll be able to put it in the river and float downstream.')}</p>
      {canoe === 'built' ? (
        <p className={`${ui.note} ${ui.good}`}>{t('Ready in slot {key} of your toolbar.', { key: CANOE.key })}</p>
      ) : (
        <div className={ui.costRow}>
          <span className={`${ui.small} ${affordable ? ui.good : ui.warn}`}>
            {canoe === 'paid'
              ? t('Half built: materials already paid.')
              : `${formatCost(CANOE.cost)}${affordable ? '' : ` ${t('(need {cost} more)', { cost: formatCost(missingFor(CANOE.cost)) })}`}`}
          </span>
          <button className={`${ui.text} ${affordable ? ui.primary : ''}`} onClick={buildCanoe} disabled={!affordable}>
            {canoe === 'paid' ? t('Finish canoe') : t('Build canoe')}
          </button>
        </div>
      )}
    </li>
  );
}

/** Upgrade the three tools with materials and coins from plant sales. */
function ToolsTab() {
  const tools = useGame((s) => s.tools);
  return (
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
                </span>{' '}
                {t(tool.name)}
              </span>
              {maxed ? <span className={ui.stamp}>{t('Level {n}', { n: level })}</span> : <span>{t('Level {n} of {max}', { n: level, max: MAX_TOOL_LEVEL })}</span>}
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
                  <button className={`${ui.text} ${canAfford(cost) ? ui.primary : ''}`} onClick={() => upgradeTool(id)} disabled={!canAfford(cost)}>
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
  );
}

/** The compost heap's level, what it does now and next, and the upgrade button. */
function GardenTab() {
  const level = useGame((s) => s.compostLevel);
  const maxed = level >= MAX_COMPOST_LEVEL;
  const cost = maxed ? null : COMPOST_LEVELS[level].cost;
  return (
    <ul className={ui.list}>
      <li className={ui.card}>
        <div className={ui.cardTitle}>
          <span>
            <span className={ui.icon}>
              <ItemIcon icon="soil" />
            </span>{' '}
            {t('Compost heap')}
          </span>
          {maxed ? <span className={ui.stamp}>{t('Level {n}', { n: level })}</span> : <span>{t('Level {n} of {max}', { n: level, max: MAX_COMPOST_LEVEL })}</span>}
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
    </ul>
  );
}

/**
 * The greenhouse project: start it here (which makes the starter components), then follow how far
 * it's got and what the stage in hand still needs. The building itself goes up at the plot.
 */
function GreenhouseTab() {
  const project = useGame((s) => s.greenhouse);
  const build = useGame((s) => s.greenhouseBuild);
  // Opening this tab is what makes the project no longer new.
  useEffect(markGreenhouseSeen, []);
  const { cost, gives } = GREENHOUSE.start;
  const done = build.phase === 'done';
  const stage = stageCost(build.stageNumber - 1, 'greenhouse');
  const missing = build.stagePaid ? {} : missingFor(stage);
  const short = Object.keys(missing).length > 0;

  return (
    <ul className={ui.list}>
      <li className={ui.card}>
        <div className={ui.cardTitle}>
          <span>
            <span className={ui.icon}>
              <ItemIcon icon="greenhouse" />
            </span>{' '}
            {t('Greenhouse')}
          </span>
          {done ? (
            <span className={ui.stamp}>{t('Built')}</span>
          ) : (
            <span>{project.started ? t('Stage {n} of {total}', { n: build.stageNumber, total: build.stageCount }) : t('Not started')}</span>
          )}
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
  );
}

/**
 * The cabin upgrade: once every plant spot has a plant, pay for it here and it finishes on its own a
 * few in-game days later, adding a wing to the interior (the living room moves into it, under a guest bedroom).
 */
function CabinUpgradeTab() {
  const upgrade = useGame((s) => s.cabinUpgrade);
  useGame((s) => s.decor);
  useGame((s) => Math.floor(s.elapsed * 4)); // the bar and the time left move with the clock
  // Opening this tab is what makes the project no longer new.
  useEffect(markCabinUpgradeSeen, []);
  const { cost, days } = CABIN_UPGRADE;
  const done = upgrade.done;
  const underWay = upgrade.startedAt !== null && !done;
  const unlocked = cabinUpgradeUnlocked();
  const filled = basePlacedCount();
  const progress = cabinUpgradeProgress();

  return (
    <ul className={ui.list}>
      <li className={ui.card}>
        <div className={ui.cardTitle}>
          <span>
            <span className={ui.icon}>
              <ItemIcon icon="door" />
            </span>{' '}
            {t('Cabin upgrade')}
          </span>
          {done ? (
            <span className={ui.stamp}>{t('Upgraded')}</span>
          ) : (
            <span>
              {underWay ? t('Under way') : unlocked ? t('Not started') : t('{n} of {total} spots filled', { n: filled, total: BASE_DECOR_COUNT })}
            </span>
          )}
        </div>
        {done ? (
          <p className={`${ui.note} ${ui.good}`}>{t('Finished. The living room has moved into the new wing, the old one is a garden room now, and a corridor upstairs leads to the new guest bedroom. There are more spots for plants.')}</p>
        ) : (
          <>
            <p className={ui.note}>
              {t('A new wing for the cabin: the living room moves into it downstairs, with a guest bedroom above, and there are more spots for plants. Once started, the work takes about {days} in-game days on its own; there’s nothing to build yourself.', { days })}
            </p>
            {underWay ? (
              <>
                <div
                  className={hud.progress}
                  role="progressbar"
                  aria-label={t('Cabin upgrade progress')}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress * 100)}
                >
                  <div className={hud.progressFill} style={{ width: `${progress * 100}%` }} />
                </div>
                <p className={ui.note}>{t('Ready in {time}. Sleeping passes the time.', { time: hoursText(cabinUpgradeHoursLeft()) })}</p>
              </>
            ) : unlocked ? (
              <div className={ui.costRow}>
                <span className={`${ui.small} ${canAfford(cost) ? ui.good : ui.warn}`}>
                  {formatCost(cost)}
                  {!canAfford(cost) && ` ${t('(need {cost} more)', { cost: formatCost(missingFor(cost)) })}`}
                </span>
                <button className={`${ui.text} ${canAfford(cost) ? ui.primary : ''}`} onClick={startCabinUpgrade} disabled={!canAfford(cost)}>
                  {t('Start upgrade')}
                </button>
              </div>
            ) : (
              <>
                <p className={`${ui.note} ${ui.warn}`}>{t('Fill every plant spot first: {n} of {total} have a plant.', { n: filled, total: BASE_DECOR_COUNT })}</p>
                <p className={`${ui.small} ${ui.muted}`}>{t('It will need {cost}.', { cost: formatCost(cost) })}</p>
              </>
            )}
          </>
        )}
      </li>
    </ul>
  );
}

type TabId = 'make' | 'tools' | 'garden' | 'greenhouse' | 'cabin';

interface TabDef {
  id: TabId;
  label: string;
  content: ComponentType;
  /** Shown only when this says so (the late projects, once the cabin is finished). */
  offered?: () => boolean;
  /** Marked "New" while it's offered and hasn't been looked at. */
  fresh?: () => boolean;
}

/** The tabs in display order. */
const TABS: TabDef[] = [
  { id: 'make', label: 'Make', content: MakeTab },
  { id: 'tools', label: 'Upgrade tools', content: ToolsTab },
  { id: 'garden', label: 'Upgrade garden', content: GardenTab },
  {
    id: 'greenhouse',
    label: 'Greenhouse',
    content: GreenhouseTab,
    offered: greenhouseUnlocked,
    fresh: () => greenhouseUnlocked() && !useGame.getState().greenhouse.seen,
  },
  {
    id: 'cabin',
    label: 'Upgrade cabin',
    content: CabinUpgradeTab,
    offered: cabinUpgradeOffered,
    fresh: () => cabinUpgradeOffered() && !useGame.getState().cabinUpgrade.seen,
  },
];

/**
 * The workbench, drawn as one: a pegboard across the top with its name, index tabs hanging from it
 * onto the bench top (Make, Upgrade tools, Upgrade garden, then Greenhouse and Upgrade cabin once the cabin is
 * finished), and the chosen tab's cards on the bench top. Finished work is marked on the cards
 * themselves, with a stamp like a finished chapter's in the journal.
 */
export function WorkbenchPanel() {
  useGame((s) => s.inventory); // re-render when materials change
  useGame((s) => s.build.phase);
  // "New" shows on a late project's tab the first time it's offered, and stays while this panel is open.
  const [fresh] = useState(() => new Set(TABS.filter((x) => x.fresh?.()).map((x) => x.id)));
  const [tab, setTab] = useState<TabId>('make');
  const baseId = useId();
  const tablist = useRef<HTMLDivElement>(null);
  const close = () => useGame.setState({ panel: null });

  const tabs = TABS.filter((x) => !x.offered || x.offered());
  const current = tabs.find((x) => x.id === tab) ?? tabs[0];
  const Content = current.content;

  // Left and right arrows move between the tabs, as in a native tab strip.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const i = tabs.findIndex((x) => x.id === current.id);
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    if (!next) return;
    e.preventDefault();
    setTab(next.id);
    const el = tablist.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`);
    el?.focus();
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <Dialog title="Workbench" onClose={close} frame={`${hud.panel} ${bench.bench}`}>
      <div className={bench.pegboard}>
        <div className={bench.header}>
          <h2 className={bench.title}>{t('Workbench')}</h2>
          <button className={hud.iconButton} onClick={close} aria-label={t('Close {name}', { name: t('Workbench').toLowerCase() })}>
            <CloseIcon />
          </button>
        </div>
        <div ref={tablist} className={bench.tabs} role="tablist" aria-label={t('Workbench')} onKeyDown={onKey}>
          {tabs.map(({ id, label }) => {
            const selected = id === current.id;
            return (
              <button
                key={id}
                id={`${baseId}-tab-${id}`}
                data-tab={id}
                role="tab"
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${id}`}
                tabIndex={selected ? 0 : -1}
                className={bench.tab}
                onClick={() => setTab(id)}
              >
                {t(label)}
                {fresh.has(id) && <span className={bench.tabNew}>{t('New')}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div id={`${baseId}-panel-${current.id}`} role="tabpanel" aria-labelledby={`${baseId}-tab-${current.id}`} className={bench.board}>
        <Content />
      </div>
    </Dialog>
  );
}
