import type { Cost } from '@/game/items';

/**
 * The farmers market at the lake: what each stall offers and what it asks in return. Prices mix coins
 * and goods; the third list is what the market buys from the player. Everything on sale is grown by
 * the valley's growers or salvaged and secondhand, in keeping with "Nothing is harvested by force".
 * Stock never runs out.
 */
export type MarketStall = 'plants' | 'goods' | 'buys';

export interface MarketOffer {
  id: string;
  stall: MarketStall;
  /** What the player gets (coins count too, for what the market buys). */
  gives: Cost;
  /** What it costs. */
  cost: Cost;
}

export const MARKET_OFFERS: MarketOffer[] = [
  // The plant stall: the three plants only the market has, and a couple of hard-to-find ones.
  { id: 'jadeSeeds', stall: 'plants', gives: { 'seed:jade': 2 }, cost: { coins: 6 } },
  { id: 'jadeCutting', stall: 'plants', gives: { 'cutting:jade': 1 }, cost: { coins: 5, scrapWood: 2 } },
  { id: 'anthuriumSeeds', stall: 'plants', gives: { 'seed:anthurium': 2 }, cost: { coins: 8 } },
  { id: 'anthuriumCutting', stall: 'plants', gives: { 'cutting:anthurium': 1 }, cost: { coins: 6, rope: 1 } },
  { id: 'calamondinSeeds', stall: 'plants', gives: { 'seed:calamondin': 2 }, cost: { coins: 12 } },
  { id: 'calamondinCutting', stall: 'plants', gives: { 'cutting:calamondin': 1 }, cost: { coins: 10, glass: 1 } },
  { id: 'orchidSeeds', stall: 'plants', gives: { 'seed:orchid': 1 }, cost: { coins: 15 } },
  { id: 'monsteraCutting', stall: 'plants', gives: { 'cutting:monstera': 1 }, cost: { coins: 8, stone: 3 } },
  // The goods stall: the scarcer building materials, pots and soil.
  { id: 'rope', stall: 'goods', gives: { rope: 2 }, cost: { coins: 6 } },
  { id: 'nails', stall: 'goods', gives: { nails: 3 }, cost: { coins: 3, scrapWood: 2 } },
  { id: 'glass', stall: 'goods', gives: { glass: 2 }, cost: { coins: 5, stone: 2 } },
  { id: 'metal', stall: 'goods', gives: { metal: 2 }, cost: { coins: 8 } },
  { id: 'copper', stall: 'goods', gives: { copper: 1 }, cost: { coins: 18, driftwood: 4 } },
  { id: 'soil', stall: 'goods', gives: { soil: 2 }, cost: { coins: 2 } },
  { id: 'pot', stall: 'goods', gives: { pot: 1 }, cost: { coins: 2, scrapWood: 1 } },
  // What the market buys: common materials, for coins.
  { id: 'sellDriftwood', stall: 'buys', gives: { coins: 4 }, cost: { driftwood: 6 } },
  { id: 'sellScrapWood', stall: 'buys', gives: { coins: 3 }, cost: { scrapWood: 6 } },
  { id: 'sellStone', stall: 'buys', gives: { coins: 3 }, cost: { stone: 8 } },
];

export const marketOffer = (id: string) => MARKET_OFFERS.find((o) => o.id === id);
