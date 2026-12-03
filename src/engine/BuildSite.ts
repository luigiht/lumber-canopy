import type { BuildState } from '@/game/store';
import type { StagedBuild } from '@/world/staged';

/**
 * One building site (the cabin's, the greenhouse's): pays for each stage when work on it begins,
 * starts the build when the player first stands at the work spot with the materials, and reports
 * progress to the UI. Being at the work spot is what builds.
 */
export class BuildSite {
  /** The player is walking to the site to build. */
  heading = false;
  /** Highest stage whose materials have been paid (-1 = none). */
  paidStage = -1;
  /** Open for building: the cabin always is; the greenhouse once its project is started at the workbench. */
  open = true;
  private payRetryAt = 0;
  private emitAt = 0;
  private lastKey = '';
  private here = false;
  private waiting = false;

  constructor(
    readonly build: StagedBuild,
    readonly spot: { x: number; z: number },
    private readonly events: {
      /** Pay for a stage's materials. Return true if the player had them (and they were used). */
      pay?: (stageIndex: number) => boolean;
      report?: (state: BuildState) => void;
      /** Work on the first stage has just begun. */
      onStart?: () => void;
    },
  ) {}

  /**
   * `here`: the player is standing at the work spot, free to work. Returns whether work goes on this
   * frame (pass it to the build's own update).
   */
  update(time: number, here: boolean, walking: boolean) {
    const b = this.build;
    here = here && this.open;
    // Each stage's materials are used when work on it begins.
    const unpaid = b.phase !== 'done' && this.paidStage < b.stageIndex;
    if (unpaid && here && time >= this.payRetryAt) {
      this.payRetryAt = time + 0.5;
      if (this.events.pay?.(b.stageIndex)) this.paidStage = b.stageIndex;
    }
    const waiting = b.phase !== 'done' && this.paidStage < b.stageIndex;
    if (b.phase === 'plot' && here && !waiting) {
      b.start();
      this.events.onStart?.();
    }
    // "Heading to build" ends once they arrive or stop somewhere else.
    if (here || !walking) this.heading = false;
    this.here = here;
    this.waiting = waiting;
    return b.phase === 'building' && here && !waiting;
  }

  /** Reports again on the next frame, even if nothing changed (after a saved build is restored). */
  resync() {
    this.lastKey = '';
    this.emitAt = 0;
  }

  /** Tells the UI where the build stands, a few times a second and only when something changed. */
  report(time: number) {
    if (time < this.emitAt) return;
    this.emitAt = time + 0.1;
    const b = this.build;
    const state: BuildState = {
      phase: b.phase,
      stageName: b.stage.name,
      stageNumber: Math.min(b.stageIndex + 1, b.stages.length),
      stageCount: b.stages.length,
      progress: b.progress,
      paused: b.phase === 'building' && !this.here,
      heading: this.heading,
      waiting: this.waiting && this.here,
      stagePaid: this.paidStage >= b.stageIndex,
      onSite: this.here,
    };
    const key = JSON.stringify(state);
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.events.report?.(state);
    }
  }
}
