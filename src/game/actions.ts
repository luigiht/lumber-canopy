import { t } from '@/i18n';
import { useGame, type BuildState, type Panel } from './store';
import { CABIN } from '@/config/cabin';
import { BASE_DECOR_COUNT, DECOR_SLOTS, TABLE_SLOTS, activeSlotIndices, slotPlace, stationById } from '@/config/stations';
import { CABIN_UPGRADE, CABIN_UPGRADE_HOURS } from '@/config/cabinUpgrade';
import { CANOE } from '@/config/canoe';
import { VALLEY_JETTY } from '@/config/lake';
import { marketOffer, type MarketStall } from '@/config/market';
import { formatCost, itemDef, parsePlantItem, type Cost, type ItemId } from './items';
import { rollBirdGift, rollCatch, rollGuestGift, rollOtterFind, rollTreeSeed, rollWildlifeGift } from './loot';
import { GUESTS, GUEST_DEFS, guestsIn, type GuestId } from '@/config/guests';
import { BIRDS } from '@/config/birds';
import { WILDLIFE, WILDLIFE_BY_SEASON, WILDLIFE_DEFS, type WildlifeId } from '@/config/wildlife';
import { FIELD, fieldBeds } from '@/config/field';
import { GREENHOUSE, GREENHOUSE_CAPACITY } from '@/config/greenhouse';
import { SPIRE_HOUSE } from '@/config/spireHouse';
import { HOUSE_ROOM_NAMES, HOUSE_SLOTS, type HouseFloor } from '@/config/houseInterior';
import { FRIEND_FEEDS, OTTER_DEFAULT_NAME, OTTER_LEVELS, checkOtterName, isBestFriend, isFriend, otterLevel } from './otter';
import { SEED_FACTOR, SPECIES, potStage, seedPrice, type Bed, type Pot, type SpeciesId } from './plants';
import { ROCK_MAX, ROCK_REFILL_HOURS, TREE_REGROW_HOURS, type NodeState } from './save';
import { daylight, growthRate, seasonOf } from '@/config/seasons';
import { MAX_TOOL_LEVEL, TOOLS, TOOL_STATS, levelIndex, type ToolId } from './tools';
import { requestSave } from './session';
import { MAX_COMPOST_LEVEL, compostStats, COMPOST_LEVELS } from '@/config/compost';
import {
  CHAPTER_IDS,
  CHAPTER_NAMES,
  CHAPTER_REWARDS,
  chapterComplete,
  findPageFor,
  journalComplete,
  pageId,
  pageName,
  rewardText,
  type Chapter,
  type JournalSave,
} from './journal';
import type { WeatherKind } from '@/config/seasons';

/* Game rules: everything the player does goes through here, and changes the store. */

const get = useGame.getState;
const set = useGame.setState;

// ---- Messages ---------------------------------------------------------------------------------

let toastId = 0;
export function toast(text: string, tone: 'info' | 'good' | 'rare' | 'warn' = 'info') {
  const id = ++toastId;
  set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), tone === 'rare' ? 5500 : 3800);
}

/** One-time hints, remembered for this session. */
const shown = new Set<string>();
function once(key: string, text: string, tone: 'info' | 'good' = 'info') {
  if (shown.has(key)) return;
  shown.add(key);
  toast(text, tone);
}

// ---- Inventory --------------------------------------------------------------------------------

export const count = (id: string) => get().inventory[id] ?? 0;

export function missingFor(cost: Cost): Cost {
  const s = get();
  const out: Cost = {};
  for (const [id, n] of Object.entries(cost) as [keyof Cost, number][]) {
    const have = id === 'coins' ? s.coins : (s.inventory[id] ?? 0);
    if (have < n) out[id] = n - have;
  }
  return out;
}

export const canAfford = (cost: Cost) => Object.keys(missingFor(cost)).length === 0;

function spend(cost: Cost) {
  if (!canAfford(cost)) return false;
  set((s) => {
    const inventory = { ...s.inventory };
    let coins = s.coins;
    for (const [id, n] of Object.entries(cost) as [keyof Cost, number][]) {
      if (id === 'coins') coins -= n;
      else inventory[id] = (inventory[id] ?? 0) - n;
      if (id !== 'coins' && inventory[id] <= 0) delete inventory[id];
    }
    return { inventory, coins };
  });
  return true;
}

/** Adds items to the bag; `coins` go to the purse. */
function give(items: Partial<Record<string, number>>) {
  set((s) => {
    const inventory = { ...s.inventory };
    let coins = s.coins;
    for (const [id, n] of Object.entries(items)) {
      if (!n) continue;
      if (id === 'coins') coins += n;
      else inventory[id] = (inventory[id] ?? 0) + n;
    }
    return { inventory, coins };
  });
}

// ---- Tools ------------------------------------------------------------------------------------

export function selectTool(id: ToolId) {
  if (get().riding) {
    toast(t('Land the canoe before switching tools.'), 'info');
    return;
  }
  if (id !== 'rod' && get().fishing) stopFishing();
  if (get().selectedTool !== id) set({ selectedTool: id });
  get().engine?.setTool(id);
  tutorialEvent('tools');
}

export function upgradeTool(id: ToolId) {
  const level = get().tools[id];
  if (level >= MAX_TOOL_LEVEL) return;
  const cost = TOOLS[id].upgrades[level - 1];
  if (!spend(cost)) {
    toast(t('Not enough yet. You still need {cost}.', { cost: formatCost(missingFor(cost)) }), 'warn');
    return;
  }
  set((s) => ({ tools: { ...s.tools, [id]: level + 1 } }));
  if (id === 'hammer') get().engine?.setBuildSpeed(TOOL_STATS.hammer.buildSpeed[levelIndex(level + 1)]);
  toast(t('{tool} upgraded to level {level}: {effect}.', { tool: t(TOOLS[id].name), level: level + 1, effect: t(TOOLS[id].effects[level]) }), 'good');
  requestSave();
}

export const POT_COST: Cost = { scrapWood: 2 };

export function craftPot() {
  if (!spend(POT_COST)) {
    toast(t('A pot needs {cost}.', { cost: formatCost(POT_COST) }), 'warn');
    return;
  }
  give({ pot: 1 });
  toast(t('Made a planter pot from scrap wood.'), 'good');
  requestSave();
}

// ---- The canoe --------------------------------------------------------------------------------

/** Hammering away at the canoe right now (cancelled if the player walks off). */
let canoeWorking = false;

/**
 * Builds the canoe at the workbench: pays the first time, then hammers for a few seconds (quicker with
 * a better hammer). Walking off leaves it half built, already paid for; building again finishes it.
 */
export function buildCanoe() {
  const s = get();
  const engine = s.engine;
  if (!engine || s.canoe === 'built') return;
  if (s.canoe === 'none') {
    if (!spend(CANOE.cost)) {
      toast(t('Not enough yet. You still need {cost}.', { cost: formatCost(missingFor(CANOE.cost)) }), 'warn');
      return;
    }
    set({ canoe: 'paid' });
    requestSave();
  }
  set({ panel: null });
  canoeWorking = true;
  engine.setTool('hammer');
  toast(t('You start building the canoe.'));
  engine.work('workbench', CANOE.seconds / TOOL_STATS.hammer.buildSpeed[levelIndex(s.tools.hammer)], () => {
    canoeWorking = false;
    set({ canoe: 'built' });
    engine.setTool(get().selectedTool);
    toast(t('Your canoe is finished! It’s in slot {key} of your toolbar.', { key: CANOE.key }), 'rare');
    requestSave();
  });
}

/** The player walked off mid-build: the canoe waits, half built, at the workbench. */
export function canoeWorkCancelled() {
  if (!canoeWorking) return;
  canoeWorking = false;
  get().engine?.setTool(get().selectedTool);
  toast(t('The canoe waits half built at the workbench. Come back to finish it.'));
}

/**
 * Slot 4: the canoe. In the valley, walk to the jetty below the bridge and paddle down to the lake.
 * At the lake, walk to the canoe and get in, or (paddling) head for the nearest jetty and land.
 */
export function pickCanoe() {
  const s = get();
  const engine = s.engine;
  if (s.canoe !== 'built' || !engine) return;
  if (s.area === 'lake') {
    if (s.inside) toast(t('Step outside first: your canoe is tied up at a jetty.'));
    else if (s.riding) engine.paddleToNearestJetty();
    else if (engine.canoeJetty) engine.goTo(engine.canoeJetty);
    return;
  }
  if (s.inside) {
    toast(t('Your canoe is tied up at the jetty below the bridge.'));
    return;
  }
  if (!engine.goTo(VALLEY_JETTY.id)) toast(t('Your canoe is tied up at the jetty below the bridge.'));
}

