'use client';

import { useEffect, useRef, useState } from 'react';
import { useGame } from '@/game/store';
import { MATERIALS, MATERIAL_IDS, parsePlantItem } from '@/game/items';
import { TOOLS, TOOL_IDS } from '@/game/tools';
import { WILDLIFE_DEFS } from '@/config/wildlife';
import { GUEST_DEFS } from '@/config/guests';
import { CANOE } from '@/config/canoe';
import { DECOR_SLOTS, STATIONS } from '@/config/stations';
import { SPECIES, potStage } from '@/game/plants';
import { isFriend, otterDisplayName } from '@/game/otter';
import {
  TUTORIAL_STEPS,
  cast,
  currentGoal,
  reel,
  finishTutorial,
  openPanel,
  selectTool,
  pickCanoe,
  stopFishing,
} from '@/game/actions';
import { keepThisGame, loadNewerSave } from '@/game/session';
import { ItemIcon } from './ItemIcon';
import { CloseIcon } from './Dialog';
import { useTouchLayout } from './useTouchLayout';
import { t } from '@/i18n';
import hud from './hud.module.css';
import ui from './ui.module.css';

/** Key resource counts at a glance. */
/**
 * Every collectable item as [icon, label, count], in the bag's order: materials, then seeds,
 * cuttings and grown plants (totalled across species), then coins.
 */
export function bagChips(inventory: Record<string, number>, coins: number): [string, string, number][] {
  const plantTotal = (kind: 'seed' | 'cutting' | 'plant') =>
    Object.entries(inventory).reduce((sum, [id, c]) => (parsePlantItem(id)?.kind === kind ? sum + c : sum), 0);
  return [
    ...MATERIAL_IDS.map((id): [string, string, number] => [MATERIALS[id].icon, t(MATERIALS[id].name), inventory[id] ?? 0]),
    ['seed', t('Seeds'), plantTotal('seed')],
    ['sprout', t('Cuttings'), plantTotal('cutting')],
    ['potted', t('Grown plants'), plantTotal('plant')],
    ['coin', t('Coins'), coins],
  ];
}

export function ResourceBar() {
  const inventory = useGame((s) => s.inventory);
  const coins = useGame((s) => s.coins);
  const chips = bagChips(inventory, coins);
  return (
    <div className={`${hud.panel} ${ui.resources}`} aria-label={t('Materials')}>
      {chips.map(([icon, label, value]) => (
        <span
          key={label}
          className={`${ui.chip} ${value === 0 ? ui.chipEmpty : ''}`}
          title={label}
          aria-label={`${label}: ${value}`}
        >
          <span className={ui.icon} aria-hidden="true">
            <ItemIcon icon={icon} />
          </span>
          {value}
        </span>
      ))}
    </div>
  );
}

