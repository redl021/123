import { Time } from './Time';

export interface GameLoopCallbacks {
  onFixedUpdate: (fixedDt: number) => void;
  onUpdate?: (dt: number) => void;
  onRender: (alpha: number) => void;
}

export class GameLoop {
  private readonly time: Time;
  private readonly callbacks: GameLoopCallbacks;
  private readonly maxSubSteps: number;

  private rafId: number | null = null;
  private running = false;
  private lastTimestampMs: number | null = null;

  constructor(
    time: Time,
    callbacks: GameLoopCallbacks,
    maxSubSteps = 5,
  ) {
    this.time = time;
    this.callbacks = callbacks;
    this.maxSubSteps = Math.max(1, maxSubSteps);
  }

  public isRunning(): boolean {
    return this.running;
  }

  public isPaused(): boolean {
    return this.time.paused;
  }

  public getTime(): Time {
    return this.time;
  }

  public getFixedDeltaTime(): number {
    return this.time.fixedDeltaTime;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestampMs = null;
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTimestampMs = null;
  }

  public pause(): void {
    this.time.setPaused(true);
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resume(): void {
    this.time.setPaused(false);
    // Reset timestamp reference so resuming doesn't jump elapsed time
    this.lastTimestampMs = null;
    if (this.running && this.rafId === null && typeof requestAnimationFrame !== 'undefined') {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (timestampMs: number): void => {
    if (!this.running) return;
    this.rafId = null;

    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = timestampMs;
    }

    const rawDeltaSeconds = (timestampMs - this.lastTimestampMs) / 1000;
    this.lastTimestampMs = timestampMs;

    this.stepFrame(rawDeltaSeconds);

    if (this.running && !this.time.paused) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  /**
   * Executes one full loop iteration (fixed physics steps + variable update + render).
   * Public so deterministic tests or manual stepping can invoke it directly.
   */
  public stepFrame(rawDeltaSeconds: number): void {
    this.time.advanceFrame(rawDeltaSeconds);

    if (!this.time.paused) {
      let subSteps = 0;
      while (this.time.shouldStepFixed() && subSteps < this.maxSubSteps) {
        this.callbacks.onFixedUpdate(this.time.fixedDeltaTime);
        this.time.consumeFixedStep();
        subSteps += 1;
      }

      if (subSteps >= this.maxSubSteps && this.time.shouldStepFixed()) {
        this.time.dropExcessAccumulator();
      }

      this.callbacks.onUpdate?.(this.time.deltaTime);
    }

    const alpha = this.time.updateInterpolationAlpha();
    this.callbacks.onRender(alpha);
  }
}