/** The canoe trip's screen fade, and a word on arrival. */
export function onTripPhase(phase: 'fade' | 'loading' | 'clear' | 'done', to: 'lake' | 'valley') {
  if (phase === 'fade') set({ trip: { phase: 'fading', to }, panel: null });
  else if (phase === 'loading') set({ trip: { phase: 'fading', to, loading: true } });
  else if (phase === 'clear') set({ trip: { phase: 'clearing', to } });
  else {
    set({ trip: null });
    if (to === 'lake') {
      once('lake', t('Welcome to the lake! The farmers market is up the path from the jetty.'), 'good');
      const h = get().spireHouse;
      if (!h.visited) {
        set({ spireHouse: { ...h, visited: true } });
        toast(t('Across the lake from the market stand the ruins of an old spire house. Bring materials to rebuild it.'), 'rare');
      }
    } else toast(t('Home again. Your canoe is tied up at the jetty.'));
    requestSave();
  }
}

// ---- The farmers market -----------------------------------------------------------------------

/** Buys (or sells) one of the market's offers: pays its price, then gets what it gives. */
export function buyOffer(id: string) {
  const offer = marketOffer(id);
  if (!offer) return;
  if (!spend(offer.cost)) {
    toast(t('Not enough yet. You still need {cost}.', { cost: formatCost(missingFor(offer.cost)) }), 'warn');
    return;
  }
  give(offer.gives);
  toast(offer.stall === 'buys' ? t('Sold for {cost}.', { cost: formatCost(offer.gives) }) : t('Bought {items}.', { items: formatCost(offer.gives) }), 'good');
  requestSave();
}

export type { MarketStall };

// ---- Photo mode -------------------------------------------------------------------------------

/** Photo mode on: panels close, fishing stops, the clock stands still and the camera is free. */
export function enterPhotoMode() {
  const s = get();
  if (!s.engine || s.photo) return;
  if (s.fishing) stopFishing();
  s.engine.enterPhoto();
  set({ photo: true, panel: null, uiHidden: false });
}

/** Back to the game: the real time, season and weather, and the usual camera. */
export function exitPhotoMode() {
  const s = get();
  if (!s.photo) return;
  s.engine?.exitPhoto();
  set({ photo: false, uiHidden: false });
}

// ---- Panels and the tutorial ------------------------------------------------------------------

export function openPanel(panel: Panel) {
  set({ panel });
  if (panel === 'inventory') tutorialEvent('inventory');
}

export const TUTORIAL_STEPS = ['move', 'interact', 'inventory', 'tools'] as const;
export type TutorialEvent = (typeof TUTORIAL_STEPS)[number];

export function tutorialEvent(kind: TutorialEvent) {
  const { tutorial, arrived } = get();
  if (tutorial.done || !arrived || TUTORIAL_STEPS[tutorial.step] !== kind) return;
  const step = tutorial.step + 1;
  if (step >= TUTORIAL_STEPS.length) finishTutorial();
  else set({ tutorial: { done: false, step } });
}

export function finishTutorial(skipped = false) {
  set({ tutorial: { done: true, step: TUTORIAL_STEPS.length } });
  get().engine?.setGate(false);
  toast(skipped ? t('Tutorial skipped. The bridge is open.') : t('Nicely done! Cross the bridge to your plot.'), 'good');
  requestSave();
}

// ---- Stations ---------------------------------------------------------------------------------

/** The player arrived at a station: do what it's for. */
export function interact(stationId: string) {
  if (stationId === 'otter') {
    tutorialEvent('interact');
    openPanel('otter');
    return;
  }
  if (stationId === 'bird') {
    if (get().birdHere) openPanel('bird');
    return;
  }
  if (stationId === 'wildlife') {
    if (get().wildlifeHere && !get().wildlifeBusy) openPanel('wildlife');
    return;
  }
  if (stationId === 'guest') {
    if (get().guests.phase === 'asking') openPanel('guest');
    return;
  }
  if (stationId === 'guestChat') {
    const g = get().guests;
    if (g.phase === 'staying' && g.id) toast(t(GUEST_DEFS[g.id].chat));
    return;
  }
  const def = stationById(stationId);
  if (!def) return;
  tutorialEvent('interact');
  switch (def.kind) {
    case 'fishing':
      startFishing();
      break;
    case 'rocks':
      gatherRock(Number(stationId.split(':')[1]));
      break;
    case 'compost':
      gatherSoil();
      break;
    case 'tree':
      pickSeeds(Number(stationId.split(':')[1]));
      break;
    case 'door':
      if (get().build.phase !== 'done') toast(t('Finish building the cabin first.'));
      else {
        get().engine?.enterInterior();
        once('inside', t('Welcome home! Click a saucer to place a plant in each room.'), 'good');
      }
      break;
    case 'exit':
      get().engine?.exitInterior();
      break;
    case 'stairsUp':
      get().engine?.setFloor(1);
      break;
    case 'stairsDown':
      get().engine?.setFloor(0);
      break;
    case 'bed':
      openPanel('bed');
      break;
    case 'guestGift':
      if (get().guests.gift) openPanel('guestNote');
      break;
    case 'slot':
      if (def.slot === undefined || !slotAvailable(def.slot)) return;
      set({ placeSlot: def.slot, placeIn: 'cabin' });
      openPanel('place');
      break;
    case 'greenhouse':
      if (get().greenhouseBuild.phase === 'done') openPanel('greenhouse');
      break;
    case 'jetty':
      if (get().canoe !== 'built') toast(t('Build a canoe at the workbench to paddle down the river.'));
      else get().engine?.startTrip('lake');
      break;
    case 'berth': {
      const engine = get().engine;
      if (!engine || get().riding) break;
      if (engine.canoeJetty !== stationId) {
        const at = stationById(engine.canoeJetty ?? '');
        if (at) toast(t('Your canoe is tied up at the {jetty}.', { jetty: t(at.name).toLowerCase() }));
        break;
      }
      if (engine.board(stationId))
        once('paddle', t('Click the water to paddle there, or a jetty to land. Paddle into the river mouth to go home.'), 'good');
      break;
    }
    case 'market':
      set({ marketStall: stationId === 'market:goods' ? 'goods' : 'plants' });
      openPanel('market');
      once('market', t('The farmers market takes coins and goods for its plants and materials, and buys driftwood, scrap wood and stones.'));
      break;
    case 'spireDoor':
      if (get().spireHouseBuild.phase !== 'done') goBuild('spireHouse');
      else {
        get().engine?.enterHouse();
        once('house', t('The spire house is yours to fill with plants. Click a saucer to place one, on any of its three floors.'), 'good');
      }
      break;
    case 'houseExit':
      get().engine?.exitHouse();
      break;
    case 'houseStairs':
      get().engine?.setHouseFloor(Number(stationId.split(':')[2]) as HouseFloor);
      break;
    case 'houseSlot':
      if (def.slot === undefined) return;
      set({ placeSlot: def.slot, placeIn: 'house' });
      openPanel('place');
      break;
    default:
      openPanel(def.kind);
  }
}

function startNodeRefill(node: NodeState, take: number, hours: number): NodeState {
  const left = node.left - take;
  return { left, refillAt: node.refillAt || get().elapsed + hours };
}

export const hoursText = (h: number) => (h < 1 ? t('less than an hour') : t('about {n} in-game hours', { n: Math.ceil(h) }));

export function gatherRock(index: number) {
  const s = get();
  const node = s.rocks[index];
  const engine = s.engine;
  if (!node || !engine) return;
  if (node.left <= 0) {
    toast(t('Picked clean. The river will wash more stones here in {time}.', { time: hoursText(node.refillAt - s.elapsed) }));
    return;
  }
  const withPick = s.selectedTool === 'pickaxe';
  const li = levelIndex(s.tools.pickaxe);
  const seconds = withPick ? TOOL_STATS.pickaxe.seconds[li] : TOOL_STATS.hands.seconds;
  const amount = withPick
    ? TOOL_STATS.pickaxe.amount[li] + (Math.random() < TOOL_STATS.pickaxe.bonusChance[li] ? 1 : 0)
    : TOOL_STATS.hands.amount;
  if (!withPick) once('pickaxe', t('Tip: hold the pickaxe (3) to gather stones faster.'));
  engine.setTool(withPick ? 'pickaxe' : null);
  engine.work(`rocks:${index}`, seconds, () => {
    const now = get();
    const n = now.rocks[index];
    const take = Math.min(amount, n.left);
    const rocks = now.rocks.slice();
    rocks[index] = startNodeRefill(n, take, ROCK_REFILL_HOURS);
    set({ rocks, stats: { ...now.stats, gathered: now.stats.gathered + take } });
    give({ stone: take });
    toast(`+${take} ${t('Stones')}`, 'good');
    once('stones', t('You’re gathering loose stones carried by the river, not damaging the landscape.'));
    engine.setTool(get().selectedTool);
    requestSave(4000);
    // Keep gathering while the player stays put.
    if (rocks[index].left > 0) gatherRock(index);
    else toast(t('This pile is empty for now. It refills over time.'));
  });
}