/** Tool slots (1, 2, 3, and 4 once the canoe is built), plus the bag, journal and plants buttons. */
export function ToolBar() {
  const selected = useGame((s) => s.selectedTool);
  const tools = useGame((s) => s.tools);
  const canoe = useGame((s) => s.canoe === 'built');
  const riding = useGame((s) => s.riding);
  const atLake = useGame((s) => s.area === 'lake');
  const canoeAction = riding ? t('land at the nearest jetty') : atLake ? t('get in the canoe') : t('paddle down the river to the lake');
  // New journal pages not opened yet: a dot on the journal button.
  const fresh = useGame((s) => s.journal.unseen.length > 0);
  return (
    <div className={`${hud.panel} ${ui.toolbar}`} role="toolbar" aria-label={t('Tools')}>
      {TOOL_IDS.map((id) => {
        const tool = TOOLS[id];
        const level = tools[id];
        const name = t(tool.name);
        const effect = t(tool.effects[level - 1]);
        return (
          <button
            key={id}
            className={!riding && selected === id ? hud.active : undefined}
            aria-pressed={!riding && selected === id}
            aria-label={t('{name}, level {level} ({key}): {effect}', { name, level, key: tool.key, effect })}
            title={t('{name} L{level}: {effect}', { name, level, effect })}
            onClick={() => selectTool(id)}
          >
            <span className={ui.toolKey} aria-hidden="true">
              {tool.key}
            </span>
            <span className={ui.icon} aria-hidden="true">
              <ItemIcon icon={tool.icon} />
            </span>
          </button>
        );
      })}
      {canoe && (
        <button
          className={riding ? hud.active : undefined}
          aria-pressed={riding}
          aria-label={t('Canoe ({key}): {action}', { key: CANOE.key, action: canoeAction })}
          title={t('Canoe: {action}', { action: canoeAction })}
          onClick={pickCanoe}
        >
          <span className={ui.toolKey} aria-hidden="true">
            {CANOE.key}
          </span>
          <span className={ui.icon} aria-hidden="true">
            <ItemIcon icon="canoe" />
          </span>
        </button>
      )}
      <span className={ui.divider} aria-hidden="true" />
      <button aria-label={t('Inventory (I)')} title={t('Inventory (I)')} onClick={() => openPanel('inventory')}>
        <span className={ui.toolKey} aria-hidden="true">
          I
        </span>
        <span className={ui.icon} aria-hidden="true">
          <ItemIcon icon="backpack" />
        </span>
      </button>
      <button
        aria-label={fresh ? t('Naturalist’s journal (J): new pages') : t('Naturalist’s journal (J)')}
        title={t('Naturalist’s journal (J)')}
        onClick={() => openPanel('journal')}
      >
        <span className={ui.toolKey} aria-hidden="true">
          J
        </span>
        <span className={ui.icon} aria-hidden="true">
          <ItemIcon icon="book" />
        </span>
        {fresh && <span className={ui.newDot} aria-hidden="true" />}
      </button>
      <button aria-label={t('Plants (P)')} title={t('Plants (P)')} onClick={() => openPanel('plants')}>
        <span className={ui.toolKey} aria-hidden="true">
          P
        </span>
        <span className={ui.icon} aria-hidden="true">
          <ItemIcon icon="potted" />
        </span>
      </button>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className={ui.toasts} role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`${hud.panel} ${ui.toast} ${toast.tone === 'rare' ? ui.rare : toast.tone === 'warn' ? ui.warn : ''}`}
        >
          {toast.text}
        </div>
      ))}
    </div>
  );
}

const MARKER_ICON: Record<string, string> = {
  door: 'door',
  exit: 'door',
  stairsUp: 'stairs',
  stairsDown: 'stairs',
  bed: 'moon',
  slot: 'pot',
  fishing: 'rod',
  rocks: 'stone',
  compost: 'soil',
  potting: 'pottingTable', // the workbench where seeds and cuttings are potted up
  workbench: 'workbench',
  delivery: 'box',
  tree: 'seed',
  field: 'sprout',
  greenhouse: 'greenhouse',
  jetty: 'canoe',
  berth: 'canoe',
  market: 'market',
  guestGift: 'parcel',
  spireDoor: 'door',
  houseExit: 'door',
  houseStairs: 'stairs',
  houseSlot: 'pot',
};

const CHEER_MS = 2600;

/** Hearts popping up over the otter when it celebrates (best friends, or a new name). */
export function OtterHearts() {
  const engine = useGame((s) => s.engine);
  const cheer = useGame((s) => s.otterCheer);
  const el = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!cheer || !engine) return;
    setOn(true);
    let raf = 0;
    const tick = () => {
      const p = engine.otterAnchor();
      if (el.current) {
        el.current.style.visibility = p ? 'visible' : 'hidden';
        if (p) el.current.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    const timer = setTimeout(() => setOn(false), CHEER_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [cheer, engine]);

  if (!on) return null;
  return (
    <div ref={el} className={ui.hearts} aria-hidden="true" key={cheer}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className={ui.heartPop} style={{ ['--i' as string]: i }}>
          <ItemIcon icon="heart" />
        </span>
      ))}
    </div>
  );
}

