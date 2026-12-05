'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { t } from '@/i18n';
import { useGame } from '@/game/store';
import { enterPhotoMode, exitPhotoMode } from '@/game/actions';
import { SEASON_IDS, type Season } from '@/config/seasons';
import { FREE_PITCH, FREE_ZOOM } from '@/engine/IsoCamera';
import { ItemIcon } from './ItemIcon';
import { CloseIcon } from './Dialog';
import { SettingRow } from './Settings';
import { useTouchLayout } from './useTouchLayout';
import styles from './hud.module.css';

const formatHour = (h: number) => {
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

/** How far along a slider's groove its value is, for the honey-amber fill. */
const fill = (v: number, min: number, max: number) => ({ '--fill': `${((v - min) / (max - min)) * 100}%` }) as CSSProperties;

const LOG_ZOOM = { min: Math.log(FREE_ZOOM.min), max: Math.log(FREE_ZOOM.max) };

/**
 * The camera button beside the gear: into photo mode and out again. On touch screens it's beside the
 * eye, and only once the eye has hidden the UI (or in photo mode, to leave it).
 */
export function PhotoButton() {
  const photo = useGame((s) => s.photo);
  const hidden = useGame((s) => s.uiHidden);
  return (
    <button
      className={`${styles.panel} ${styles.photoButton} ${photo || hidden ? styles.photoButtonShown : ''}`}
      aria-pressed={photo}
      aria-label={photo ? t('Leave photo mode') : t('Photo mode')}
      title={photo ? t('Leave photo mode') : t('Photo mode')}
      onClick={() => (photo ? exitPhotoMode() : enterPhotoMode())}
    >
      <ItemIcon icon="camera" />
    </button>
  );
}

/**
 * Photo mode's controls: turn, tilt and zoom the camera (dragging the view does the same), pick a time
 * of day and a season for the picture, and save it. The game's own clock waits meanwhile.
 */
export function PhotoPanel() {
  const engine = useGame((s) => s.engine);
  const touch = useTouchLayout();
  const [view, setView] = useState({ yaw: 0, pitch: 35, zoom: 1 });
  const [hour, setHour] = useState(() => engine?.photoMoment.hour ?? 12);
  const [season, setSeason] = useState<Season>(() => engine?.photoMoment.season ?? 'Spring');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Dragging, scrolling and the Settings time slider change things too: keep the sliders in step.
  useEffect(() => {
    if (!engine) return;
    let raf = 0;
    const tick = () => {
      const iso = engine.iso;
      const next = { yaw: Math.round(iso.yawDegrees) % 360, pitch: Math.round(iso.pitchDegrees), zoom: Math.round(iso.zoomLevel * 100) / 100 };
      setView((v) => (v.yaw === next.yaw && v.pitch === next.pitch && v.zoom === next.zoom ? v : next));
      const m = engine.photoMoment;
      setHour(m.hour);
      setSeason(m.season);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  useEffect(() => {
    if (status !== 'saved' && status !== 'error') return;
    const timer = setTimeout(() => setStatus('idle'), 3000);
    return () => clearTimeout(timer);
  }, [status]);

  if (!engine) return null;

  const changeHour = (h: number) => engine.setPhotoHour(h);
  const changeSeason = (s: Season) => engine.setPhotoSeason(s);
  const reset = () => {
    engine.iso.resetView();
    const real = engine.photoReal;
    if (!real) return;
    changeSeason(real.season);
    changeHour(real.hour);
  };

  const save = async () => {
    setStatus('saving');
    const blob = await engine.capturePhoto();
    if (!blob) {
      setStatus('error');
      return;
    }
    const name = `lumber-and-canopy-${season.toLowerCase()}-${formatHour(hour).replace(':', '')}.png`;
    const file = new File([blob], name, { type: 'image/png' });
    try {
      // Phones get the share sheet (save to photos, or send it on); computers download the file.
      if (touch && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Lumber & Canopy' });
      else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
      setStatus('saved');
    } catch (e) {
      setStatus((e as Error)?.name === 'AbortError' ? 'idle' : 'error');
    }
  };

  const seasonIndex = SEASON_IDS.indexOf(season);
  const logZoom = Math.log(view.zoom);

  return (
    <section className={`${styles.panel} ${styles.photoPanel}`} aria-labelledby="photo-title">
      <div className={styles.settingsHeader}>
        <h2 id="photo-title" className={styles.settingsTitle}>
          {t('Photo mode')}
        </h2>
        <button className={styles.iconButton} onClick={exitPhotoMode} aria-label={t('Leave photo mode')}>
          <CloseIcon />
        </button>
      </div>
      <p className={`${styles.photoHint} ${styles.photoIntro}`}>
        {touch ? t('Drag to turn and tilt, pinch to zoom. Time stands still until you leave.') : t('Drag to turn and tilt, scroll to zoom. Time stands still until you leave.')}
      </p>

      <SettingRow label={t('Turn · {n}°', { n: view.yaw })}>
        <input
          className={styles.slider}
          style={fill(view.yaw, 0, 359)}
          type="range"
          min={0}
          max={359}
          step={1}
          value={view.yaw}
          aria-label={t('Turn')}
          onChange={(e) => engine.iso.setYawDegrees(Number(e.target.value))}
        />
      </SettingRow>
      <SettingRow label={t('Tilt · {n}°', { n: view.pitch })}>
        <input
          className={styles.slider}
          style={fill(view.pitch, FREE_PITCH.min, FREE_PITCH.max)}
          type="range"
          min={FREE_PITCH.min}
          max={FREE_PITCH.max}
          step={1}
          value={view.pitch}
          aria-label={t('Tilt')}
          onChange={(e) => engine.iso.setPitchDegrees(Number(e.target.value))}
        />
      </SettingRow>
      <SettingRow label={t('Zoom · {n}×', { n: view.zoom.toFixed(1) })}>
        <input
          className={styles.slider}
          style={fill(logZoom, LOG_ZOOM.min, LOG_ZOOM.max)}
          type="range"
          min={LOG_ZOOM.min}
          max={LOG_ZOOM.max}
          step={0.01}
          value={logZoom}
          aria-label={t('Zoom')}
          onChange={(e) => engine.iso.setZoom(Math.exp(Number(e.target.value)))}
        />
      </SettingRow>
      <SettingRow label={t('Time of day · {time}', { time: formatHour(hour) })}>
        <input
          className={styles.slider}
          style={fill(hour, 0, 23.95)}
          type="range"
          min={0}
          max={23.95}
          step={0.05}
          value={hour}
          aria-label={t('Time of day')}
          onChange={(e) => changeHour(Number(e.target.value))}
        />
      </SettingRow>
      <SettingRow label={t('Season · {season}', { season: t(season) })}>
        <input
          className={styles.slider}
          style={fill(seasonIndex, 0, 3)}
          type="range"
          min={0}
          max={3}
          step={1}
          value={seasonIndex}
          aria-label={t('Season')}
          aria-valuetext={t(season)}
          onChange={(e) => changeSeason(SEASON_IDS[Number(e.target.value)])}
        />
      </SettingRow>

      <div className={styles.photoActions}>
        <button onClick={reset}>{t('Reset')}</button>
        <button className={styles.active} onClick={save} disabled={status === 'saving'}>
          {status === 'saving' ? t('Saving…') : t('Save picture')}
        </button>
      </div>
      <p className={styles.photoHint} role="status">
        {status === 'saved' ? t('Picture saved.') : status === 'error' ? t('Couldn’t save the picture. Try again.') : ''}
      </p>
    </section>
  );
}