export function gatherSoil() {
  const s = get();
  const engine = s.engine;
  if (!engine) return;
  if (s.compost.left <= 0) {
    toast(t('The compost needs time. More soil in {time}.', { time: hoursText(s.compost.refillAt - s.elapsed) }));
    if (s.compostLevel < MAX_COMPOST_LEVEL) once('compostUpgrade', t('Tip: upgrade the compost heap at the workbench so it holds more soil and refills faster.'));
    return;
  }
  engine.setTool(null);
  engine.work('compost', 2, () => {
    const now = get();
    const stats = compostStats(now.compostLevel);
    const take = Math.min(stats.perDig, now.compost.left);
    set({ compost: startNodeRefill(now.compost, take, stats.refillHours) });
    give({ soil: take });
    toast(`+${take} ${t('Soil')}`, 'good');
    engine.setTool(get().selectedTool);
    requestSave(4000);
    if (get().compost.left > 0) gatherSoil();
  });
}

/** Picks the seeds the wind has caught in a broadleaf tree; it has more again after a while. */
export function pickSeeds(index: number) {
  const s = get();
  const tree = s.seedTrees[index];
  const engine = s.engine;
  if (!tree || !engine) return;
  if (s.growth.trees < tree.readyAt) {
    // Seed trees refill on their own clock, which runs faster in spring and stops in winter.
    const rate = growthRate('trees', s.day, s.hour);
    toast(
      rate <= 0
        ? t('The branches are bare for winter. Seeds will catch in them again in spring.')
        : t('No seeds caught in the branches right now. Check back in {time}.', { time: hoursText((tree.readyAt - s.growth.trees) / rate) }),
    );
    return;
  }
  engine.setTool(null);
  engine.work(`tree:${index}`, 1.8, () => {
    const now = get();
    if (now.growth.trees < (now.seedTrees[index]?.readyAt ?? 0)) return;
    const [min, max] = TREE_REGROW_HOURS;
    const seedTrees = now.seedTrees.slice();
    seedTrees[index] = { readyAt: now.growth.trees + min + Math.random() * (max - min) };
    const found = rollTreeSeed();
    set({ seedTrees, stats: { ...now.stats, gathered: now.stats.gathered + found.amount } });
    give({ [found.item]: found.amount });
    toast(`+${found.amount} ${itemDef(found.item).name}`, 'good');
    once('treeSeeds', t('Seeds the wind blew into the branches. The tree is left unharmed.'));
    engine.setTool(get().selectedTool);
    requestSave(4000);
  });
}

/** Refills stone piles and the compost heap once their time comes. Called as the clock moves. */
export function tickWorld(elapsed: number) {
  const s = get();
  const due = (n: NodeState) => n.refillAt > 0 && elapsed >= n.refillAt;
  if (s.rocks.some(due)) set({ rocks: s.rocks.map((n) => (due(n) ? { left: ROCK_MAX, refillAt: 0 } : n)) });
  if (due(s.compost)) set({ compost: { left: compostStats(s.compostLevel).max, refillAt: 0 } });
  tickBird(elapsed);
  tickWildlife(elapsed);
  tickGuests(elapsed);
  // Clicking somewhere else ends the canoe's work without a cancel event.
  if (canoeWorking && s.engine?.taskState?.stationId !== 'workbench') canoeWorkCancelled();
  maybeCelebrateOtter();
  journalGrown();
  if (s.screen === 'playing' && greenhouseUnlocked() && !s.greenhouse.seen)
    once('greenhouse', t('A new project is waiting at the workbench: a greenhouse.'), 'good');
  // The cabin upgrade finishes on its own once its time has passed.
  const c = get().cabinUpgrade;
  if (c.readyAt !== null && !c.done && elapsed >= c.readyAt) {
    set({ cabinUpgrade: { ...c, done: true } });
    toast(t('The cabin upgrade is finished! Step inside: there’s a whole new wing.'), 'rare');
    requestSave();
  }
  if (s.screen === 'playing' && c.startedAt === null && cabinUpgradeUnlocked())
    once('cabinUpgrade', t('Every spot has a plant. The workbench can upgrade the cabin now.'), 'good');
}

// ---- Birds ------------------------------------------------------------------------------------

const randIn = ([lo, hi]: readonly [number, number]) => lo + Math.random() * (hi - lo);

/** Brings a bird by when one is due (in daylight, with the player outdoors), and sends it off once it's waited long enough. */
function tickBird(elapsed: number) {
  const s = get();
  const engine = s.engine;
  if (!engine) return;
  if (s.birdHere) {
    if (!s.birdBusy && elapsed >= s.bird.leaveAt) {
      engine.birdLeave();
      set({ birdHere: false, bird: { nextAt: elapsed + randIn(BIRDS.afterMissed), leaveAt: 0 }, panel: s.panel === 'bird' ? null : s.panel });
    }
    return;
  }
  if (s.birdBusy || s.screen !== 'playing' || !s.arrived || !s.tutorial.done || s.inside || s.area !== 'valley' || s.sleep) return;
  // A visit cut short by a reload carries on; otherwise a new bird comes once it's due, in daylight.
  const visiting = s.bird.leaveAt > elapsed;
  // Daylight follows the season's day length, within the birds' usual hours.
  const sun = daylight(s.day, s.hour);
  const isDay = s.hour >= Math.max(BIRDS.dayFrom, sun.sunrise + 0.5) && s.hour < Math.min(BIRDS.dayTo, sun.sunset - 0.5);
  if (!visiting && !(elapsed >= s.bird.nextAt && isDay)) return;
  if (!engine.birdArrive()) return;
  set({ birdHere: true, bird: { ...s.bird, leaveAt: visiting ? s.bird.leaveAt : elapsed + BIRDS.stayHours } });
  toast(t('A bird has landed near the cabin. It looks hungry: feed it a seed.'));
}

/** Feeds the waiting bird a seed: it flies off and brings back a gift (rarer seeds tempt rarer gifts), then leaves. */
export function feedBird(seedId: ItemId) {
  const s = get();
  const engine = s.engine;
  if (!engine || !s.birdHere || s.birdBusy) return;
  const plant = parsePlantItem(seedId);
  if (plant?.kind !== 'seed' || !spend({ [seedId]: 1 })) return;
  birdBoost = Math.min(1, SPECIES[plant.species].price / 30);
  if (!engine.birdFetch(onBirdGift)) {
    give({ [seedId]: 1 });
    return;
  }
  set({ birdBusy: true, panel: null });
  toast(t('The bird takes the seed and flies off.'));
  requestSave();
}

/** How much the last seed fed raises the chance of a rare gift. */
let birdBoost = 0;

/** The fed bird is back with its gift; it leaves again, and the next one takes a while. */
function onBirdGift() {
  const c = rollBirdGift(birdBoost);
  give({ [c.item]: c.amount });
  journalDiscover('gifts', c.item);
  const name = itemDef(c.item).name;
  toast(
    c.rarity === 'rare' ? t('The bird brought you something special: {name}!', { name }) : t('The bird brought you {n} × {name}.', { n: c.amount, name }),
    c.rarity === 'rare' ? 'rare' : 'good',
  );
  const now = get();
  set({ birdBusy: false, birdHere: false, bird: { nextAt: now.elapsed + randIn(BIRDS.afterFed), leaveAt: 0 } });
  requestSave(2000);
}

// ---- Seasonal wildlife ------------------------------------------------------------------------

/** The game is in a state where a visitor can come: playing, arrived, past the tutorial, outdoors and awake. */
function wildlifeCanCome() {
  const s = get();
  return s.screen === 'playing' && s.arrived && s.tutorial.done && !s.inside && s.area === 'valley' && !s.sleep && !s.wildlifeHere && !s.wildlifeBusy;
}

/**
 * Brings the season's visitor when one is due (in its hours, in daylight, with the player outdoors),
 * and sends it off once it's waited long enough. A visit cut short by a reload carries on with the
 * same animal, even if the season has turned since.
 */
function tickWildlife(elapsed: number) {
  const s = get();
  const engine = s.engine;
  if (!engine) return;
  if (s.wildlifeHere) {
    if (!s.wildlifeBusy && elapsed >= s.wildlife.leaveAt) {
      engine.wildlifeLeave();
      set({
        wildlifeHere: null,
        wildlife: { nextAt: elapsed + randIn(WILDLIFE.afterMissed), leaveAt: 0, id: null },
        panel: s.panel === 'wildlife' ? null : s.panel,
      });
    }
    return;
  }
  if (!wildlifeCanCome()) return;
  const visiting = s.wildlife.id !== null && s.wildlife.leaveAt > elapsed;
  if (visiting) {
    bringWildlife(s.wildlife.id!, s.wildlife.leaveAt, false);
    return;
  }
  if (elapsed < s.wildlife.nextAt) return;
  const id = WILDLIFE_BY_SEASON[seasonOf(s.day)];
  const [from, to] = WILDLIFE_DEFS[id].hours;
  const sun = daylight(s.day, s.hour);
  if (s.hour < Math.max(from, sun.sunrise + 0.5) || s.hour >= Math.min(to, sun.sunset - 0.5)) return;
  bringWildlife(id, elapsed + WILDLIFE.stayHours, true);
}

