'use client';

import { Fragment, useEffect, useState } from 'react';
import { useGame } from '@/game/store';
import { SeasonLabel, SeasonNotice } from './SeasonHud';
import { isNightAt } from '@/config/seasons';
import { TOOLS, TOOL_IDS } from '@/game/tools';
import { exitPhotoMode, openPanel, pickCanoe, selectTool, stopFishing } from '@/game/actions';
import { PhotoButton, PhotoPanel } from './PhotoMode';
import { CANOE } from '@/config/canoe';
import { Settings } from './Settings';
import { BuildPrompt } from './BuildPrompt';
import { Coach, FishingGame, NewerSaveNotice, OtterHearts, ResourceBar, TaskBar, Toasts, ToolBar, WorldMarkers } from './GameHud';
import { InventoryPanel } from './panels/InventoryPanel';
import { PlantsPanel } from './panels/PlantsPanel';
import { WorkbenchPanel } from './panels/WorkbenchPanel';
import { DeliveryPanel } from './panels/DeliveryPanel';
import { PlacePanel } from './panels/PlacePanel';
import { OtterPanel } from './panels/OtterPanel';
import { OtterNamePanel } from './panels/OtterNamePanel';
import { JournalPanel } from './panels/JournalPanel';
import { BirdPanel } from './panels/BirdPanel';
import { WildlifePanel } from './panels/WildlifePanel';
import { GuestPanel } from './panels/GuestPanel';
import { GuestNotePanel } from './panels/GuestNotePanel';
import { MarketPanel } from './panels/MarketPanel';
import { TripOverlay } from './TripOverlay';
import { BedPanel, SleepOverlay } from './panels/BedPanel';
import { FieldPanel } from './panels/FieldPanel';
import { Onboarding } from './onboarding/Onboarding';
import Image from 'next/image';
import { ItemIcon } from './ItemIcon';
import styles from './hud.module.css';
import { ScreenFooter } from './ScreenFooter';
import { loadLang, t, useLang } from '@/i18n';
import { useTouchLayout } from './useTouchLayout';

function formatHour(h: number) {
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}


/** I: inventory, J: journal, P: plants, 1–3: tools, H: hide the UI, Esc: stop fishing. Off while typing or a dialog is open. */
function useHotkeys(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const s = useGame.getState();
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (s.panel || s.settingsOpen) return;
      // Photo mode: H hides its panel for a clear view, Esc leaves; the game's own keys wait.
      if (s.photo) {
        if (e.code === 'KeyH') useGame.setState({ uiHidden: !s.uiHidden });
        else if (e.key === 'Escape') exitPhotoMode();
        return;
      }
      if (e.code === 'KeyH') useGame.setState({ uiHidden: !s.uiHidden });
      else if (s.uiHidden) return;
      else if (e.code === 'KeyI') openPanel('inventory');
      else if (e.code === 'KeyP') openPanel('plants');
      else if (e.code === 'KeyJ') openPanel('journal');
      else if (e.key === 'Escape' && s.fishing) stopFishing();
      else if (e.key === CANOE.key) pickCanoe();
      else {
        const tool = TOOL_IDS.find((id) => TOOLS[id].key === e.key);
        if (tool) selectTool(tool);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}

function Panels() {
  const panel = useGame((s) => s.panel);
  switch (panel) {
    case 'inventory':
      return <InventoryPanel />;
    case 'plants':
    case 'potting':
      return <PlantsPanel at={panel === 'potting' ? 'table' : null} />;
    case 'greenhouse':
      return <PlantsPanel at="greenhouse" />;
    case 'workbench':
      return <WorkbenchPanel />;
    case 'delivery':
      return <DeliveryPanel />;
    case 'place':
      return <PlacePanel />;
    case 'otter':
      return <OtterPanel />;
    case 'otterName':
      return <OtterNamePanel />;
    case 'journal':
      return <JournalPanel />;
    case 'bird':
      return <BirdPanel />;
    case 'wildlife':
      return <WildlifePanel />;
    case 'market':
      return <MarketPanel />;
    case 'guest':
      return <GuestPanel />;
    case 'guestNote':
      return <GuestNotePanel />;
    case 'bed':
      return <BedPanel />;
    case 'field':
      return <FieldPanel />;
    default:
      return null;
  }
}

/** Shown for a moment after hiding the UI, then fades so it never ends up in a screenshot. */
function HiddenHint() {
  const touch = useTouchLayout();
  const [show, setShow] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShow(false), 1800);
    return () => clearTimeout(timer);
  }, []);
  return show ? (
    <div className={`${styles.panel} ${styles.hiddenHint}`} role="status">
      {touch ? t('UI hidden · tap the eye to show it') : t('UI hidden · press H to show it')}
    </div>
  ) : null;
}

/** Touch screens' H key: hides the UI (the eye closes) and shows it again. Only drawn on touch layouts (CSS). */
function EyeToggle() {
  const hidden = useGame((s) => s.uiHidden);
  return (
    <button
      className={`${styles.panel} ${styles.eye}`}
      aria-pressed={hidden}
      aria-label={hidden ? t('Show interface') : t('Hide interface')}
      onClick={() => useGame.setState({ uiHidden: !hidden })}
    >
      <ItemIcon icon={hidden ? 'eyeClosed' : 'eye'} />
    </button>
  );
}

/**
 * Shown while the world builds and the save loads: the logo and spinner over the game's own valley.
 * Until the world is built there's only the dark backdrop; then the live, empty valley shows through
 * a soft tint, and finally the whole screen fades away.
 */
