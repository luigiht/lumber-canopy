'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { slotPlace } from '@/config/stations';
import { parsePlantItem, plantIcon } from '@/game/items';
import { SPECIES } from '@/game/plants';
import { pickUpPlant, placePlant } from '@/game/actions';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';

/** A plant spot (on the porch or inside the cabin): choose a grown plant for it, or pick up the one that's there. */
export function PlacePanel() {
  const slot = useGame((s) => s.placeSlot);
  const decor = useGame((s) => s.decor);
  const inventory = useGame((s) => s.inventory);
  const upgraded = useGame((s) => s.cabinUpgrade.done);
  if (slot === null) return null;
  const current = decor[slot];
  const close = () => useGame.setState({ panel: null, placeSlot: null });
  const plants = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'plant' && inventory[id] > 0);

  return (
    <Dialog title={t('{place} plant spot', { place: t(slotPlace(slot, upgraded)) })} onClose={close}>
      {current ? (
        <div className={ui.spread}>
          <span className={ui.p}>
            <ItemIcon icon={plantIcon(current)} /> {t('{name} lives here.', { name: t(SPECIES[current].name) })}
          </span>
          <button className={ui.text} onClick={() => pickUpPlant(slot)}>
            {t('Pick up')}
          </button>
        </div>
      ) : plants.length === 0 ? (
        <p className={ui.p}>
          {t('You have no grown plants in your bag. Grow one at the potting table, then choose “Put in bag” when it’s mature.')}
        </p>
      ) : (
        <>
          <p className={ui.p}>{t('Which plant should go here?')}</p>
          <ul className={ui.list}>
            {plants.map((id) => {
              const species = parsePlantItem(id)!.species;
              return (
                <li key={id} className={ui.spread}>
                  <span>
                    <ItemIcon icon={plantIcon(species)} /> {t(SPECIES[species].name)} × {inventory[id]}
                  </span>
                  <button
                    className={`${ui.text} ${ui.primary}`}
                    onClick={() => {
                      placePlant(species, slot);
                      close();
                    }}
                  >
                    {t('Place here')}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Dialog>
  );
}