function bringWildlife(id: WildlifeId, leaveAt: number, announce: boolean) {
  if (!get().engine?.wildlifeArrive(id)) return;
  set({ wildlifeHere: id, wildlife: { nextAt: get().wildlife.nextAt, leaveAt, id } });
  if (announce) {
    toast(t(WILDLIFE_DEFS[id].arrive));
    requestSave(2000);
  }
}

/** Development only: brings this season's visitor now, whatever the hour. */
export function debugCallWildlife() {
  if (!wildlifeCanCome()) return;
  const s = get();
  bringWildlife(WILDLIFE_BY_SEASON[seasonOf(s.day)], s.elapsed + WILDLIFE.stayHours, true);
}

/** How much the last seed fed raises the chance of a rare gift. */
let wildlifeBoost = 0;

/** Feeds the waiting visitor a seed: it eats, leaves a small gift, and goes (rarer seeds tempt rarer gifts). */
export function feedWildlife(seedId: ItemId) {
  const s = get();
  const engine = s.engine;
  const id = s.wildlifeHere;
  if (!engine || !id || s.wildlifeBusy) return;
  const plant = parsePlantItem(seedId);
  if (plant?.kind !== 'seed' || !spend({ [seedId]: 1 })) return;
  wildlifeBoost = Math.min(1, SPECIES[plant.species].price / 30);
  if (!engine.wildlifeFeed(onWildlifeFed)) {
    give({ [seedId]: 1 });
    return;
  }
  set({ wildlifeBusy: true, panel: null });
  toast(t(WILDLIFE_DEFS[id].takes));
  requestSave();
}

/** The visitor has eaten: its gift, its journal page, and the next one takes a while. */
function onWildlifeFed() {
  const id = get().wildlifeHere;
  if (!id) return;
  const c = rollWildlifeGift(id, wildlifeBoost);
  give({ [c.item]: c.amount });
  toast(t(WILDLIFE_DEFS[id].gift, { n: c.amount, name: itemDef(c.item).name }), c.rarity === 'rare' ? 'rare' : 'good');
  const now = get();
  set({ wildlifeBusy: false, wildlifeHere: null, wildlife: { nextAt: now.elapsed + randIn(WILDLIFE.afterFed), leaveAt: 0, id: null } });
  journalDiscover('wildlife', id);
  requestSave(2000);
}

// ---- Guests -----------------------------------------------------------------------------------

/** Hours from `now` until the clock next reads `hour` (more than 0, at most 24). */
const hoursUntil = (now: number, hour: number) => (hour - now + 24) % 24 || 24;

/**
 * Guests, once the cabin upgrade has added the guest bedroom: schedules the first, brings one to the
 * porch when one is due (in the late afternoon, with the player in the valley and awake), sends an
 * unanswered one away again in the evening, and sees a guest who stayed off in the morning. Their
 * departure happens even while the player sleeps, so the gift is waiting when they wake.
 */
function tickGuests(elapsed: number) {
  const s = get();
  const engine = s.engine;
  if (!engine || s.screen !== 'playing' || !s.cabinUpgrade.done) return;
  const g = s.guests;
  if (g.phase === 'away' && g.nextAt === 0) {
    set({ guests: { ...g, nextAt: elapsed + GUESTS.firstHours } });
    return;
  }
  if (g.phase === 'asking') {
    if (elapsed < g.leaveAt || !g.id) return;
    engine.guestLeave();
    set({ guests: { ...g, phase: 'away', id: null, leaveAt: 0, nextAt: elapsed + randIn(GUESTS.afterDeclined) }, panel: s.panel === 'guest' ? null : s.panel });
    toast(t('{name} couldn’t wait any longer and has gone back down the road.', { name: GUEST_DEFS[g.id].name }));
    requestSave();
    return;
  }
  if (g.phase === 'staying') {
    if (elapsed < g.departAt || !g.id) return;
    // Not in front of the player: they wait while the player's in the guest bedroom, until it's late.
    if (engine.inGuestRoom && elapsed < g.departAt + (GUESTS.departBy - GUESTS.departHour)) return;
    departGuest(g.id);
    return;
  }
  // The gift from the last guest is still on the chest: nobody new until it's been collected.
  if (g.gift || elapsed < g.nextAt) return;
  if (!s.arrived || !s.tutorial.done || s.area !== 'valley' || s.sleep || s.trip) return;
  if (s.hour < GUESTS.arriveFrom || s.hour >= GUESTS.arriveTo) return;
  const id = pickGuest();
  if (id) bringGuest(id);
}

/** Who knocks: someone travelling this season, likelier someone new, and not whoever stayed last (if there's anyone else). */
function pickGuest(): GuestId | null {
  const s = get();
  const inSeason = guestsIn(seasonOf(s.day));
  const options = inSeason.length > 1 ? inSeason.filter((id) => id !== s.guests.last) : inSeason;
  const weights = options.map((id) => (s.guests.stays[id] ? 1 : GUESTS.newWeight));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    r -= weights[i];
    if (r <= 0) return options[i];
  }
  return options[options.length - 1] ?? null;
}

/** A guest walks up to the porch; they wait there until the evening. */
function bringGuest(id: GuestId) {
  const s = get();
  if (!s.engine?.guestArrive(id)) return false;
  const leaveAt = s.elapsed + Math.max(1, GUESTS.waitUntil - s.hour);
  set({ guests: { ...s.guests, phase: 'asking', id, leaveAt } });
  toast(s.inside ? t('Someone is knocking at the cabin door.') : t('A traveller is walking up to the cabin.'), 'good');
  requestSave(2000);
  return true;
}

/** Development only: brings a guest now, whatever the hour (once the cabin upgrade is done). */
export function debugCallGuest() {
  const s = get();
  if (!s.cabinUpgrade.done) toast('Finish the cabin upgrade first: guests stay in its guest bedroom.', 'warn');
  else if (s.guests.phase !== 'away' || s.guests.gift) toast('A guest is already here, or their gift is waiting on the chest.', 'warn');
  else if (s.inside || s.area !== 'valley') toast('Go outside in the valley first.', 'warn');
  else {
    const id = pickGuest();
    if (id) bringGuest(id);
  }
}

/** The guest at the porch is welcome to stay: they go in, and set off the next morning. */
export function welcomeGuest() {
  const s = get();
  const g = s.guests;
  if (!s.engine || g.phase !== 'asking' || !g.id) return;
  s.engine.guestEnter();
  const departAt = s.elapsed + hoursUntil(s.hour, GUESTS.departHour);
  set({ guests: { ...g, phase: 'staying', leaveAt: 0, departAt }, panel: null });
  toast(t('{name} thanks you warmly and goes in to the guest bedroom.', { name: GUEST_DEFS[g.id].name }), 'good');
  requestSave();
}

/** Not tonight: the guest heads back down the road, no hard feelings. */
export function declineGuest() {
  const s = get();
  const g = s.guests;
  if (!s.engine || g.phase !== 'asking' || !g.id) return;
  s.engine.guestLeave();
  set({ guests: { ...g, phase: 'away', id: null, leaveAt: 0, nextAt: s.elapsed + randIn(GUESTS.afterDeclined) }, panel: null });
  toast(t('{name} understands, and heads back down the road.', { name: GUEST_DEFS[g.id].name }));
  requestSave();
}

/**
 * The guest sets off in the morning: their thank-you gift (and, the first time, their keepsake) is
 * left in the guest bedroom, their stay goes in the guest book, and the next guest takes a while.
 */
function departGuest(id: GuestId) {
  const s = get();
  const first = !s.guests.stays[id];
  const c = rollGuestGift(id);
  s.engine?.guestDepart(id);
  set({
    guests: {
      ...s.guests,
      phase: 'away',
      id: null,
      leaveAt: 0,
      departAt: 0,
      nextAt: s.elapsed + randIn(GUESTS.afterStay),
      last: id,
      stays: { ...s.guests.stays, [id]: (s.guests.stays[id] ?? 0) + 1 },
      gift: { from: id, item: c.item, amount: c.amount, keepsake: first },
    },
  });
  toast(t('{name} set off at dawn, and left something on the chest in the guest bedroom.', { name: GUEST_DEFS[id].name }), 'good');
  journalDiscover('guests', id);
  requestSave();
}

/** Takes the thank-you gift from the guest bedroom's chest. */
export function collectGuestGift() {
  const s = get();
  const gift = s.guests.gift;
  if (!gift) return;
  give({ [gift.item]: gift.amount });
  set({ guests: { ...s.guests, gift: null }, panel: null });
  toast(t('{guest}’s gift: {n} × {name}.', { guest: GUEST_DEFS[gift.from].name, n: gift.amount, name: itemDef(gift.item as ItemId).name }), 'good');
  requestSave();
}

/** Upgrades the compost heap one level: it holds more, refills faster and (at the top) gives more per dig. Topped up straight away. */
export function upgradeCompost() {
  const level = get().compostLevel;
  if (level >= MAX_COMPOST_LEVEL) return;
  const cost = COMPOST_LEVELS[level].cost;
  if (!spend(cost)) {
    toast(t('Not enough yet. You still need {cost}.', { cost: formatCost(missingFor(cost)) }), 'warn');
    return;
  }
  const next = compostStats(level + 1);
  set({ compostLevel: level + 1, compost: { left: next.max, refillAt: 0 } });
  toast(t('Compost heap upgraded to level {level}: {effect}.', { level: level + 1, effect: compostEffect(level + 1) }), 'good');
  requestSave();
}