function LoadingScreen({ worldReady, leaving }: { worldReady: boolean; leaving: boolean }) {
  return (
    <div
      className={`${styles.loading} ${worldReady ? styles.loadingOverWorld : ''} ${leaving ? styles.loadingLeaving : ''}`}
      role="status"
      aria-live="polite"
    >
      <Image
        className={styles.loadingLogo}
        src="/brand/logo-parchment.svg"
        alt="Lumber & Canopy"
        width={702}
        height={327}
        priority
      />
      <span className={styles.pixelSpinner} aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} />
        ))}
      </span>
      <span className={styles.loadingText}>{t('Walking into the woods…')}</span>
    </div>
  );
}

/** How long the loading screen takes to fade out (matches .loadingLeaving in hud.module.css). */
const LOADING_FADE_MS = 900;
/** How long the loading screen stays over the live, empty valley once the world is built. */
const LOADING_LINGER_MS = 1500;

export function Hud() {
  const { engine, ready, hour, day, screen, arrived, inside } = useGame();
  const playing = screen === 'playing';
  const uiHidden = useGame((s) => s.uiHidden);
  const photo = useGame((s) => s.photo);
  const area = useGame((s) => s.area);
  const riding = useGame((s) => s.riding);
  useHotkeys(playing);
  // Once the world is built, the loading screen lingers over the live valley for a moment (so it's
  // seen), then stays while it fades out.
  const [lingered, setLingered] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setLingered(true), LOADING_LINGER_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  const loading = !ready || screen === 'loading' || !lingered;
  const [showLoading, setShowLoading] = useState(true);
  useEffect(() => {
    if (loading) {
      setShowLoading(true);
      return;
    }
    const timer = setTimeout(() => setShowLoading(false), LOADING_FADE_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  // The language: loaded once, and the whole HUD redraws when it changes (it's keyed below).
  const lang = useLang((l) => l.lang);
  useEffect(() => loadLang(), []);

  // Photo mode: the scene and its controls (hidden with H or the eye), the camera button and the gear.
  if (playing && photo)
    return (
      <Fragment key={lang}>
        {!uiHidden && <PhotoPanel />}
        <PhotoButton />
        <EyeToggle />
        <Settings />
      </Fragment>
    );

  // Screenshot mode: only the scene, a brief reminder of how to bring the UI back, and (so touch
  // screens can bring it back, or change settings) the eye and the gear.
  if (playing && uiHidden)
    return (
      <Fragment key={lang}>
        <HiddenHint />
        {arrived && <PhotoButton />}
        <EyeToggle />
        <Settings />
      </Fragment>
    );

  return (
    <Fragment key={lang}>
      {playing && arrived && (
        <>
          <WorldMarkers />
          <OtterHearts />
          <TaskBar />
        </>
      )}

      {/* Calendar, materials and (on phones) messages stack in one column, so they never overlap.
          Like the rest of the HUD it only shows in play: the welcome and account screens stand alone. */}
      {playing && (
        <div className={styles.topLeftStack}>
          <div className={`${styles.panel} ${styles.topLeft}`} aria-label={t('Calendar')}>
            <span className={styles.clock} aria-label={`Time ${formatHour(hour)}`}>
              <ItemIcon icon={isNightAt(day, hour) ? 'moon' : 'sun'} /> {formatHour(hour)}
            </span>
            <SeasonLabel day={day} />
          </div>
          {arrived && <ResourceBar />}
          <Toasts />
        </div>
      )}
      {/* Centred on the page (bottom on phones), above the notifications. */}
      {playing && <NewerSaveNotice />}
      {playing && arrived && <SeasonNotice day={day} />}

      {playing && arrived && (
        <>
          {!inside && area === 'valley' && <BuildPrompt />}
          {!inside && area === 'valley' && <BuildPrompt site="greenhouse" />}
          {!inside && area === 'lake' && !riding && <BuildPrompt site="spireHouse" />}
          <Coach />
          <ToolBar />
          <FishingGame />
        </>
      )}

      {playing && arrived && <PhotoButton />}
      {playing && <EyeToggle />}
      {playing && <Settings />}

      {playing && (
        <div className={`${styles.panel} ${styles.bottomRight}`}>
          <button onClick={() => engine?.iso.rotate(-1)} aria-label={t('Rotate left (Q)')}>
            <ItemIcon icon="rotateLeft" />
          </button>
          <button onClick={() => engine?.iso.rotate(1)} aria-label={t('Rotate right (E)')}>
            <ItemIcon icon="rotateRight" />
          </button>
          <button className={styles.zoomButton} onClick={() => engine?.iso.zoomBy(1.25)} aria-label={t('Zoom in')}>
            <ItemIcon icon="plus" />
          </button>
          <button className={styles.zoomButton} onClick={() => engine?.iso.zoomBy(0.8)} aria-label={t('Zoom out')}>
            <ItemIcon icon="minus" />
          </button>
        </div>
      )}

      {playing && <Panels />}
      {playing && <SleepOverlay />}
      {playing && <TripOverlay />}
      {/* The start and welcome cards wait until the loading screen starts fading out. */}
      {!loading && <Onboarding />}
      {/* Privacy and the language, along the bottom of the start, account and welcome screens. */}
      {!loading && !playing && <ScreenFooter />}

      {showLoading && <LoadingScreen worldReady={ready} leaving={!loading} />}
    </Fragment>
  );
}
