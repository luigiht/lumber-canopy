'use client';

import { t } from '@/i18n';
import { useGame } from '@/game/store';
import { formatCost, itemDef, parsePlantItem, plantIcon } from '@/game/items';
import { SPECIES } from '@/game/plants';
import { buyOffer, canAfford, missingFor } from '@/game/actions';
import { MARKET_OFFERS, type MarketOffer, type MarketStall } from '@/config/market';
import { useState } from 'react';
import { Dialog } from '../Dialog';
import { ItemIcon } from '../ItemIcon';
import ui from '../ui.module.css';
import hud from '../hud.module.css';

const STALLS: { id: MarketStall; label: string; intro: string }[] = [
  { id: 'plants', label: 'Plants and seeds', intro: 'Grown by the valley’s gardeners, including three plants you won’t find anywhere else.' },
  { id: 'goods', label: 'Tools and goods', intro: 'Salvaged and secondhand: the materials that are hard to find in the river.' },
  { id: 'buys', label: 'The market buys', intro: 'Spare driftwood, scrap wood and stones, for coins.' },
];

/** What an offer is, in words and with an icon: the item it gives (or, for what the market buys, the item it takes). */
function describe(offer: MarketOffer) {
  const [id, n] = Object.entries(offer.stall === 'buys' ? offer.cost : offer.gives)[0] as [string, number];
  const plant = parsePlantItem(id);
  // Seeds and cuttings show their plant, so the new kinds stand out.
  const icon = plant ? plantIcon(plant.species) : itemDef(id).icon;
  return { icon, title: `${n} × ${itemDef(id).name}`, blurb: plant ? t(SPECIES[plant.species].blurb) : itemDef(id).use };
}

/** The farmers market by the lake: three tabs of offers, each a card with its price and a button. */
export function MarketPanel() {
  const opened = useGame((s) => s.marketStall);
  const coins = useGame((s) => s.coins);
  // Re-render as the bag changes, so prices show what's affordable.
  useGame((s) => s.inventory);
  const [stall, setStall] = useState<MarketStall>(opened);
  const info = STALLS.find((s) => s.id === stall)!;

  return (
    <Dialog title={t('Farmers market')} onClose={() => useGame.setState({ panel: null })} wide>
      <div className={hud.segmented} role="tablist" aria-label={t('Market stalls')}>
        {STALLS.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={stall === s.id}
            className={`${ui.text} ${stall === s.id ? ui.primary : ''}`}
            onClick={() => setStall(s.id)}
          >
            {t(s.label)}
          </button>
        ))}
      </div>
      <p className={ui.p}>
        {t(info.intro)} <ItemIcon icon="coin" /> {t('{n} coins', { n: coins })}
      </p>
      <ul className={ui.list} role="tabpanel" aria-label={t(info.label)}>
        {MARKET_OFFERS.filter((o) => o.stall === stall).map((o) => {
          const d = describe(o);
          const ok = canAfford(o.cost);
          return (
            <li key={o.id} className={ui.card}>
              <div className={ui.cardTitle}>
                <span>
                  <span className={ui.icon}>
                    <ItemIcon icon={d.icon} />
                  </span>{' '}
                  {d.title}
                </span>
                {o.stall === 'buys' && <span>{t('Pays {cost}', { cost: formatCost(o.gives) })}</span>}
              </div>
              {o.stall !== 'buys' && <p className={ui.note}>{d.blurb}</p>}
              <div className={ui.costRow}>
                <span className={`${ui.small} ${ok ? ui.good : ui.warn}`}>
                  {o.stall === 'buys' ? t('Takes {cost}', { cost: formatCost(o.cost) }) : formatCost(o.cost)}
                  {!ok && ` ${t('(need {cost} more)', { cost: formatCost(missingFor(o.cost)) })}`}
                </span>
                <button className={`${ui.text} ${ok ? ui.primary : ''}`} onClick={() => buyOffer(o.id)} disabled={!ok}>
                  {o.stall === 'buys' ? t('Sell') : t('Buy')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