/** Floating buttons over everything the player can use; clicking one walks there. */
export function WorldMarkers() {
  const engine = useGame((s) => s.engine);
  const rocks = useGame((s) => s.rocks);
  const seedTrees = useGame((s) => s.seedTrees);
  const treeClock = useGame((s) => s.growth.trees);
  const fieldReady = useGame((s) => s.field.beds.some((b) => b && potStage(b, s.growth.beds) === 3));
  const inside = useGame((s) => s.inside);
  const floor = useGame((s) => s.floor);
  const decor = useGame((s) => s.decor);
  const houseDecor = useGame((s) => s.spireHouse.decor);
  const houseDone = useGame((s) => s.spireHouseBuild.phase === 'done');
  const cabinDone = useGame((s) => s.build.phase === 'done');
  const greenhouseDone = useGame((s) => s.greenhouseBuild.phase === 'done');
  const greenhouseReady = useGame((s) => s.greenhouse.pots.some((p) => potStage(p, s.growth.greenhouse) === 3));
  const otterFriend = useGame((s) => isFriend(s.otter.feeds));
  const otterBusy = useGame((s) => s.otterBusy);
  const otterName = useGame((s) => s.otter.name);
  const birdHere = useGame((s) => s.birdHere && !s.birdBusy);
  const visitor = useGame((s) => (s.wildlifeBusy ? null : s.wildlifeHere));
  const guest = useGame((s) => (s.guests.phase === 'asking' ? s.guests.id : null));
  const guestGift = useGame((s) => !!s.guests.gift);
  const wingOpen = useGame((s) => s.cabinUpgrade.done);
  const area = useGame((s) => s.area);
  const riding = useGame((s) => s.riding);
  const canoeAt = useGame((s) => s.canoeAt);
  const canoeBuilt = useGame((s) => s.canoe === 'built');
  const shown = STATIONS.filter((s) => {
    // In the spire house: the way out, the stairs and the plant spots on this floor.
    if (s.area === 'house') return area === 'lake' && inside && (s.floor ?? 0) === floor;
    // At the lake: on foot, the stalls and the jetty the canoe is at; paddling, every jetty to land at.
    // The spire house's door once it's rebuilt (until then it has its build prompt).
    if (s.area === 'lake')
      return area === 'lake' && !inside && (s.kind === 'berth' ? riding || s.id === canoeAt : !riding && (s.kind !== 'spireDoor' || houseDone));
    if (area === 'lake') return false;
    // The canoe jetty once there's a canoe tied up at it.
    if (s.kind === 'jetty') return canoeBuilt && !inside;
    // A guest's thank-you gift, while it's waiting on the chest.
    if (s.kind === 'guestGift') return inside && floor === 1 && wingOpen && guestGift;
    // The wing's plant spots are there once the cabin upgrade is done.
    if (s.area === 'inside') return inside && (s.floor ?? 0) === floor && (!s.expansion || wingOpen);
    if (inside) return false;
    // The door and the porch plant spots open once the cabin is finished.
    if (s.kind === 'slot' && DECOR_SLOTS[s.slot ?? -1]?.porch) return cabinDone;
    // The greenhouse is a station once it's built (until then it has its build prompt).
    if (s.kind === 'greenhouse') return greenhouseDone;
    return s.kind !== 'door' || cabinDone;
  });
  const refs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!engine) return;
    let raf = 0;
    const tick = () => {
      for (const [id, el] of refs.current) {
        const p =
          id === 'otter'
            ? engine.otterAnchor()
            : id === 'bird'
              ? engine.birdAnchor()
              : id === 'wildlife'
                ? engine.wildlifeAnchor()
                : id === 'guest'
                ? engine.guestAnchor()
                : id === 'mouth'
                  ? engine.mouthAnchor()
                  : engine.stationAnchor(id);
        el.style.visibility = p ? 'visible' : 'hidden';
        if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  return (
    <div className={ui.markerLayer}>
      {shown.map((s) => {
        const index = Number(s.id.split(':')[1]);
        const empty =
          (s.kind === 'rocks' && rocks[index]?.left <= 0) || (s.kind === 'tree' && treeClock < (seedTrees[index]?.readyAt ?? 0));
        const planted =
          s.slot === undefined ? null : s.kind === 'slot' ? decor[s.slot] : s.kind === 'houseSlot' ? houseDecor[s.slot] : null;
        // The garden field says when its seeds are ready, and the greenhouse when a plant is.
        const hint =
          s.kind === 'field' && fieldReady
            ? t('Seeds ready!')
            : s.kind === 'greenhouse' && greenhouseReady
              ? t('A plant is ready!')
              : s.kind === 'berth' && riding
                ? t('Land here')
                : t(s.hint);
        // The workbench, the potting table, the garden field and the greenhouse are labelled with just their names.
        const label = planted ? t('{name}: pick up or swap', { name: t(SPECIES[planted].name) }) : s.hint === s.name ? hint : `${t(s.name)}: ${hint}`;
        const emptyText = s.kind === 'tree' ? t('no seeds right now, more later') : t('empty, refills over time');
        return (
          <button
            key={s.id}
            ref={(el) => {
              if (el) refs.current.set(s.id, el);
              else refs.current.delete(s.id);
            }}
            className={`${hud.worldButton} ${ui.marker} ${empty ? ui.dim : ''}`}
            style={{ animation: 'none' }}
            title={empty ? `${t(s.name)}: ${emptyText}` : label}
            aria-label={empty ? t('{name} (empty)', { name: t(s.name) }) : label}
            onClick={() => engine?.goTo(s.id)}
          >
            <span className={ui.icon} aria-hidden="true">
              {/* Markers in the world keep the generic potted plant; species icons are for the menus and journal. */}
              <ItemIcon icon={planted ? 'potted' : MARKER_ICON[s.kind]} />
            </span>
            <span className={ui.markerName}>{planted ? t(SPECIES[planted].name) : hint}</span>
          </button>
        );
      })}
      {!inside && (
        <button
          ref={(el) => {
            if (el) refs.current.set('otter', el);
            else refs.current.delete('otter');
          }}
          className={`${hud.worldButton} ${ui.marker} ${ui.named} ${otterBusy ? ui.dim : ''}`}
          style={{ animation: 'none' }}
          title={
            otterBusy
              ? t('{name} is diving', { name: otterName })
              : otterFriend
                ? t('{name}: feed them a seed', { name: otterDisplayName(otterName) })
                : t('{name}: feed them seeds', { name: otterDisplayName(otterName) })
          }
          aria-label={otterDisplayName(otterName)}
          onClick={() => engine?.goToOtter()}
        >
          <span className={ui.icon} aria-hidden="true">
            <ItemIcon icon="otter" />
          </span>
          {/* The otter's name tag, floating over its head. */}
          <span className={ui.markerName}>{otterName}</span>
        </button>
      )}
      {!inside && birdHere && (
        <button
          ref={(el) => {
            if (el) refs.current.set('bird', el);
            else refs.current.delete('bird');
          }}
          className={`${hud.worldButton} ${ui.marker}`}
          style={{ animation: 'none' }}
          title={t('Visiting bird: feed it a seed')}
          aria-label={t('Visiting bird: feed it a seed')}
          onClick={() => engine?.goToBird()}
        >
          <span className={ui.icon} aria-hidden="true">
            <ItemIcon icon="bird" />
          </span>
          <span className={ui.markerName}>{t('Feed the bird')}</span>
        </button>
      )}
      {!inside && visitor && (
        <button
          ref={(el) => {
            if (el) refs.current.set('wildlife', el);
            else refs.current.delete('wildlife');
          }}
          className={`${hud.worldButton} ${ui.marker}`}
          style={{ animation: 'none' }}
          title={t('{name}: feed it a seed', { name: t(WILDLIFE_DEFS[visitor].name) })}
          aria-label={t('{name}: feed it a seed', { name: t(WILDLIFE_DEFS[visitor].name) })}
          onClick={() => engine?.goToWildlife()}
        >
          <span className={ui.icon} aria-hidden="true">
            <ItemIcon icon={WILDLIFE_DEFS[visitor].icon} />
          </span>
          <span className={ui.markerName}>{t(WILDLIFE_DEFS[visitor].feedLabel)}</span>
        </button>
      )}
      {!inside && guest && (
        <button
          ref={(el) => {
            if (el) refs.current.set('guest', el);
            else refs.current.delete('guest');
          }}
          className={`${hud.worldButton} ${ui.marker} ${ui.named}`}
          style={{ animation: 'none' }}
          title={t('{name} would like a bed for the night', { name: GUEST_DEFS[guest].name })}
          aria-label={t('{name} would like a bed for the night', { name: GUEST_DEFS[guest].name })}
          onClick={() => engine?.goToGuest()}
        >
          <span className={ui.icon} aria-hidden="true">
            <ItemIcon icon={GUEST_DEFS[guest].icon} />
          </span>
          <span className={ui.markerName}>{t('Talk to {name}', { name: GUEST_DEFS[guest].name })}</span>
        </button>
      )}
      {area === 'lake' && riding && (
        <button
          ref={(el) => {
            if (el) refs.current.set('mouth', el);
            else refs.current.delete('mouth');
          }}
          className={`${hud.worldButton} ${ui.marker}`}
          style={{ animation: 'none' }}
          title={t('River mouth: paddle home')}
          aria-label={t('River mouth: paddle home')}
          onClick={() => engine?.paddleHome()}
        >
          <span className={ui.icon} aria-hidden="true">
            <ItemIcon icon="door" />
          </span>
          <span className={ui.markerName}>{t('Paddle home')}</span>
        </button>
      )}
    </div>
  );
}

/** Small progress bar over the player's head while gathering. */
export function TaskBar() {
  const engine = useGame((s) => s.engine);
  const wrap = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!engine) return;
    let raf = 0;
    const tick = () => {
      const task = engine.taskState;
      const p = task && task.mode === 'swing' ? engine.playerAnchor() : null;
      const el = wrap.current;
      if (el) {
        el.style.visibility = p ? 'visible' : 'hidden';
        if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
      }
      if (fill.current && task) fill.current.style.width = `${Math.min(1, task.progress) * 100}%`;
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [engine]);
  return (
    <div ref={wrap} className={ui.taskBar} aria-hidden="true">
      <div className={hud.progress}>
        <div ref={fill} className={hud.progressFill} />
      </div>
    </div>
  );
}

