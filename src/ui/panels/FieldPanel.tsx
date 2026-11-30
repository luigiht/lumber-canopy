'use client';

import { t } from '@/i18n';
import { growthRate } from '@/config/seasons';
import { GrowthNote } from './GrowthNote';

import { useGame } from '@/game/store';
import { FIELD, fieldBeds } from '@/config/field';
import { formatCost, itemDef, parsePlantItem, type Cost, type ItemId } from '@/game/items';
import { SPECIES, STAGE_NAMES, potHoursLeft, potProgress, potStage } from '@/game/plants';
import { bedSeedHours, buildField, canAfford, harvestBed, missingFor, nextFieldBuild, plantBed } from '@/game/actions';
import { Dialog, Section } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import hud from '../hud.module.css';
import ui from '../ui.module.css';

const hours = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h.toFixed(h < 10 ? 1 : 0)} h`);

/** Cost line with a Build button, for making the field or adding beds. */
function BuildRow({ label, cost }: { label: string; cost: Cost }) {
  const ok = canAfford(cost);
  return (
    <div className={ui.costRow}>
      <span className={`${ui.small} ${ok ? ui.good : ui.warn}`}>
        {formatCost(cost)}
        {!ok && ` ${t('(need {cost} more)', { cost: formatCost(missingFor(cost)) })}`}
      </span>
      <button className={`${ui.text} ${ok ? ui.primary : ''}`} onClick={buildField} disabled={!ok}>
        {t(label)}
      </button>
    </div>
  );
}

/**
 * The garden field in front of the cabin: build it, sow seeds in its beds (one seed and one soil,
 * no pot), and harvest more seeds than you sowed.
 */
export function FieldPanel() {
  const field = useGame((s) => s.field);
  // Beds grow on their own clock, at the season's pace (and faster in the rain).
  const elapsed = useGame((s) => s.growth.beds);
  const day = useGame((s) => s.day);
  const hour = useGame((s) => s.hour);
  const raining = useGame((s) => s.weather === 'rain' || s.weather === 'lightRain' || s.weather === 'showers' || s.weather === 'storm');
  const rate = growthRate('beds', day, hour, raining ? 1 : 0);
  const inventory = useGame((s) => s.inventory);
  const open = fieldBeds(field.level);
  const next = nextFieldBuild();
  const seeds = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'seed' && inventory[id] > 0) as ItemId[];
  const soil = inventory.soil ?? 0;

  return (
    <Dialog title="Garden field" onClose={() => useGame.setState({ panel: null })} wide>
      {open === 0 ? (
        <Section title="Build the field">
          <p className={ui.p}>
            {t('Dig a few raised beds in front of the cabin. Sow seeds there to grow more seeds: no pots needed, just a little soil.')}
          </p>
          {next && <BuildRow label={t('Build {n} beds', { n: next.beds })} cost={next.cost as Cost} />}
        </Section>
      ) : (
        <>
          <Section title={t('Beds · {n} of {total} sown', { n: field.beds.slice(0, open).filter(Boolean).length, total: open })}>
            <GrowthNote rate={rate} raining={raining} />
            <ul className={ui.list}>
              {field.beds.slice(0, open).map((bed, i) => {
                if (!bed)
                  return (
                    <li key={i} className={ui.card}>
                      <div className={ui.cardTitle}>
                        <span>{t('Bed {n}', { n: i + 1 })}</span>
                        <span className={ui.muted}>{t('Empty')}</span>
                      </div>
                      {seeds.length === 0 ? (
                        <p className={ui.note}>{t('No seeds in your bag. Pick some from the broadleaf trees.')}</p>
                      ) : (
                        <div className={ui.row}>
                          {seeds.map((id) => {
                            const sp = SPECIES[parsePlantItem(id)!.species];
                            return (
                              <button
                                key={id}
                                className={ui.text}
                                onClick={() => plantBed(i, id)}
                                disabled={soil < 1}
                                title={t('{n} seeds back in {hours} in-game hours', { n: sp.fieldSeeds, hours: Math.round(bedSeedHours(sp.id)) })}
                              >
                                <ItemIcon icon="seed" /> {itemDef(id).name} ×{inventory[id]}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </li>
                  );
                const sp = SPECIES[bed.species];
                const stage = potStage(bed, elapsed);
                const progress = potProgress(bed, elapsed);
                return (
                  <li key={i} className={ui.card}>
                    <div className={ui.cardTitle}>
                      <span>
                        <span className={ui.icon}>
                          <ItemIcon icon={stage === 3 ? 'seed' : 'sprout'} />
                        </span>{' '}
                        {t(sp.name)}
                        <span className={ui.muted}> · {t('bed {n}', { n: i + 1 })}</span>
                      </span>
                      <span className={stage === 3 ? ui.good : ui.muted}>
                        {stage === 3 ? t('Seeds ready') : t(STAGE_NAMES[stage])}
                      </span>
                    </div>
                    <div
                      className={hud.progress}
                      role="progressbar"
                      aria-label={t('{name} bed growth', { name: t(sp.name) })}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(progress * 100)}
                    >
                      <div className={hud.progressFill} style={{ width: `${progress * 100}%` }} />
                    </div>
                    {stage === 3 ? (
                      <div className={ui.row}>
                        <button className={`${ui.text} ${ui.primary}`} onClick={() => harvestBed(i)}>
                          {t('Harvest {n} seeds', { n: sp.fieldSeeds })}
                        </button>
                      </div>
                    ) : (
                      <p className={ui.note}>{t('Seeds in about {time} of game time.', { time: hours(potHoursLeft(bed, elapsed) / rate) })}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>
          {next ? (
            <Section title="Expand">
              <p className={ui.note}>
                {t('Add {n} more beds ({total} in all).', { n: next.beds - open, total: next.beds })}
              </p>
              <BuildRow label="Add beds" cost={next.cost as Cost} />
            </Section>
          ) : (
            <p className={`${ui.note} ${ui.good}`}>{t('The field is fully built: {n} beds.', { n: FIELD.builds.at(-1)!.beds })}</p>
          )}
        </>
      )}
    </Dialog>
  );
}
