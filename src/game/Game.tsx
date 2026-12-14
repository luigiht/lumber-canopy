'use client';
import { t } from '@/i18n';

import { useEffect, useRef, useState } from 'react';
import { Engine } from '@/engine/Engine';
import { Hud } from '@/ui/Hud';
import { NoGraphics } from '@/ui/NoGraphics';
import { SPEEDS, useGame } from './store';
import { canoeWorkCancelled, onTripPhase, interact, journalWeather, onBuild, onGreenhouseBuild, onSpireHouseBuild, payStage, stopFishing, tickWorld, toast, tutorialEvent } from './actions';
import { endPlaying, initSession, onArrivalDone } from './session';
import { loadDisplay } from './display';
import { SEASONS, growthRate } from '@/config/seasons';
import { ROCK_MAX } from './save';
import { potStage } from './plants';
import { fieldBeds } from '@/config/field';
import { GUEST_DEFS, type GuestId } from '@/config/guests';

export default function Game() {
  const mount = useRef<HTMLDivElement>(null);
  const [noGraphics, setNoGraphics] = useState(false);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    let engine: Engine;
    try {
      engine = new Engine(el, {
        onHour: (hour, day, elapsed) => {
          const s = useGame.getState();
          // Growth clocks move with the in-game clock at the season's pace; rain waters the beds.
          const dt = elapsed - s.elapsed;
          let growth = s.growth;
          if (s.screen === 'playing' && dt > 0 && dt <= 48) {
            const rain = engine.weather.now.rain;
            growth = {
              pots: growth.pots + dt * growthRate('pots', day, hour),
              beds: growth.beds + dt * growthRate('beds', day, hour, rain),
              trees: growth.trees + dt * growthRate('trees', day, hour),
              // Under glass it's always summer.
              greenhouse: growth.greenhouse + dt * SEASONS.Summer.growth.pots,
            };
          }
          useGame.setState({ hour, day, elapsed, growth });
          tickWorld(elapsed);
        },
        onWeather: (weather) => useGame.setState({ weather }),
        onRotate: (quarter) => useGame.setState({ quarter }),
        onBuild,
        payStage: (i) => payStage(i),
        onGreenhouseBuild,
        payGreenhouseStage: (i) => payStage(i, 'greenhouse'),
        onSpireHouseBuild,
        paySpireHouseStage: (i) => payStage(i, 'spireHouse'),
        onArrive: interact,
        onWalk: () => {
          tutorialEvent('move');
          if (useGame.getState().fishing) stopFishing();
        },
        onGate: () => toast(t('Finish the quick tutorial (or skip it) before crossing the bridge.'), 'warn'),
        onArrivalDone,
        onArea: (inside, floor, area) => useGame.setState({ inside, floor, area, panel: null }),
        onTrip: onTripPhase,
        onRiding: (riding, jetty) => useGame.setState(jetty ? { riding, canoeAt: jetty } : { riding }),
        onTaskCancel: () => {
          if (useGame.getState().fishing) stopFishing();
          canoeWorkCancelled();
        },
      });
    } catch (err) {
      // The browser wouldn't give us WebGL (unsupported, turned off, or blocked after a GPU crash):
      // say so instead of letting the whole page fail.
      console.error(err);
      setNoGraphics(true);
      return;
    }
    engine.setSpeed(SPEEDS[useGame.getState().speedIndex].hoursPerSec);
    // Until play starts (loading, start, account and welcome screens), the valley stands empty.
    engine.setIntroMode(useGame.getState().screen !== 'playing');
    useGame.setState({ engine, ready: true });
    loadDisplay();
    // Handy for debugging from the console.
    Object.assign(window, { __engine: engine, __game: useGame });

    // Keep the world in step with the game state: stone piles, plants on display, pots on the table.
    const syncWorld = () => {
      const s = useGame.getState();
      engine.stations.setRocks(s.rocks.map((n) => ({ left: n.left, max: ROCK_MAX })));
      engine.stations.setCompostLevel(s.compostLevel);
      engine.stations.setDecor(s.decor, s.build.phase === 'done');
      engine.interior.setDecor(s.decor);
      engine.setHouseDecor(s.spireHouse.decor);
      // The curio cabinet appears once the naturalist's journal is complete.
      engine.interior.setKeepsake(s.journal.rewards.includes('all'));
      // The wing (garden room and guest bedroom) once the cabin upgrade is done.
      engine.setInteriorExpanded(s.cabinUpgrade.done);
      syncGuests();
      // The canoe, tied up at the jetty below the bridge once it's built.
      engine.setCanoeBuilt(s.canoe === 'built');
      engine.stations.setTablePots(s.pots.map((p) => ({ id: p.id, species: p.species, stage: potStage(p, s.growth.pots) })));
      engine.greenhouse.builtDay = s.greenhouse.builtDay;
      engine.greenhouse.setPots(s.greenhouse.pots.map((p) => ({ id: p.id, species: p.species, stage: potStage(p, s.growth.greenhouse) })));
      engine.stations.setField(
        fieldBeds(s.field.level),
        s.field.beds.map((b) => (b ? { species: b.species, stage: potStage(b, s.growth.beds) } : null)),
      );
    };
    /**
     * Guests: who's in the guest bedroom, the gift on its chest, the keepsakes left so far, and (after
     * a reload) a guest still waiting at the porch. Walks in and out are started by the game's rules,
     * which tell the engine before the state changes, so they play out undisturbed here.
     */
    function syncGuests() {
      const s = useGame.getState();
      const g = s.guests;
      engine.setGuestIndoors(g.phase === 'staying' ? g.id : null);
      engine.interior.setGuestGift(!!g.gift);
      engine.interior.setGuestKeepsakes((Object.keys(s.journal.guests) as GuestId[]).filter((id) => id in GUEST_DEFS).map((id) => GUEST_DEFS[id].keepsake));
      const out = engine.guest;
      const atPorch = out.state === 'arriving' || out.state === 'waiting';
      if (g.phase === 'asking' && g.id && (out.current !== g.id || !atPorch)) engine.guestAtPorch(g.id);
      else if (g.phase !== 'asking' && atPorch) engine.guestHide();
    }
    syncWorld();
    const unsubscribe = useGame.subscribe((s, prev) => {
      if (s.screen !== prev.screen) engine.setIntroMode(s.screen !== 'playing');
      // Weather seen in play goes in the journal (including what's falling when a game starts).
      if (s.screen === 'playing' && (s.weather !== prev.weather || prev.screen !== 'playing')) journalWeather(s.weather);
      if (s.rocks !== prev.rocks || s.decor !== prev.decor || s.pots !== prev.pots || s.field !== prev.field || s.compostLevel !== prev.compostLevel || s.growth !== prev.growth || s.journal.rewards !== prev.journal.rewards || s.build.phase !== prev.build.phase || s.greenhouse !== prev.greenhouse || s.spireHouse.decor !== prev.spireHouse.decor || s.greenhouseBuild.phase !== prev.greenhouseBuild.phase || s.cabinUpgrade.done !== prev.cabinUpgrade.done || s.canoe !== prev.canoe)
        syncWorld();
      else if (s.guests !== prev.guests || s.journal.guests !== prev.journal.guests) syncGuests();
    });

    void initSession();
    return () => {
      unsubscribe();
      // Save from this engine while it still holds the game, and stop saving until the next one is restored.
      endPlaying(engine);
      useGame.setState({ engine: null, ready: false });
      engine.dispose();
    };
  }, []);

  return (
    <main style={{ position: 'fixed', inset: 0, overflow: 'hidden' }}>
      <div ref={mount} style={{ position: 'absolute', inset: 0 }} />
      {noGraphics ? <NoGraphics /> : <Hud />}
    </main>
  );
}
