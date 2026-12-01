'use client';

import { t } from '@/i18n';
import { growthRate } from '@/config/seasons';
import { GrowthNote } from './GrowthNote';

import { useGame } from '@/game/store';
import { DECOR_SLOTS, slotPlace } from '@/config/stations';
import { itemDef, parsePlantItem, plantIcon, type ItemId } from '@/game/items';
import { SPECIES, STAGE_NAMES, potHoursLeft, potProgress, potStage, type SpeciesId } from '@/game/plants';
import { count, pickUpPlant, plant, potUp, tableCapacity, takeCuttings } from '@/game/actions';
import { Dialog, Section } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import hud from '../hud.module.css';
import ui from '../ui.module.css';

const hours = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h.toFixed(h < 10 ? 1 : 0)} h`);

/**
 * Plant management: pots growing on the potting table (with growth stage and time left), mature
 * plants to put in the bag or propagate, and planting new ones when standing at the table. Plants are
 * placed by walking to a plant spot (see PlacePanel).
 */
export function PlantsPanel({ atTable }: { atTable: boolean }) {
  const { pots, growth, inventory, decor, day, hour } = useGame();
  // Pots grow on their own clock, at the season's pace.
  const elapsed = growth.pots;
  const rate = growthRate('pots', day, hour);
  const capacity = tableCapacity();
  const startable = Object.keys(inventory).filter((id) => {
    const p = parsePlantItem(id);
    return p && p.kind !== 'plant' && inventory[id] > 0;
  }) as ItemId[];
  const bagPlants = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'plant' && inventory[id] > 0);
  const placed = decor.filter(Boolean).length;

  return (
    <Dialog title={atTable ? t('Potting table') : t('Plants')} onClose={() => useGame.setState({ panel: null })} wide>
      <Section title={t('On the potting table · {n} of {total}', { n: pots.length, total: capacity })}>
        <GrowthNote rate={rate} />
        {pots.length === 0 ? (
          <p className={ui.p}>{t('Nothing growing yet.')}</p>
        ) : (
          <ul className={ui.list}>
            {pots.map((pot) => {
              const sp = SPECIES[pot.species];
              const stage = potStage(pot, elapsed);
              const progress = potProgress(pot, elapsed);
              return (
                <li key={pot.id} className={ui.card}>
                  <div className={ui.cardTitle}>
                    <span>
                      <span className={ui.icon}>
                        <ItemIcon icon={stage === 3 ? plantIcon(pot.species) : 'sprout'} />
                      </span>{' '}
                      {t(sp.name)}
                      <span className={ui.muted}> · {pot.from === 'seed' ? t('from seed') : t('from cutting')}</span>
                    </span>
                    <span className={stage === 3 ? ui.good : ui.muted}>
                      {t('Stage {n}: {name}', { n: stage, name: t(STAGE_NAMES[stage]) })}
                    </span>
                  </div>
                  <div
                    className={hud.progress}
                    role="progressbar"
                    aria-label={t('{name} growth', { name: t(sp.name) })}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(progress * 100)}
                  >
                    <div className={hud.progressFill} style={{ width: `${progress * 100}%` }} />
                  </div>
                  {stage === 3 ? (
                    <div className={ui.row}>
                      <button className={`${ui.text} ${ui.primary}`} onClick={() => potUp(pot.id)}>
                        {t('Put in bag')}
                      </button>
                      <button className={ui.text} onClick={() => takeCuttings(pot.id)}>
                        {t('Take {n} cuttings', { n: sp.cuttings })}
                      </button>
                    </div>
                  ) : (
                    <p className={ui.note}>{t('Mature in about {time} of game time.', { time: hours(potHoursLeft(pot, elapsed) / rate) })}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Plant something">
        {atTable ? (
          <>
            <p className={ui.note}>
              {t('Each plant needs a pot ({pots}) and soil ({soil}) plus a seed or cutting.', { pots: count('pot'), soil: count('soil') })}
            </p>
            {startable.length === 0 ? (
              <p className={ui.p}>{t('No seeds or cuttings. Take cuttings from a mature plant, or fish for bottles.')}</p>
            ) : (
              <ul className={ui.list}>
                {startable.map((id) => (
                  <li key={id} className={ui.spread}>
                    <span>
                      <span className={ui.icon}>
                        <ItemIcon icon={itemDef(id).icon} />
                      </span> {itemDef(id).name} × {inventory[id]}
                    </span>
                    <button className={ui.text} onClick={() => plant(id)} disabled={pots.length >= capacity}>
                      {t('Plant')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className={ui.p}>{t('Visit the potting table to plant seeds and cuttings.')}</p>
        )}
      </Section>

      <Section title="In your bag">
        {bagPlants.length === 0 ? (
          <p className={ui.p}>{t('No grown plants in your bag.')}</p>
        ) : (
          <>
            <p className={ui.note}>{t('Walk to an empty plant spot (a saucer, outside or in the cabin) to place one there.')}</p>
            <ul className={ui.list}>
              {bagPlants.map((id) => (
                <li key={id}>
                  <ItemIcon icon={plantIcon(parsePlantItem(id)!.species)} /> {t(SPECIES[parsePlantItem(id)!.species].name)} × {inventory[id]}
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      {/* Plants on display are managed from the Plants panel (P), not at the potting table. */}
      {!atTable && (
        <Section title={t('In and around your cabin · {n} of {total}', { n: placed, total: DECOR_SLOTS.length })}>
          <p className={ui.note}>{t('Every 4 plants on display makes room for one more pot on the table.')}</p>
          {placed > 0 && (
            <ul className={ui.list}>
              {decor.map((sp, i) =>
                sp ? (
                  <li key={i} className={ui.spread}>
                    <span>
                      <ItemIcon icon={plantIcon(sp as SpeciesId)} /> {t(SPECIES[sp as SpeciesId].name)}
                      <span className={ui.muted}> · {t(slotPlace(i))}</span>
                    </span>
                    <button className={ui.text} onClick={() => pickUpPlant(i)}>
                      {t('Pick up')}
                    </button>
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </Section>
      )}
    </Dialog>
  );
}