/** What a compost level does, in words. */
export function compostEffect(level: number) {
  const c = compostStats(level);
  return t('holds {max} soil, refills in {h} in-game hours, {n} per dig', { max: c.max, h: c.refillHours, n: c.perDig });
}

// ---- Fishing ----------------------------------------------------------------------------------

let biteTimer: ReturnType<typeof setTimeout> | undefined;

function startFishing() {
  selectTool('rod');
  get().engine?.fish('fishing');
  once('fishing', t('Only floating debris here. No fish are ever caught.'));
  cast();
}

/** Throws the line and waits for something to drift by. */
export function cast() {
  const s = get();
  clearTimeout(biteTimer);
  const readyAt = s.fishing?.readyAt ?? 0;
  set({ fishing: { phase: 'waiting', zoneStart: 0, zoneWidth: 0, readyAt } });
  const wait = Math.max(0, readyAt - performance.now()) + 700 + Math.random() * 1300;
  biteTimer = setTimeout(() => {
    const f = get().fishing;
    if (!f) return;
    const width = TOOL_STATS.rod.zone[levelIndex(get().tools.rod)];
    set({ fishing: { ...f, phase: 'bite', zoneWidth: width, zoneStart: 0.08 + Math.random() * (0.84 - width) } });
  }, wait);
}

/** Reels in with the marker at `pos` (0..1 along the bar). */
export function reel(pos: number) {
  const s = get();
  const f = s.fishing;
  if (!f || f.phase !== 'bite') return;
  const ok = pos >= f.zoneStart && pos <= f.zoneStart + f.zoneWidth;
  const readyAt = performance.now() + TOOL_STATS.rod.cooldown[levelIndex(s.tools.rod)] * 1000;
  if (!ok) {
    set({ fishing: { ...f, phase: 'result', readyAt, result: { ok: false, text: t('It drifted past. Try again!') } } });
    return;
  }
  const c = rollCatch(s.tools.rod);
  give({ [c.item]: c.amount });
  set({ stats: { ...s.stats, fished: s.stats.fished + 1 } });
  const name = itemDef(c.item).name;
  const text = c.rarity === 'rare' ? t('Rare find! A bottle with {name}.', { name }) : t('Caught {n} × {name}', { n: c.amount, name });
  set({ fishing: { ...f, phase: 'result', readyAt, result: { ok: true, text } } });
  if (c.rarity === 'rare') toast(text, 'rare');
  requestSave(4000);
}

export function stopFishing() {
  clearTimeout(biteTimer);
  if (get().fishing) set({ fishing: null });
  const engine = get().engine;
  if (engine?.taskState?.mode === 'fish') engine.stopTask();
}

// ---- Sleep ------------------------------------------------------------------------------------

/** Wake-up time: just after sunrise. */
export const WAKE_HOUR = 7;

/**
 * Goes to bed: the screen fades to black, the clock moves on to the next 07:00 (plants grow and
 * piles refill as the hours pass), then the morning fades in.
 */
export function goToSleep() {
  const s = get();
  const engine = s.engine;
  if (!engine || s.sleep) return;
  set({ panel: null, sleep: 'falling' });
  engine.inputLocked = true;
  setTimeout(() => {
    const hours = engine.sleepUntil(WAKE_HOUR);
    tickWorld(get().elapsed);
    set({ sleep: 'waking' });
    setTimeout(() => {
      set({ sleep: null });
      engine.inputLocked = false;
      toast(t('Good morning! You slept {hours} hours. It’s day {day}.', { hours: Math.round(hours), day: get().day }), 'good');
      requestSave(0);
    }, 1600);
  }, 1300);
}

// ---- Otter ------------------------------------------------------------------------------------

/** Feeds the otter one seed: friendship grows, and a friend dives for something from the river. */
export function feedOtter(seedId: ItemId) {
  const s = get();
  const engine = s.engine;
  if (!engine) return;
  const name = s.otter.name;
  if (s.otterBusy) {
    toast(t('{name} is off diving. They’ll be back soon.', { name }));
    return;
  }
  if (!seedId.startsWith('seed:') || !spend({ [seedId]: 1 })) return;
  const before = s.otter.feeds;
  const feeds = before + 1;
  set({ otter: { ...s.otter, feeds } });
  if (before === 0) journalOtter({ met: s.day });
  const reached = otterLevel(feeds) > otterLevel(before) ? otterLevel(feeds) : 0;
  if (reached) journalOtter({ [(['friend', 'goodFriend', 'bestFriend'] as const)[reached - 1]]: s.day });
  if (!isFriend(feeds)) {
    const left = FRIEND_FEEDS - feeds;
    toast(t('{name} munches the seed happily. {n} more and they’ll trust you.', { name, n: left }), 'good');
  } else {
    if (!isFriend(before)) {
      engine.setOtterFriend(true);
      toast(t('{name} is your friend! They’ll follow you now, and dive for treasures when you feed them.', { name }), 'rare');
    } else if (otterLevel(feeds) > otterLevel(before)) {
      toast(t('{name} is now your {level}: they find rarer things!', { name, level: t(OTTER_LEVELS[otterLevel(feeds) - 1].name).toLowerCase() }), 'rare');
    }
    set({ otterBusy: true, panel: null });
    engine.otterFetch(onOtterFind);
  }
  requestSave();
}

/** The otter is back from the river with a find. */
function onOtterFind() {
  const s = get();
  const level = OTTER_LEVELS[Math.max(0, otterLevel(s.otter.feeds) - 1)];
  const c = rollOtterFind(level);
  give({ [c.item]: c.amount });
  set({ otterBusy: false });
  const page = findPageFor(c.item);
  journalOtter({ finds: get().journal.otter.finds + 1 });
  journalDiscover('finds', page.key, page.species);
  const name = itemDef(c.item).name;
  const otter = s.otter.name;
  toast(
    c.rarity === 'rare'
      ? t('{otter} found something special: {name}!', { otter, name })
      : t('{otter} brought you {n} × {name}.', { otter, n: c.amount, name }),
    c.rarity === 'rare' ? 'rare' : 'good',
  );
  requestSave(4000);
}

/**
 * The first time the otter is the player's best friend (and right there with them, outdoors), it
 * celebrates: hearts pop above it, it hops about, and it asks for a new name. Plays once per game,
 * older saves already at full hearts included. Checked as the clock moves.
 */
function maybeCelebrateOtter() {
  const s = get();
  const engine = s.engine;
  if (!engine || s.screen !== 'playing' || !s.arrived || s.inside || s.area !== 'valley' || s.otterBusy || s.sleep || s.panel || s.fishing) return;
  if (s.otter.celebrated || !isBestFriend(s.otter.feeds) || !engine.otterNearPlayer()) return;
  set({ otter: { ...s.otter, celebrated: true }, otterCheer: performance.now() });
  engine.otterCelebrate();
  toast(t('{name} is your best friend now!', { name: s.otter.name }), 'rare');
  // Let the hearts and the happy hop play, then ask about a new name. If something else is open by
  // then, the offer waits in the otter's panel (Rename is always there once you're best friends).
  setTimeout(() => {
    const now = get();
    if (now.screen === 'playing' && !now.panel && !now.sleep) set({ panel: 'otterName', renameOffer: true });
  }, 1800);
  requestSave();
}

/** Opens the name panel (from the otter's panel). Renaming unlocks at best friend, and stays open any time after. */
export function openOtterName(from: Panel = 'otter') {
  if (!isBestFriend(get().otter.feeds)) return;
  set({ panel: 'otterName', renameOffer: false, nameReturn: from });
}

/** Gives the otter a new name; returns false if it isn't valid. */
export function renameOtter(raw: string) {
  const s = get();
  const { name, problem } = checkOtterName(raw);
  if (problem || !isBestFriend(s.otter.feeds)) return false;
  const changed = name !== s.otter.name;
  set({ otter: { ...s.otter, name }, panel: s.renameOffer ? null : s.nameReturn, renameOffer: false, otterCheer: changed ? performance.now() : s.otterCheer });
  if (changed) {
    journalOtter({ names: [...s.journal.otter.names, { name, day: s.day }] });
    s.engine?.otterCelebrate();
    toast(t('Say hello to {name}!', { name }), 'good');
  }
  requestSave();
  return true;
}

/** Back to the otter's first name. */
export function resetOtterName() {
  return renameOtter(OTTER_DEFAULT_NAME);
}

// ---- Naturalist's journal ---------------------------------------------------------------------

/** Updates the otter's friendship page. */
function journalOtter(change: Partial<JournalSave['otter']>) {
  set((s) => ({ journal: { ...s.journal, otter: { ...s.journal.otter, ...change } } }));
}

/**
 * Records a discovery: the first time unlocks its page (dated today), marks it new, and says so; the
 * otter's seeds and cuttings pages also note each new species. Then any chapter just completed gives
 * its reward.
 */