const TUTORIAL_TEXT: Record<(typeof TUTORIAL_STEPS)[number], { title: string; body: string }> = {
  move: { title: 'Walk', body: 'Click or tap the ground to walk there. Drag to turn the view, scroll or pinch to zoom.' },
  interact: {
    title: 'Use things',
    body: 'Floating markers show what you can use. Click the delivery box by the road (or any marker) to walk over and use it.',
  },
  inventory: { title: 'Inventory', body: 'Press I, or the backpack button, to open your inventory.' },
  tools: { title: 'Tools', body: 'Press 1, 2 or 3, or click a tool below, to switch between hammer, fishing rod and pickaxe.' },
};

/** The tutorial's wording on phones and touch screens, where there are no keys to press. */
const TUTORIAL_TOUCH_TEXT: Partial<Record<(typeof TUTORIAL_STEPS)[number], string>> = {
  move: 'Tap the ground to walk there. Drag to turn the view, pinch to zoom.',
  interact: 'Floating markers show what you can use. Tap the delivery box by the road (or any marker) to walk over and use it.',
  inventory: 'Tap the backpack button to open your inventory.',
  tools: 'Tap a tool below to switch between hammer, fishing rod and pickaxe.',
};

/** The controls tutorial while it runs, then the current goal. */
export function Coach() {
  const tutorial = useGame((s) => s.tutorial);
  const arrived = useGame((s) => s.arrived);
  // On phones the fishing panel takes this spot, so the coach steps aside while fishing.
  const fishingClass = useGame((s) => (s.fishing ? ui.whileFishing : ''));
  useGame((s) => s.build);
  useGame((s) => s.inventory);
  useGame((s) => s.pots);
  useGame((s) => s.decor);
  useGame((s) => s.cabinUpgrade);
  useGame((s) => Math.floor(s.elapsed * 4));
  // The goal banner can be closed; it comes back once the goal changes.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const touch = useTouchLayout();
  if (!arrived) return null;
  if (!tutorial.done) {
    const key = TUTORIAL_STEPS[tutorial.step];
    const step = { ...TUTORIAL_TEXT[key], body: (touch && TUTORIAL_TOUCH_TEXT[key]) || TUTORIAL_TEXT[key].body };
    return (
      <div className={`${hud.panel} ${ui.coach} ${fishingClass}`} role="status" aria-live="polite">
        <div className={ui.spread}>
          <strong className={ui.heading}>
            {t(step.title)}{' '}
            <span className={ui.muted}>{t('· step {n} of {total}', { n: tutorial.step + 1, total: TUTORIAL_STEPS.length })}</span>
          </strong>
          <button className={`${ui.link}`} onClick={() => finishTutorial(true)}>
            {t('Skip tutorial')}
          </button>
        </div>
        <p className={ui.p}>{t(step.body)}</p>
      </div>
    );
  }
  const goal = currentGoal();
  return goal && goal !== dismissed ? (
    <div className={`${hud.panel} ${ui.goal} ${fishingClass}`} role="status" aria-live="polite">
      <span className={ui.goalText}>{goal}</span>
      <button className={ui.bannerClose} onClick={() => setDismissed(goal)} aria-label={t('Close this tip')}>
        <CloseIcon />
      </button>
    </div>
  ) : null;
}

