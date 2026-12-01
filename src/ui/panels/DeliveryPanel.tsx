'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { formatCost, parsePlantItem, plantIcon, type Cost } from '@/game/items';
import { SPECIES } from '@/game/plants';
import { sellPlant } from '@/game/actions';
import { ItemIcon } from '../ItemIcon';
import { Dialog } from '../Dialog';
import ui from '../ui.module.css';

/** Sell grown plants for coins, or trade them for reclaimed materials. */
export function DeliveryPanel() {
  const inventory = useGame((s) => s.inventory);
  const coins = useGame((s) => s.coins);
  const plants = Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === 'plant' && inventory[id] > 0);

  return (
    <Dialog title="Delivery box" onClose={() => useGame.setState({ panel: null })} wide>
      <p className={ui.p}>
        {t('Leave plants here and a buyer collects them from the road.')} <ItemIcon icon="coin" /> {t('{n} coins', { n: coins })}
      </p>
      {plants.length === 0 ? (
        <p className={ui.p}>
          {t('You have no grown plants in your bag. At the potting table, choose “Put in bag” on a mature plant.')}
        </p>
      ) : (
        <ul className={ui.list}>
          {plants.map((id) => {
            const species = parsePlantItem(id)!.species;
            const sp = SPECIES[species];
            return (
              <li key={id} className={ui.card}>
                <div className={ui.cardTitle}>
                  <span>
                    <ItemIcon icon={plantIcon(sp.id)} /> {t(sp.name)}
                  </span>
                  <span>× {inventory[id]}</span>
                </div>
                <div className={ui.row}>
                  <button className={`${ui.text} ${ui.primary}`} onClick={() => sellPlant(species, 'coins')}>
                    {t('Sell for {n} coins', { n: sp.price })}
                  </button>
                  <button className={ui.text} onClick={() => sellPlant(species, 'trade')}>
                    {t('Trade for {cost}', { cost: formatCost(sp.trade as Cost) })}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