function journalDiscover(chapter: Chapter, key: string, species?: SpeciesId) {
  const s = get();
  if (s.screen !== 'playing') return;
  let j = s.journal;
  const first = !(key in j[chapter]);
  if (first) j = { ...j, [chapter]: { ...j[chapter], [key]: s.day }, unseen: [...j.unseen, pageId(chapter, key)] };
  if (species && (key === 'seeds' || key === 'cuttings') && !j.findSpecies[key].includes(species))
    j = { ...j, findSpecies: { ...j.findSpecies, [key]: [...j.findSpecies[key], species] } };
  if (j === s.journal) return;
  set({ journal: j });
  if (!first) return;
  toast(t('New journal page: {name}', { name: pageName(chapter, key) }));
  journalRewards();
}

/** Gives each completed chapter's reward once, and the keepsake when the whole journal is done. */
function journalRewards() {
  for (const c of CHAPTER_IDS) {
    const j = get().journal;
    if (j.rewards.includes(c) || !chapterComplete(j, c)) continue;
    const { coins, ...items } = CHAPTER_REWARDS[c];
    set((s) => ({ coins: s.coins + (coins ?? 0), journal: { ...s.journal, rewards: [...s.journal.rewards, c] } }));
    give(items);
    toast(t('Journal chapter complete: {chapter}! You receive {reward}.', { chapter: t(CHAPTER_NAMES[c]), reward: rewardText(c) }), 'rare');
    get().engine?.otterCelebrate();
  }
  const j = get().journal;
  if (journalComplete(j) && !j.rewards.includes('all')) {
    set((s) => ({ journal: { ...s.journal, rewards: [...s.journal.rewards, 'all'] }, otterCheer: performance.now() }));
    get().engine?.otterCelebrate();
    toast(t('Your journal is complete: you’re a true naturalist! A curio cabinet now stands in the bedroom loft.'), 'rare');
  }
  requestSave();
}

/** Plants whose pot or bed has just reached full size get their page. Checked as the clock moves. */
function journalGrown() {
  const s = get();
  if (s.screen !== 'playing') return;
  for (const pot of s.pots) if (!(pot.species in s.journal.plants) && potStage(pot, s.growth.pots) === 3) journalDiscover('plants', pot.species);
  for (const pot of s.greenhouse.pots)
    if (!(pot.species in get().journal.plants) && potStage(pot, s.growth.greenhouse) === 3) journalDiscover('plants', pot.species);
  for (const bed of s.field.beds)
    if (bed && !(bed.species in get().journal.plants) && potStage(bed, s.growth.beds) === 3) journalDiscover('plants', bed.species);
}

/** Weather seen while playing gets its page. */
export function journalWeather(kind: WeatherKind) {
  if (!(kind in get().journal.weather)) journalDiscover('weather', kind);
}

/** Opening a page takes it off the "new" list. */
export function markJournalSeen(chapter: Chapter, key: string) {
  const id = pageId(chapter, key);
  const j = get().journal;
  if (j.unseen.includes(id)) set({ journal: { ...j, unseen: j.unseen.filter((u) => u !== id) } });
}

// ---- Plants -----------------------------------------------------------------------------------

export const placedCount = () => get().decor.filter(Boolean).length;

/** Can a plant go in this spot now? The wing's spots only exist once the cabin upgrade is done. */
export const slotAvailable = (i: number) => !DECOR_SLOTS[i]?.expansion || get().cabinUpgrade.done;

/** How many spots there are right now (the wing's count once the cabin upgrade is done). */
export const slotCount = () => activeSlotIndices(get().cabinUpgrade.done).length;

/** Pots the potting table holds; every 4 plants on display adds one, up to the table's size. */
export const tableCapacity = () => Math.min(TABLE_SLOTS.length, 3 + Math.floor(placedCount() / 4));

/** Where pots grow: on the potting table, or on the greenhouse benches. */
export type PotPlace = 'table' | 'greenhouse';

/** The pots growing in a place, the growth clock they're read against, and how many it holds. */
export function potsAt(place: PotPlace) {
  const s = get();
  return place === 'greenhouse'
    ? { pots: s.greenhouse.pots, clock: s.growth.greenhouse, capacity: GREENHOUSE_CAPACITY }
    : { pots: s.pots, clock: s.growth.pots, capacity: tableCapacity() };
}

function setPots(place: PotPlace, change: (pots: Pot[]) => Pot[]) {
  if (place === 'greenhouse') set((s) => ({ greenhouse: { ...s.greenhouse, pots: change(s.greenhouse.pots) } }));
  else set((s) => ({ pots: change(s.pots) }));
}

export function plant(itemId: ItemId, place: PotPlace = 'table') {
  const s = get();
  const [kind, species] = itemId.split(':') as ['seed' | 'cutting', SpeciesId];
  const { pots, clock, capacity } = potsAt(place);
  if (place === 'greenhouse' && s.greenhouseBuild.phase !== 'done') return;
  if (pots.length >= capacity) {
    toast(
      place === 'greenhouse'
        ? t('The greenhouse benches are full. Put a mature plant in your bag first.')
        : t('The potting table is full. Put a mature plant in your bag first.'),
      'warn',
    );
    return;
  }
  const cost: Cost = { pot: 1, soil: 1, [itemId]: 1 };
  if (!spend(cost)) {
    toast(t('Planting needs {cost} more.', { cost: formatCost(missingFor(cost)) }), 'warn');
    return;
  }
  const sp = SPECIES[species];
  const pot: Pot = {
    id: s.nextPotId,
    species,
    plantedAt: clock,
    hours: sp.hours * (kind === 'seed' ? SEED_FACTOR : 1),
    from: kind,
  };
  setPots(place, (list) => [...list, pot]);
  set((st) => ({ nextPotId: st.nextPotId + 1, stats: { ...st.stats, planted: st.stats.planted + 1 } }));
  toast(t(kind === 'seed' ? 'Planted {name} seeds. Ready in {hours} in-game hours.' : 'Planted a {name} cutting. Ready in {hours} in-game hours.', { name: t(sp.name), hours: Math.round(pot.hours) }), 'good');
  requestSave();
}

function takeMaturePot(potId: number, place: PotPlace) {
  const { pots, clock } = potsAt(place);
  const pot = pots.find((p) => p.id === potId);
  if (!pot || potStage(pot, clock) !== 3) return null;
  return pot;
}

/** Moves a mature plant from the table (or a greenhouse bench) into the bag, freeing the slot. */
export function potUp(potId: number, place: PotPlace = 'table') {
  const pot = takeMaturePot(potId, place);
  if (!pot) return;
  setPots(place, (list) => list.filter((p) => p.id !== potId));
  give({ [`plant:${pot.species}`]: 1 });
  toast(t('{name} is in your bag.', { name: t(SPECIES[pot.species].name) }), 'good');
  requestSave();
}

/** Propagates a mature plant: cuttings for new pots, and the plant regrows a little. */
export function takeCuttings(potId: number, place: PotPlace = 'table') {
  const pot = takeMaturePot(potId, place);
  if (!pot) return;
  const sp = SPECIES[pot.species];
  const { clock } = potsAt(place);
  setPots(place, (list) => list.map((p) => (p.id === potId ? { ...p, plantedAt: clock - p.hours * 0.55 } : p)));
  set((s) => ({ stats: { ...s.stats, propagated: s.stats.propagated + 1 } }));
  give({ [`cutting:${pot.species}`]: sp.cuttings });
  toast(t('Propagated! +{n} {name} cuttings.', { n: sp.cuttings, name: t(sp.name) }), 'good');
  requestSave();
}

/** Puts a plant from the bag on display in a chosen spot (the player walks there to do it). */
export function placePlant(species: SpeciesId, slot: number) {
  if (!slotAvailable(slot)) return;
  if (get().decor[slot]) {
    toast(t('There’s already a plant there.'), 'warn');
    return;
  }
  if (!spend({ [`plant:${species}`]: 1 })) return;
  const before = tableCapacity();
  set((s) => {
    const decor = s.decor.slice();
    decor[slot] = species;
    return { decor };
  });
  const ds = DECOR_SLOTS[slot];
  const name = t(SPECIES[species].name);
  toast(
    ds.interior
      ? t('Placed a {name} in the {room}.', { name, room: t(slotPlace(slot, get().cabinUpgrade.done)).toLowerCase() })
      : t('Placed a {name} on the porch.', { name }),
    'good',
  );
  if (tableCapacity() > before) toast(t('Your cabin is getting cozy: the potting table now holds one more pot!'), 'rare');
  requestSave();
}

/** Puts a plant from the bag on display in one of the spire house's spots. */
export function placeHousePlant(species: SpeciesId, slot: number) {
  const h = get().spireHouse;
  if (!HOUSE_SLOTS[slot]) return;
  if (h.decor[slot]) {
    toast(t('There’s already a plant there.'), 'warn');
    return;
  }
  if (!spend({ [`plant:${species}`]: 1 })) return;
  const decor = h.decor.slice();
  decor[slot] = species;
  set({ spireHouse: { ...get().spireHouse, decor } });
  const room = t(HOUSE_ROOM_NAMES[HOUSE_SLOTS[slot].room]).toLowerCase();
  toast(t('Placed a {name} in the {room}.', { name: t(SPECIES[species].name), room }), 'good');
  if (decor.every(Boolean)) toast(t('Every spot in the spire house has a plant. What a home for them!'), 'rare');
  requestSave();
}

