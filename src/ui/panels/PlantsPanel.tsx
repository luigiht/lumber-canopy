'use client';

import { t } from '@/i18n';
import { SEASONS, growthRate } from '@/config/seasons';
import { GrowthNote } from './GrowthNote';

import { useGame } from '@/game/store';
import { slotPlace } from '@/config/stations';
import { itemDef, parsePlantItem, plantIcon, type ItemId } from '@/game/items';
import { SPECIES, STAGE_NAMES, potHoursLeft, potProgress, potStage, type SpeciesId } from '@/game/plants';
import { count, pickUpPlant, plant, potUp, potsAt, slotCount, takeCuttings, type PotPlace } from '@/game/actions';
import { Dialog, Section } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import hud from '../hud.module.css';
import ui from '../ui.module.css';

const hours = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h.toFixed(h < 10 ? 1 : 0)} h`);

/**
 * Plant management. At the potting table: the pots growing there (with growth stage and time left),
 * mature plants to put in the bag or propagate, and planting new ones. From the Plants panel (P): the
 * grown plants in the bag and those on display. Plants are placed by walking to a plant spot (see
 * PlacePanel). In the greenhouse it's the potting table's part again, for the pots on its benches,
 * which grow at the summer pace all year.
 */
export function PlantsPanel({ at }: { at: PotPlace | null }) {
  const { inventory, decor, day, hour } = useGame();
  const atTable = at !== null;
  const place = at ?? 'table';
  const glass = at === 'greenhouse';
  // Pots grow on their own clock: at the season's pace on the table, always summer's under glass.
  const { pots, clock: elapsed, capacity } = potsAt(place);
  const rate = glass ? SEASONS.Summer.growth.pots : growthRate('pots', day, hour);
  const startable = Object.keys(inventory).filter((id) => {
    const p = parsePlantItem(id);
    return p && p.kind !== 'plant' && inventory[id] > 0;
  }) as ItemId[];
  const bagPlants = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'plant' && inventory[id] > 0);
  const placed = decor.filter(Boolean).length;
  const upgraded = useGame((s) => s.cabinUpgrade.done);

  return (
    <Dialog title={glass ? t('Greenhouse') : atTable ? t('Potting table') : t('Plants')} onClose={() => useGame.setState({ panel: null })} wide>
      {/* Growing and planting happen at the potting table; the Plants panel (P) only lists grown plants. */}
      {atTable && (
        <>
          <Section
            title={
              glass
                ? t('On the benches · {n} of {total}', { n: pots.length, total: capacity })
                : t('On the potting table · {n} of {total}', { n: pots.length, total: capacity })
            }
          >
            {glass ? (
              <p className={ui.note}>{t('Under glass it’s always summer: growing at {n}% speed, whatever the season.', { n: Math.round(rate * 100) })}</p>
            ) : (
              <GrowthNote rate={rate} />
            )}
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
                          <button className={`${ui.text} ${ui.primary}`} onClick={() => potUp(pot.id, place)}>
                            {t('Put in bag')}
                          </button>
                          <button className={ui.text} onClick={() => takeCuttings(pot.id, place)}>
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
                    <button className={ui.text} onClick={() => plant(id, place)} disabled={pots.length >= capacity}>
                      {t('Plant')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}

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
        <Section title={t('In and around your cabin · {n} of {total}', { n: placed, total: slotCount() })}>
          <p className={ui.note}>{t('Every 4 plants on display makes room for one more pot on the table.')}</p>
          {placed > 0 && (
            <ul className={ui.list}>
              {decor.map((sp, i) =>
                sp ? (
                  <li key={i} className={ui.spread}>
                    <span>
                      <ItemIcon icon={plantIcon(sp as SpeciesId)} /> {t(SPECIES[sp as SpeciesId].name)}
                      <span className={ui.muted}> · {t(slotPlace(i, upgraded))}</span>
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