/** Short "how long ago" for save times. */
export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 10) return t('just now');
  if (s < 60) return t('{n} seconds ago', { n: s });
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? t('1 minute ago') : t('{n} minutes ago', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? t('1 hour ago') : t('{n} hours ago', { n: h });
  return new Date(iso).toLocaleString();
}

/** Another device saved this account's game more recently: pick which one to keep. */
export function NewerSaveNotice() {
  const newer = useGame((s) => s.newerSave);
  if (!newer) return null;
  return (
    <div className={`${hud.panel} ${ui.saveNotice}`} role="alertdialog" aria-label={t('Newer save on another device')}>
      <p className={ui.p}>
        <strong>{t('Your game was saved on another device')}</strong>{' '}
        {t('{when}, after your last save here. Saving here is paused until you choose.', { when: timeAgo(newer.savedAt) })}
      </p>
      <div className={ui.row}>
        <button className={`${ui.text} ${ui.primary}`} onClick={loadNewerSave}>
          {t('Load the newer game')}
        </button>
        <button className={ui.text} onClick={keepThisGame}>
          {t('Keep playing this one')}
        </button>
      </div>
    </div>
  );
}

/** How far from the fishing spot the player can stand and still be fishing (tiles). */
const FISH_REACH = 1.2;

/** Timing minigame: stop the marker inside the green zone to hook the floating debris. */
export function FishingGame() {
  const fishing = useGame((s) => s.fishing);
  const cursor = useRef<HTMLDivElement>(null);
  const pos = useRef(0);

  useEffect(() => {
    if (fishing?.phase !== 'bite') return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      // Ping-pong across the bar, about 1.3 s per sweep.
      const t = ((now - t0) / 1300) % 2;
      pos.current = t < 1 ? t : 2 - t;
      if (cursor.current) cursor.current.style.left = `${pos.current * 100}%`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fishing?.phase]);

  // Walking away closes the minigame, however the walk started (a tap, a panel button, the otter).
  const active = !!fishing;
  useEffect(() => {
    if (!active) return;
    const spot = STATIONS.find((d) => d.id === 'fishing')!.spot;
    const id = setInterval(() => {
      const engine = useGame.getState().engine;
      if (!engine) return;
      const c = engine.character;
      const away = Math.hypot(c.x - spot[0], c.z - spot[1]) > FISH_REACH;
      if (c.walking || away || engine.taskState?.mode !== 'fish') stopFishing();
    }, 150);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => {
    if (!fishing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      // A focused button handles Space/Enter itself.
      if ((e.target as HTMLElement)?.tagName === 'BUTTON') return;
      e.preventDefault();
      const f = useGame.getState().fishing;
      if (f?.phase === 'bite') reel(pos.current);
      else if (f?.phase === 'result') cast();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fishing]);

  if (!fishing) return null;
  return (
    <div className={`${hud.panel} ${ui.fishing}`} role="group" aria-label={t('Fishing')}>
      <div className={ui.spread}>
        <span className={ui.heading}>
          <ItemIcon icon="rod" /> {t('Fishing for debris')}
        </span>
        <button className={ui.text} onClick={stopFishing}>
          {t('Stop')}
        </button>
      </div>
      {fishing.phase === 'waiting' && <p className={ui.p}>{t('Waiting for something to drift by…')}</p>}
      {fishing.phase === 'bite' && (
        <>
          <p className={ui.p}>{t('Something’s floating past! Reel in when the marker is in the green.')}</p>
          <div className={ui.fishBar} onPointerDown={() => reel(pos.current)}>
            <div
              className={ui.fishZone}
              style={{ left: `${fishing.zoneStart * 100}%`, width: `${fishing.zoneWidth * 100}%` }}
            />
            <div ref={cursor} className={ui.fishCursor} />
          </div>
          <button className={`${ui.text} ${ui.primary}`} onClick={() => reel(pos.current)}>
            {t('Reel in (Space)')}
          </button>
        </>
      )}
      {fishing.phase === 'result' && (
        <>
          <p className={`${ui.p} ${fishing.result?.ok ? ui.good : ui.warn}`} aria-live="assertive">
            {fishing.result?.text}
          </p>
          <button className={`${ui.text} ${ui.primary}`} onClick={() => cast()}>
            {t('Cast again (Space)')}
          </button>
        </>
      )}
    </div>
  );
}