/** Takes a plant on display in the spire house back into the bag. */
export function pickUpHousePlant(slot: number) {
  const h = get().spireHouse;
  const sp = h.decor[slot];
  if (!sp) return;
  const decor = h.decor.slice();
  decor[slot] = null;
  set({ spireHouse: { ...h, decor } });
  give({ [`plant:${sp}`]: 1 });
  requestSave();
}

/** Takes a displayed plant back into the bag. */
export function pickUpPlant(slot: number) {
  const sp = get().decor[slot];
  if (!sp) return;
  set((s) => {
    const decor = s.decor.slice();
    decor[slot] = null;
    return { decor };
  });
  give({ [`plant:${sp}`]: 1 });
  requestSave();
}

export function sellPlant(species: SpeciesId, mode: 'coins' | 'trade') {
  if (!spend({ [`plant:${species}`]: 1 })) return;
  const sp = SPECIES[species];
  if (mode === 'coins') set((s) => ({ coins: s.coins + sp.price }));
  else give(sp.trade);
  set((s) => ({ stats: { ...s.stats, sold: s.stats.sold + 1 } }));
  toast(
    mode === 'coins'
      ? t('Sold a {name} for {n} coins.', { name: t(sp.name), n: sp.price })
      : t('Traded a {name} for {cost}.', { name: t(sp.name), cost: formatCost(sp.trade as Cost) }),
    'good',
  );
  requestSave();
}

/** Sells seeds of one species at the delivery box for coins (seeds can't be traded). */
export function sellSeeds(species: SpeciesId, count: number) {
  const id = `seed:${species}`;
  const n = Math.min(count, get().inventory[id] ?? 0);
  if (n <= 0 || !spend({ [id]: n })) return;
  const coins = n * seedPrice(species);
  set((s) => ({ coins: s.coins + coins }));
  toast(t('Sold {n} {name} seeds for {coins} coins.', { n, name: t(SPECIES[species].name), coins }), 'good');
  requestSave();
}

// ---- Garden field -----------------------------------------------------------------------------

/** The next build for the garden field (the first one makes it), or null once it's fully built. */
export const nextFieldBuild = () => FIELD.builds[get().field.level] ?? null;

export const bedSeedHours = (species: SpeciesId) => SPECIES[species].hours * SEED_FACTOR;

/** Builds the garden field, or adds beds to it. */
export function buildField() {
  const build = nextFieldBuild();
  if (!build) return;
  const cost = build.cost as Cost;
  if (!spend(cost)) {
    toast(`Not enough yet. You still need ${formatCost(missingFor(cost))}.`, 'warn');
    return;
  }
  const first = get().field.level === 0;
  set((s) => ({ field: { ...s.field, level: s.field.level + 1 } }));
  toast(
    first
      ? t('Garden field built with {n} beds. Plant seeds here to grow more seeds.', { n: build.beds })
      : t('The garden field now has {n} beds.', { n: build.beds }),
    'good',
  );
  requestSave();
}

/** Sows a seed in an empty bed: costs the seed and one soil, no pot. */
export function plantBed(index: number, seedId: ItemId) {
  const s = get();
  const [kind, species] = seedId.split(':') as [string, SpeciesId];
  if (kind !== 'seed' || !SPECIES[species]) return;
  if (index >= fieldBeds(s.field.level) || s.field.beds[index]) return;
  const cost: Cost = { [seedId]: 1, soil: 1 };
  if (!spend(cost)) {
    toast(t('Sowing needs {cost} more.', { cost: formatCost(missingFor(cost)) }), 'warn');
    return;
  }
  const bed: Bed = { species, plantedAt: s.growth.beds, hours: bedSeedHours(species) };
  set((st) => {
    const beds = st.field.beds.slice();
    beds[index] = bed;
    return { field: { ...st.field, beds }, stats: { ...st.stats, planted: st.stats.planted + 1 } };
  });
  toast(t('Sowed {name} seeds. They’ll set seed in {hours} in-game hours.', { name: t(SPECIES[species].name), hours: Math.round(bed.hours) }), 'good');
  requestSave();
}

/** Collects the seeds from a mature bed, leaving it empty for the next sowing. */
export function harvestBed(index: number) {
  const s = get();
  const bed = s.field.beds[index];
  if (!bed || potStage(bed, s.growth.beds) !== 3) return;
  const n = SPECIES[bed.species].fieldSeeds;
  set((st) => {
    const beds = st.field.beds.slice();
    beds[index] = null;
    return { field: { ...st.field, beds }, stats: { ...st.stats, harvested: st.stats.harvested + 1 } };
  });
  give({ [`seed:${bed.species}`]: n });
  toast(t('Harvested {n} {name} seeds.', { n, name: t(SPECIES[bed.species].name) }), 'good');
  requestSave();
}

/** Beds whose seeds are ready to harvest. */
export const readyBeds = () => {
  const s = get();
  return s.field.beds.filter((b) => b && potStage(b, s.growth.beds) === 3).length;
};

// ---- Cabin and greenhouse ---------------------------------------------------------------------

/** The things built in stages on site. */
export type BuildSiteId = 'cabin' | 'greenhouse' | 'spireHouse';

const SITE_STAGES: Record<BuildSiteId, readonly { name: string; cost: Cost }[]> = {
  cabin: CABIN.stages,
  greenhouse: GREENHOUSE.stages,
  spireHouse: SPIRE_HOUSE.stages,
};

export const stageCost = (stageIndex: number, site: BuildSiteId = 'cabin'): Cost => SITE_STAGES[site][stageIndex]?.cost ?? {};

/** The engine asks to start a stage: use its materials if the player has them. */
export function payStage(stageIndex: number, site: BuildSiteId = 'cabin') {
  const cost = stageCost(stageIndex, site);
  if (!spend(cost)) return false;
  selectTool('hammer');
  toast(
    site === 'greenhouse' && stageIndex === 0
      ? t('Used {cost} to mark out the plot.', { cost: formatCost(cost) })
      : site === 'spireHouse' && stageIndex === 0
        ? t('Used {cost} to haul the rubble away.', { cost: formatCost(cost) })
        : t('Used {cost} for the {stage}.', { cost: formatCost(cost), stage: t(SITE_STAGES[site][stageIndex].name).toLowerCase() }),
  );
  requestSave();
  return true;
}

export function goBuild(site: BuildSiteId = 'cabin') {
  const engine = get().engine;
  if (!engine) return;
  selectTool('hammer');
  if (site === 'greenhouse') engine.goBuildGreenhouse();
  else if (site === 'spireHouse') engine.goBuildSpireHouse();
  else engine.goBuild();
}

/** React to build updates from the engine: save on each stage, celebrate the finish. */
export function onBuild(build: BuildState) {
  const prev = get().build;
  set({ build });
  if (prev.stageCount === 0) return; // first report after load
  if (build.phase === 'done' && prev.phase !== 'done') {
    toast(t('Cabin built! The porch is ready for plants.'), 'rare');
    requestSave();
  } else if (build.stageNumber !== prev.stageNumber) requestSave();
}

/** The greenhouse project opens at the workbench once the cabin is finished. */
export const greenhouseUnlocked = () => get().build.phase === 'done';

/** The workbench's Greenhouse section has been looked at: it's no longer new. */
export function markGreenhouseSeen() {
  const g = get().greenhouse;
  if (g.seen) return;
  set({ greenhouse: { ...g, seen: true } });
  requestSave();
}

/** Starts the greenhouse project at the workbench: makes the starter components and opens the plot. */
export function startGreenhouse() {
  const s = get();
  if (!greenhouseUnlocked() || s.greenhouse.started) return;
  const { cost, gives } = GREENHOUSE.start;
  if (!spend(cost)) {
    toast(t('Not enough yet. You still need {cost}.', { cost: formatCost(missingFor(cost)) }), 'warn');
    return;
  }
  give(gives);
  set((st) => ({ greenhouse: { ...st.greenhouse, seen: true, started: true }, panel: null }));
  s.engine?.startGreenhouse();
  toast(t('Made {items}.', { items: formatCost(gives) }), 'good');
  toast(t('Head to the log pile by the garden field to start your greenhouse.'), 'rare');
  requestSave();
}

/**
 * React to greenhouse build updates from the engine: the plot's marker goes once the player gets
 * there, the cleared log pile's logs go in the bag, and each stage is saved.
 */
