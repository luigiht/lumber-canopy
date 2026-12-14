'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { slotPlace } from '@/config/stations';
import { HOUSE_ROOM_NAMES, HOUSE_SLOTS } from '@/config/houseInterior';
import { parsePlantItem, plantIcon } from '@/game/items';
import { SPECIES } from '@/game/plants';
import { pickUpHousePlant, pickUpPlant, placeHousePlant, placePlant } from '@/game/actions';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';

/** A plant spot (on the porch, inside the cabin or in the spire house): choose a grown plant for it, or pick up the one that's there. */
export function PlacePanel() {
  const slot = useGame((s) => s.placeSlot);
  const house = useGame((s) => s.placeIn === 'house');
  const decor = useGame((s) => (house ? s.spireHouse.decor : s.decor));
  const inventory = useGame((s) => s.inventory);
  const upgraded = useGame((s) => s.cabinUpgrade.done);
  if (slot === null || (house && !HOUSE_SLOTS[slot])) return null;
  const current = decor[slot];
  const place = house ? HOUSE_ROOM_NAMES[HOUSE_SLOTS[slot].room] : slotPlace(slot, upgraded);
  const put = house ? placeHousePlant : placePlant;
  const pickUp = house ? pickUpHousePlant : pickUpPlant;
  const close = () => useGame.setState({ panel: null, placeSlot: null });
  const plants = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'plant' && inventory[id] > 0);

  return (
    <Dialog title={t('{place} plant spot', { place: t(place) })} onClose={close}>
      {current ? (
        <div className={ui.spread}>
          <span className={ui.p}>
            <ItemIcon icon={plantIcon(current)} /> {t('{name} lives here.', { name: t(SPECIES[current].name) })}
          </span>
          <button className={ui.text} onClick={() => pickUp(slot)}>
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
                      put(species, slot);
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
