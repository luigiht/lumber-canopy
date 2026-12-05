'use client';
import { t } from '@/i18n';

import { useEffect, useRef } from 'react';
import { Engine } from '@/engine/Engine';
import { Hud } from '@/ui/Hud';
import { SPEEDS, useGame } from './store';
import { canoeWorkCancelled, onTripPhase, interact, journalWeather, onBuild, onGreenhouseBuild, payStage, stopFishing, tickWorld, toast, tutorialEvent } from './actions';
import { endPlaying, initSession, onArrivalDone } from './session';
import { loadDisplay } from './display';
import { SEASONS, growthRate } from '@/config/seasons';
import { ROCK_MAX } from './save';
import { potStage } from './plants';
import { fieldBeds } from '@/config/field';

export default function Game() {
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const engine = new Engine(el, {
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
      // The curio cabinet appears once the naturalist's journal is complete.
      engine.interior.setKeepsake(s.journal.rewards.includes('all'));
      // The wing (garden room and guest bedroom) once the cabin upgrade is done.
      engine.setInteriorExpanded(s.cabinUpgrade.done);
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
    syncWorld();
    const unsubscribe = useGame.subscribe((s, prev) => {
      if (s.screen !== prev.screen) engine.setIntroMode(s.screen !== 'playing');
      // Weather seen in play goes in the journal (including what's falling when a game starts).
      if (s.screen === 'playing' && (s.weather !== prev.weather || prev.screen !== 'playing')) journalWeather(s.weather);
      if (s.rocks !== prev.rocks || s.decor !== prev.decor || s.pots !== prev.pots || s.field !== prev.field || s.compostLevel !== prev.compostLevel || s.growth !== prev.growth || s.journal.rewards !== prev.journal.rewards || s.build.phase !== prev.build.phase || s.greenhouse !== prev.greenhouse || s.greenhouseBuild.phase !== prev.greenhouseBuild.phase || s.cabinUpgrade.done !== prev.cabinUpgrade.done || s.canoe !== prev.canoe)
        syncWorld();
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
      <Hud />
    </main>
  );
}