export function onGreenhouseBuild(build: BuildState) {
  const prev = get().greenhouseBuild;
  set({ greenhouseBuild: build });
  const g = get().greenhouse;
  if (g.started && build.onSite && !g.visited) set({ greenhouse: { ...get().greenhouse, visited: true } });
  // Checked on every report (not only when the stage changes), so a save made between the pile
  // being cleared and the logs being handed over still gets them.
  if ((build.phase === 'done' || build.stageNumber > 1) && !g.logsBack) {
    set({ greenhouse: { ...get().greenhouse, logsBack: true } });
    give(GREENHOUSE.logs);
    toast(t('Log pile cleared: {items} in your bag.', { items: formatCost(GREENHOUSE.logs) }), 'good');
    requestSave();
  }
  if (build.phase === 'done' && g.builtDay === null) {
    set({ greenhouse: { ...get().greenhouse, builtDay: get().day } });
    if (prev.stageCount !== 0)
      toast(t('Greenhouse built! Everything on its benches grows at summer speed, all year round.'), 'rare');
    requestSave();
  } else if (prev.stageCount !== 0 && build.stageNumber !== prev.stageNumber) requestSave();
}

/**
 * React to the spire house's build updates from the engine: the cleared rubble's stone and driftwood
 * go in the bag, each stage is saved, and the finish is celebrated.
 */
export function onSpireHouseBuild(build: BuildState) {
  const prev = get().spireHouseBuild;
  set({ spireHouseBuild: build });
  const h = get().spireHouse;
  // Checked on every report, like the greenhouse's logs, so a save made in between still gets them.
  if ((build.phase === 'done' || build.stageNumber > 1) && !h.rubbleBack) {
    set({ spireHouse: { ...get().spireHouse, rubbleBack: true } });
    give(SPIRE_HOUSE.rubble);
    toast(t('Rubble cleared: {items} in your bag.', { items: formatCost(SPIRE_HOUSE.rubble) }), 'good');
    requestSave();
  }
  if (build.phase === 'done' && h.builtDay === null) {
    set({ spireHouse: { ...get().spireHouse, builtDay: get().day } });
    if (prev.stageCount !== 0)
      toast(t('Spire house rebuilt! Step inside: it has three floors of spots for plants.'), 'rare');
    requestSave();
  } else if (prev.stageCount !== 0 && build.stageNumber !== prev.stageNumber) requestSave();
}

// ---- Cabin upgrade ------------------------------------------------------------------------------

/** The Upgrade cabin tab is on the workbench (locked or not) once the cabin is finished, like the greenhouse. */
export const cabinUpgradeOffered = () => get().build.phase === 'done';

/** Plants on the spots every cabin has (the wing's don't count towards unlocking). */
export const basePlacedCount = () => {
  const d = get().decor;
  return activeSlotIndices(false).filter((i) => d[i]).length;
};

/** Every one of the cabin's spots has a plant: the upgrade can be paid for. */
export const cabinUpgradeUnlocked = () => cabinUpgradeOffered() && basePlacedCount() >= BASE_DECOR_COUNT;

/** The workbench's Upgrade cabin tab has been looked at: it's no longer new. */
export function markCabinUpgradeSeen() {
  const c = get().cabinUpgrade;
  if (c.seen) return;
  set({ cabinUpgrade: { ...c, seen: true } });
  requestSave();
}

/** Pays for the cabin upgrade; the work then finishes on its own after CABIN_UPGRADE_HOURS. */
export function startCabinUpgrade() {
  const s = get();
  if (!cabinUpgradeUnlocked() || s.cabinUpgrade.startedAt !== null) return;
  if (!spend(CABIN_UPGRADE.cost)) {
    toast(t('Not enough yet. You still need {cost}.', { cost: formatCost(missingFor(CABIN_UPGRADE.cost)) }), 'warn');
    return;
  }
  const startedAt = s.elapsed;
  set({ cabinUpgrade: { ...s.cabinUpgrade, seen: true, startedAt, readyAt: startedAt + CABIN_UPGRADE_HOURS }, panel: null });
  toast(t('The cabin upgrade is under way. It’ll be ready in {time}.', { time: hoursText(CABIN_UPGRADE_HOURS) }), 'good');
  requestSave();
}

/** 0..1 of the work done (0 before it starts, 1 once finished). */
export function cabinUpgradeProgress() {
  const { cabinUpgrade: c, elapsed } = get();
  if (c.done) return 1;
  if (c.startedAt === null || c.readyAt === null || c.readyAt <= c.startedAt) return 0;
  return Math.max(0, Math.min(1, (elapsed - c.startedAt) / (c.readyAt - c.startedAt)));
}

/** In-game hours still to go (0 when not under way, or finished). */
export const cabinUpgradeHoursLeft = () => {
  const { cabinUpgrade: c, elapsed } = get();
  return c.done || c.readyAt === null ? 0 : Math.max(0, c.readyAt - elapsed);
};

/** What to do next, shown under the calendar once the tutorial is done. */
export function currentGoal(): string | null {
  const s = get();
  if (!s.arrived || !s.tutorial.done) return null;
  if (s.area === 'lake') {
    if (s.riding) return t('Paddle across the lake, land at a jetty, or paddle into the river mouth to go home.');
    const hb = s.spireHouseBuild;
    if (hb.stageCount > 0 && hb.phase !== 'done') {
      const missing = hb.stagePaid ? {} : missingFor(stageCost(hb.stageNumber - 1, 'spireHouse'));
      if (Object.keys(missing).length)
        return t('Spire house, {stage}: you still need {cost}.', { stage: t(hb.stageName).toLowerCase(), cost: formatCost(missing) });
      return hb.phase === 'plot'
        ? t('You have the materials: click “Clear the rubble” at the ruins on the west shore.')
        : t('Keep rebuilding the spire house on the west shore.');
    }
    if (s.inside) {
      const empty = s.spireHouse.decor.filter((d) => !d).length;
      if (empty) return t('{n} spots in the spire house are waiting for plants.', { n: empty });
    }
    return t('Visit the farmers market, or take the canoe out on the lake.');
  }
  if (s.build.phase !== 'done') {
    const missing = s.build.stagePaid ? {} : missingFor(stageCost(s.build.stageNumber - 1));
    const ids = Object.keys(missing);
    if (ids.length) {
      const where =
        ids.includes('stone') && ids.length === 1 ? t('Gather loose stones') : ids.includes('stone') ? t('Fish and gather') : t('Fish the river');
      const stage = s.build.stageName ? t(s.build.stageName).toLowerCase() : t('cabin');
      return t('{action} for the {stage}: {cost}', { action: where, stage, cost: formatCost(missing) });
    }
    return s.build.phase === 'plot' ? t('You have the materials: click “Build cabin” at the plot.') : t('Keep building your cabin.');
  }
  if (s.pots.some((p) => potStage(p, s.growth.pots) === 3)) return t('A plant is ready! Put it in your bag, or take cuttings, at the potting table.');
  if (readyBeds()) return t('Seeds are ready in the garden field.');
  if (s.greenhouse.pots.some((p) => potStage(p, s.growth.greenhouse) === 3)) return t('A plant is ready in the greenhouse.');
  if (s.greenhouse.started && s.greenhouseBuild.phase !== 'done') {
    const gb = s.greenhouseBuild;
    const missing = gb.stagePaid ? {} : missingFor(stageCost(gb.stageNumber - 1, 'greenhouse'));
    if (Object.keys(missing).length)
      return t('Greenhouse, {stage}: you still need {cost}.', { stage: t(gb.stageName).toLowerCase(), cost: formatCost(missing) });
    return gb.phase === 'plot' ? t('Head to the log pile by the garden field to start your greenhouse.') : t('Keep building your greenhouse.');
  }
  const cu = s.cabinUpgrade;
  if (cu.startedAt !== null && !cu.done) return t('The cabin upgrade is under way: ready in {time}.', { time: hoursText(cabinUpgradeHoursLeft()) });
  if (s.field.level === 0) return t('Build a garden field in front of your cabin to grow more seeds.');
  const insideSlots = activeSlotIndices(cu.done).filter((i) => DECOR_SLOTS[i].interior);
  const inside = insideSlots.filter((i) => s.decor[i]).length;
  const bagPlants = Object.keys(s.inventory).some((id) => id.startsWith('plant:') && s.inventory[id] > 0);
  if (inside < insideSlots.length && bagPlants)
    return s.inside
      ? t('Click a saucer to place a plant: {n} of {total} spots filled.', { n: inside, total: insideSlots.length })
      : t('Go inside your cabin and place your plants: {n} of {total} spots filled.', { n: inside, total: insideSlots.length });
  const placed = placedCount();
  const all = slotCount();
  if (placed >= all) {
    if (cu.done) return t('Your cabin is full of plants. Keep propagating and upgrading!');
    const missing = missingFor(CABIN_UPGRADE.cost);
    return Object.keys(missing).length
      ? t('Every spot has a plant. For the cabin upgrade you still need {cost}.', { cost: formatCost(missing) })
      : t('Every spot has a plant. Start the cabin upgrade at the workbench.');
  }
  if (!s.pots.length) return t('Plant a cutting or seeds at the potting table.');
  return t('Fill your cabin with plants: {n} of {total} inside, {placed} of {all} in all.', { n: inside, total: insideSlots.length, placed, all });
}
