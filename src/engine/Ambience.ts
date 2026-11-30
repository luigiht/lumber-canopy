/**
 * Weather sounds, synthesised with the Web Audio API (the game ships no sound files): rain (a
 * drumming patter on the roof when you're inside), wind, distant thunder, and the hush of snowfall,
 * which muffles everything. Audio can only start after the player interacts with the page, so the
 * context is created on the first click or key press.
 */

export interface AmbienceParams {
  rain: number;
  wind: number;
  snow: number;
  inside: boolean;
}

const RAMP = 1.2;

export class Ambience {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private muffle!: BiquadFilterNode;
  private rainGain!: GainNode;
  private rainTone!: BiquadFilterNode;
  private roofGain!: GainNode;
  private windGain!: GainNode;
  private windTone!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private brown!: AudioBuffer;
  private volume = 0.7;
  private readonly unlock = () => this.start();

  constructor() {
    window.addEventListener('pointerdown', this.unlock);
    window.addEventListener('keydown', this.unlock);
  }

  /** 0..1; 0 mutes. */
  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.1);
  }

  private start() {
    window.removeEventListener('pointerdown', this.unlock);
    window.removeEventListener('keydown', this.unlock);
    if (this.ctx) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.noise = this.makeNoise(ctx, false);
    this.brown = this.makeNoise(ctx, true);

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 12000;
    this.muffle.connect(this.master).connect(ctx.destination);

    // Rain: a hiss of white noise, softened.
    this.rainTone = ctx.createBiquadFilter();
    this.rainTone.type = 'lowpass';
    this.rainTone.frequency.value = 6000;
    const rainHigh = ctx.createBiquadFilter();
    rainHigh.type = 'highpass';
    rainHigh.frequency.value = 500;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    this.loop(this.noise).connect(rainHigh).connect(this.rainTone).connect(this.rainGain).connect(this.muffle);

    // Rain on the roof: a lower, drumming band that swells when you're inside.
    const roofBand = ctx.createBiquadFilter();
    roofBand.type = 'bandpass';
    roofBand.frequency.value = 700;
    roofBand.Q.value = 0.8;
    this.roofGain = ctx.createGain();
    this.roofGain.gain.value = 0;
    const patter = ctx.createGain();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 7.3;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.35;
    lfo.connect(lfoDepth).connect(patter.gain);
    patter.gain.value = 0.65;
    lfo.start();
    this.loop(this.brown).connect(roofBand).connect(patter).connect(this.roofGain).connect(this.muffle);

    // Wind: low rumbling noise whose pitch wanders.
    this.windTone = ctx.createBiquadFilter();
    this.windTone.type = 'bandpass';
    this.windTone.frequency.value = 400;
    this.windTone.Q.value = 0.7;
    const sweep = ctx.createOscillator();
    sweep.frequency.value = 0.09;
    const sweepDepth = ctx.createGain();
    sweepDepth.gain.value = 220;
    sweep.connect(sweepDepth).connect(this.windTone.frequency);
    sweep.start();
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.loop(this.brown).connect(this.windTone).connect(this.windGain).connect(this.muffle);
  }

  private makeNoise(ctx: AudioContext, brown: boolean) {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  private loop(buffer: AudioBuffer) {
    const src = this.ctx!.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = Math.random();
    src.start(0, Math.random() * buffer.duration);
    return src;
  }

  /** Crossfades the layers to the weather now. */
  update(p: AmbienceParams) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const inside = p.inside;
    this.rainGain.gain.setTargetAtTime(p.rain * (inside ? 0.12 : 0.32), now, RAMP);
    this.rainTone.frequency.setTargetAtTime(inside ? 1600 : 6000, now, 0.4);
    this.roofGain.gain.setTargetAtTime(p.rain * (inside ? 0.9 : 0.25), now, RAMP);
    this.windGain.gain.setTargetAtTime((0.04 + p.wind * 0.4) * (inside ? 0.35 : 1) * (1 - p.snow * 0.5), now, RAMP);
    // Snowfall hushes the valley.
    this.muffle.frequency.setTargetAtTime(12000 - p.snow * 10500, now, RAMP);
  }

  /** A roll of distant thunder. */
  thunder(inside: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.brown;
    src.playbackRate.value = 0.5 + Math.random() * 0.2;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = inside ? 140 : 220;
    const g = ctx.createGain();
    const peak = (inside ? 0.7 : 1) * (0.7 + Math.random() * 0.5);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.25);
    g.gain.setTargetAtTime(peak * 0.6, now + 0.5, 0.4);
    g.gain.setTargetAtTime(0, now + 1.4, 0.9);
    src.connect(lp).connect(g).connect(this.muffle);
    src.start(now, Math.random());
    src.stop(now + 6);
  }

  dispose() {
    window.removeEventListener('pointerdown', this.unlock);
    window.removeEventListener('keydown', this.unlock);
    void this.ctx?.close();
    this.ctx = null;
  }
}
