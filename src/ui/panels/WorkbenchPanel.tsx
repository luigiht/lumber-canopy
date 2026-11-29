'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { formatCost } from '@/game/items';
import { MAX_TOOL_LEVEL, TOOLS, TOOL_IDS } from '@/game/tools';
import { POT_COST, canAfford, compostEffect, count, craftPot, missingFor, upgradeCompost, upgradeTool } from '@/game/actions';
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

/** Upgrade tools with materials and coins from plant sales; make planter pots from scrap wood. */
export function WorkbenchPanel() {
  const tools = useGame((s) => s.tools);
  useGame((s) => s.inventory); // re-render when materials change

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
