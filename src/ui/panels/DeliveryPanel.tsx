'use client';

import { t } from '@/i18n';

import { useGame } from '@/game/store';
import { formatCost, parsePlantItem, plantIcon, type Cost, type PlantItemKind } from '@/game/items';
import { SPECIES, seedPrice } from '@/game/plants';
import { sellPlant, sellSeeds } from '@/game/actions';
import { ItemIcon } from '../ItemIcon';
import { Dialog } from '../Dialog';
import ui from '../ui.module.css';

/** Sell grown plants for coins or trade them for reclaimed materials; seeds sell for coins only. */
export function DeliveryPanel() {
  const inventory = useGame((s) => s.inventory);
  const coins = useGame((s) => s.coins);
  const held = (kind: PlantItemKind) =>
    Object.keys(inventory).filter((id) => parsePlantItem(id)?.kind === kind && inventory[id] > 0);
  const plants = held('plant');
  const seeds = held('seed');

  return (
    <Dialog title="Delivery box" onClose={() => useGame.setState({ panel: null })} wide>
      <p className={ui.p}>
        {t('Leave plants and seeds here and a buyer collects them from the road.')} <ItemIcon icon="coin" />{' '}
        {t('{n} coins', { n: coins })}
      </p>

      <h3 className={ui.heading}>{t('Plants')}</h3>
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

      <h3 className={ui.heading}>{t('Seeds')}</h3>
      {seeds.length === 0 ? (
        <p className={ui.p}>{t('No seeds in your bag.')}</p>
      ) : (
        <ul className={ui.list}>
          {seeds.map((id) => {
            const species = parsePlantItem(id)!.species;
            const count = inventory[id];
            const price = seedPrice(species);
            return (
              <li key={id} className={ui.card}>
                <div className={ui.cardTitle}>
                  <span>
                    <ItemIcon icon="seed" /> {t('{species} seeds', { species: t(SPECIES[species].name) })}
                  </span>
                  <span>× {count}</span>
                </div>
                <div className={ui.row}>
                  <button className={`${ui.text} ${ui.primary}`} onClick={() => sellSeeds(species, 1)}>
                    {t('Sell 1 for {n} coins', { n: price })}
                  </button>
                  {count > 1 && (
                    <button className={ui.text} onClick={() => sellSeeds(species, count)}>
                      {t('Sell all for {n} coins', { n: price * count })}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
