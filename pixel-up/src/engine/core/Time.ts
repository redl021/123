export interface TimeConfig {
  fixedDeltaTime?: number;
  maxDeltaTime?: number;
  timeScale?: number;
}

export interface TimeSnapshot {
  fps: number;
  deltaTime: number;
  unscaledDeltaTime: number;
  fixedDeltaTime: number;
  elapsedTime: number;
  frameCount: number;
  fixedStepCount: number;
  timeScale: number;
  paused: boolean;
}

export class Time {
  public readonly fixedDeltaTime: number;
  public readonly maxDeltaTime: number;

  private _timeScale: number;
  private _deltaTime = 0;
  private _unscaledDeltaTime = 0;
  private _elapsedTime = 0;
  private _unscaledElapsedTime = 0;
  private _accumulator = 0;
  private _alpha = 0;
  private _frameCount = 0;
  private _fixedStepCount = 0;
  private _fps = 0;
  private _fpsFrames = 0;
  private _fpsWindowSeconds = 0;
  private _paused = false;

  constructor(config: TimeConfig = {}) {
    this.fixedDeltaTime = config.fixedDeltaTime ?? 1 / 60;
    this.maxDeltaTime = config.maxDeltaTime ?? 0.05;
    this._timeScale = config.timeScale ?? 1;
  }

  public get deltaTime(): number {
    return this._deltaTime;
  }

  public get unscaledDeltaTime(): number {
    return this._unscaledDeltaTime;
  }

  public get elapsedTime(): number {
    return this._elapsedTime;
  }

  public get unscaledElapsedTime(): number {
    return this._unscaledElapsedTime;
  }

  public get accumulator(): number {
    return this._accumulator;
  }

  public get alpha(): number {
    return this._alpha;
  }

  public get frameCount(): number {
    return this._frameCount;
  }

  public get fixedStepCount(): number {
    return this._fixedStepCount;
  }

  public get fps(): number {
    return this._fps;
  }

  public get timeScale(): number {
    return this._timeScale;
  }

  public set timeScale(value: number) {
    this._timeScale = Math.max(0, value);
  }

  public get paused(): boolean {
    return this._paused;
  }

  public setPaused(paused: boolean): void {
    this._paused = paused;
  }

  public reset(): void {
    this._deltaTime = 0;
    this._unscaledDeltaTime = 0;
    this._elapsedTime = 0;
    this._unscaledElapsedTime = 0;
    this._accumulator = 0;
    this._alpha = 0;
    this._frameCount = 0;
    this._fixedStepCount = 0;
    this._fps = 0;
    this._fpsFrames = 0;
    this._fpsWindowSeconds = 0;
  }

  /**
   * Advances frame timing from a raw delta in seconds.
   * Clamps huge spikes (e.g. tab switch) to maxDeltaTime so simulation remains stable.
   */
  public advanceFrame(rawDeltaSeconds: number): void {
    const safeRaw = Number.isFinite(rawDeltaSeconds) && rawDeltaSeconds > 0
      ? rawDeltaSeconds
      : 0;
    const clampedUnscaled = Math.min(safeRaw, this.maxDeltaTime);

    this._unscaledDeltaTime = clampedUnscaled;
    this._unscaledElapsedTime += clampedUnscaled;
    this._frameCount += 1;

    // Update FPS over a 0.25s rolling window for stable, readable telemetry
    this._fpsFrames += 1;
    this._fpsWindowSeconds += clampedUnscaled;
    if (this._fpsWindowSeconds >= 0.25) {
      this._fps = Math.round(this._fpsFrames / this._fpsWindowSeconds);
      this._fpsFrames = 0;
      this._fpsWindowSeconds = 0;
    } else if (this._fps === 0 && clampedUnscaled > 0) {
      this._fps = Math.round(1 / clampedUnscaled);
    }

    if (this._paused) {
      this._deltaTime = 0;
      return;
    }

    const scaled = clampedUnscaled * this._timeScale;
    this._deltaTime = scaled;
    this._elapsedTime += scaled;
    this._accumulator += scaled;
  }

  public shouldStepFixed(): boolean {
    return !this._paused && this._accumulator >= this.fixedDeltaTime - 1e-9;
  }

  public consumeFixedStep(): void {
    this._accumulator = Math.max(0, this._accumulator - this.fixedDeltaTime);
    this._fixedStepCount += 1;
  }

  public updateInterpolationAlpha(): number {
    this._alpha = this.fixedDeltaTime > 0
      ? Math.max(0, Math.min(1, this._accumulator / this.fixedDeltaTime))
      : 0;
    return this._alpha;
  }

  public dropExcessAccumulator(): void {
    if (this._accumulator > this.fixedDeltaTime) {
      this._accumulator %= this.fixedDeltaTime;
    }
  }

  public getSnapshot(): TimeSnapshot {
    return {
      fps: this._fps,
      deltaTime: this._deltaTime,
      unscaledDeltaTime: this._unscaledDeltaTime,
      fixedDeltaTime: this.fixedDeltaTime,
      elapsedTime: this._elapsedTime,
      frameCount: this._frameCount,
      fixedStepCount: this._fixedStepCount,
      timeScale: this._timeScale,
      paused: this._paused,
    };
  }
}
