import {
  GROUND,
  SEASONS,
  WEATHER,
  WEATHER_KINDS,
  WEATHER_TIMING,
  seasonMoment,
  seasonOf,
  type WeatherKind,
  type WeatherParams,
} from '@/config/seasons';

/** The weather part of a save: what's happening, what it's fading from, and what lies on the ground. */
export interface WeatherSave {
  kind: WeatherKind;
  /** The weather fading out (the same as `kind` once the fade is done). */
  from: WeatherKind;
  /** Elapsed in-game hours when `kind` began, and when it ends. */
  since: number;
  until: number;
  /** Snow lying on the ground and roofs, and how wet surfaces are (0..1). */
  snow: number;
  wet: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** One kind of weather's effect right now: morning mist burns off, showers come and go. */
function paramsOf(kind: WeatherKind, hour: number, elapsed: number): WeatherParams {
  const w = WEATHER[kind];
  const p = { rain: w.rain, snow: w.snow, cloud: w.cloud, fog: w.fog, wind: w.wind, storm: w.storm };
  if (kind === 'mist') {
    const morning = hour < 4 ? smooth(1, 4, hour) : 1 - smooth(8.5, 11, hour);
    p.fog *= morning;
    p.cloud *= morning;
  } else if (kind === 'showers') {
    // About 50 minutes of rain, then a break, every 1.6 hours.
    const phase = (elapsed / 1.6) % 1;
    p.rain *= smooth(0, 0.08, phase) * (1 - smooth(0.5, 0.6, phase));
  }
  return p;
}

/**
 * Picks weather from each season's weighted table and fades between spells. Driven by elapsed
 * in-game hours, so it pauses with the clock and catches up when the player sleeps.
 */
export class Weather {
  kind: WeatherKind = 'clear';
  from: WeatherKind = 'clear';
  since = 0;
  until = 0;
  /** Snowfall that has built up (the winter base cover is added on top, see `snowCover`). */
  snow = 0;
  wet = 0;
  /** Blended effect of the weather right now. */
  readonly now: WeatherParams = { rain: 0, snow: 0, cloud: 0, fog: 0, wind: 0, storm: 0 };
  /** Snow shown on the ground and roofs, including winter's base cover. */
  snowCover = 0;
  /** Fires when the weather picks a new kind. */
  onChange?: (kind: WeatherKind) => void;
  private last = -1;
  private started = false;

  /** Starts from a save, or picks weather for the season when there isn't one. */
  restore(save: WeatherSave | undefined, elapsed: number, day: number) {
    this.last = elapsed;
    this.started = true;
    if (save && WEATHER_KINDS.includes(save.kind)) {
      this.kind = save.kind;
      // Reloading mid-storm restores the storm itself, not the fade into it.
      this.from = save.kind;
      this.since = Number.isFinite(save.since) ? Math.min(save.since, elapsed) : elapsed;
      this.until = Number.isFinite(save.until) ? Math.max(save.until, elapsed + 0.5) : elapsed + 4;
      this.snow = clamp01(save.snow);
      this.wet = clamp01(save.wet);
    } else {
      this.snow = 0;
      this.wet = 0;
      this.pick(elapsed, day, true);
    }
    this.onChange?.(this.kind);
  }

  snapshot(): WeatherSave {
    return { kind: this.kind, from: this.from, since: this.since, until: this.until, snow: this.snow, wet: this.wet };
  }

  /** Debug: switch to `kind` now, holding for a day. */
  force(kind: WeatherKind, elapsed: number) {
    this.from = this.kind;
    this.kind = kind;
    this.since = elapsed;
    this.until = elapsed + 24;
    this.onChange?.(kind);
  }

  private pick(elapsed: number, day: number, instant = false) {
    const table = SEASONS[seasonOf(day)].weather;
    const entries = Object.entries(table) as [WeatherKind, number][];
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = Math.random() * total;
    let next = entries[0][0];
    for (const [k, w] of entries) {
      r -= w;
      if (r <= 0) {
        next = k;
        break;
      }
    }
    const [lo, hi] = WEATHER_TIMING.durationHours;
    this.from = instant ? next : this.kind;
    this.kind = next;
    this.since = elapsed;
    this.until = elapsed + lo + Math.random() * (hi - lo);
    if (!instant) this.onChange?.(next);
  }

  /** Advances to the clock's elapsed hours; `day` and `hour` are the calendar now. */
  update(elapsed: number, day: number, hour: number) {
    if (!this.started) this.restore(undefined, elapsed, day);
    const season = seasonOf(day);
    // A new season's weather takes over as soon as the season turns.
    if (elapsed >= this.until || !(this.kind in SEASONS[season].weather)) this.pick(elapsed, day);

    const t = smooth(0, WEATHER_TIMING.fadeHours, elapsed - this.since);
    const a = paramsOf(this.from, hour, elapsed);
    const b = paramsOf(this.kind, hour, elapsed);
    for (const k of Object.keys(this.now) as (keyof WeatherParams)[]) this.now[k] = a[k] + (b[k] - a[k]) * t;

    // Snow builds up while it falls and melts outside winter; rain wets things and they dry after.
    let dt = Math.max(0, elapsed - this.last);
    this.last = elapsed;
    const winter = season === 'Winter';
    while (dt > 0) {
      const step = Math.min(dt, 0.25);
      dt -= step;
      this.snow += this.now.snow * GROUND.snowBuild * step;
      if (!winter) this.snow -= (GROUND.snowMelt + this.now.rain * GROUND.rainMelt) * step;
      this.snow = clamp01(this.snow);
      const target = this.now.rain;
      this.wet =
        this.wet < target ? Math.min(target, this.wet + GROUND.wetRate * step) : Math.max(target, this.wet - GROUND.dryRate * step);
    }

    // Winter keeps a patchy cover between snowfalls; it fades in and out with the season's blend.
    const m = seasonMoment(day, hour);
    const winterness = m.season === 'Winter' ? m.blend : m.from === 'Winter' ? 1 - m.blend : 0;
    this.snowCover = Math.max(this.snow, GROUND.winterCover * winterness);
  }
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}
