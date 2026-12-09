/**
 * Render quality by device. Phones push the same post-processing chain as desktops through far
 * weaker GPUs and denser screens, so they get a lower pixel ratio, lighter MSAA and a smaller shadow
 * map, and the resolution backs off further if frames still run long.
 */
export interface Quality {
  tier: 'desktop' | 'mobile' | 'low';
  /** Starting (and highest) pixel ratio. */
  maxPixelRatio: number;
  /** The adaptive resolution never drops below this. */
  minPixelRatio: number;
  /** MSAA samples on the scene render target. */
  samples: number;
  shadowMapSize: number;
}

export function detectQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const dpr = window.devicePixelRatio || 1;
  const mobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent) || window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  if (!mobile) return { tier: 'desktop', maxPixelRatio: Math.min(dpr, 2), minPixelRatio: 1, samples: 4, shadowMapSize: 2048 };
  // deviceMemory is Chrome-only (and capped at 8); hardwareConcurrency is everywhere.
  const low = (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4;
  if (low) return { tier: 'low', maxPixelRatio: Math.min(dpr, 1), minPixelRatio: 0.75, samples: 0, shadowMapSize: 1024 };
  return { tier: 'mobile', maxPixelRatio: Math.min(dpr, 1.5), minPixelRatio: 0.75, samples: 2, shadowMapSize: 1024 };
}

/**
 * Watches frame times and steps the pixel ratio down while the average stays under ~45 fps. It
 * only ever steps down, so it can't oscillate; the floor keeps the picture readable.
 */
export class AdaptiveResolution {
  private elapsed = 0;
  private frames = 0;
  /** Skip the first seconds: shaders compile and the world builds then. */
  private warmup = 4;

  constructor(
    public ratio: number,
    private readonly min: number,
    private readonly apply: (ratio: number) => void,
  ) {}

  /** Call once per frame with the unclamped frame time in seconds. */
  frame(dt: number) {
    if (this.ratio <= this.min) return;
    // A long gap is a backgrounded tab or a one-off hitch, not the steady frame rate.
    if (dt > 0.25) return this.restart();
    if (this.warmup > 0) {
      this.warmup -= dt;
      return;
    }
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < 2) return;
    const avg = this.elapsed / this.frames;
    this.restart();
    if (avg > 1 / 45) {
      this.ratio = Math.max(this.min, Math.round((this.ratio - 0.25) * 100) / 100);
      this.apply(this.ratio);
      // Let the new size settle before judging it.
      this.warmup = 1;
    }
  }

  private restart() {
    this.elapsed = 0;
    this.frames = 0;
  }
}
