import { Camera } from '../camera/Camera';
import { Renderer } from '../renderer/Renderer';

export type WeatherMode = 'rain' | 'storm' | 'fog' | 'dust' | 'snow' | 'clear';

interface WeatherDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  alpha: number;
}

interface FogWisp {
  x: number;
  y: number;
  radius: number;
  vx: number;
  alpha: number;
}

/**
 * Zero-GC fixed-pool atmospheric weather layer supporting batched rain streaks,
 * blowing snowfall, thunderstorm lightning flashes, wind vectors, and drifting volumetric fog wisps.
 */
export class WeatherSystem {
  public enabled = true;
  public mode: WeatherMode = 'storm';
  public densityMultiplier = 1.0;
  public lightningFlash = 0;
  public windX = -110;
  public windY = 24;
  public onThunderStrike?: () => void;

  private readonly drops: WeatherDrop[];
  private readonly fogWisps: FogWisp[];
  private initialized = false;
  private lightningCooldown = 5.5;

  constructor(count = 130) {
    const safeCount = Math.max(16, count);
    this.drops = new Array<WeatherDrop>(safeCount);
    for (let i = 0; i < safeCount; i++) {
      this.drops[i] = {
        x: 0,
        y: 0,
        vx: -95,
        vy: 420,
        length: 12,
        alpha: 0.2,
      };
    }

    this.fogWisps = new Array<FogWisp>(16);
    for (let i = 0; i < this.fogWisps.length; i++) {
      this.fogWisps[i] = {
        x: 0,
        y: 0,
        radius: 120,
        vx: -14,
        alpha: 0.08,
      };
    }
  }

  public getDropCount(): number {
    return this.drops.length;
  }

  public setWind(windX: number, windY: number): void {
    this.windX = windX;
    this.windY = windY;
  }

  public setMode(mode: WeatherMode): void {
    if (this.mode !== mode) {
      this.mode = mode;
      this.initialized = false;
      if (mode !== 'storm') {
        this.lightningFlash = 0;
      }
    }
  }

  public triggerLightning(): void {
    this.lightningFlash = 1.0;
    this.onThunderStrike?.();
  }

  public update(dt: number, camera: Camera): void {
    if (!this.enabled || this.mode === 'clear') {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.5);
      return;
    }

    const view = camera.getVisibleWorldBounds();

    if (!this.initialized) {
      this.initialized = true;
      for (let i = 0; i < this.drops.length; i++) {
        this.resetDrop(this.drops[i], view, true);
      }
      for (let i = 0; i < this.fogWisps.length; i++) {
        this.resetFogWisp(this.fogWisps[i], view, true);
      }
    }

    const activeCount = Math.max(
      8,
      Math.floor(this.drops.length * Math.max(0.2, Math.min(1, this.densityMultiplier))),
    );

    for (let i = 0; i < activeCount; i++) {
      const d = this.drops[i];
      d.x += (d.vx + this.windX * 0.55) * dt;
      d.y += (d.vy + this.windY * 0.25) * dt;

      if (
        d.y > view.bottom + 36 ||
        d.x < view.left - 64 ||
        d.x > view.right + 64
      ) {
        this.resetDrop(d, view, false);
      }
    }

    if (this.mode === 'fog' || this.mode === 'storm' || this.mode === 'snow') {
      for (let i = 0; i < this.fogWisps.length; i++) {
        const w = this.fogWisps[i];
        w.x += (w.vx + this.windX * 0.14) * dt;
        if (w.x + w.radius < view.left - 120) {
          this.resetFogWisp(w, view, false);
        } else if (w.x - w.radius > view.right + 120) {
          w.x = view.left - w.radius - Math.random() * 80;
        }
      }
    }

    // Thunderstorm lightning cycle
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
    }
    if (this.mode === 'storm') {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 8 + Math.random() * 11;
        this.triggerLightning();
      }
    }
  }

  public render(renderer: Renderer): void {
    if (!this.enabled || !this.initialized || this.mode === 'clear') return;
    const ctx = renderer.getContext();
    const activeCount = Math.max(
      8,
      Math.floor(this.drops.length * Math.max(0.2, Math.min(1, this.densityMultiplier))),
    );

    ctx.save();

    if (this.mode === 'rain' || this.mode === 'storm') {
      const streakMul = this.mode === 'storm' ? 0.036 : 0.028;
      ctx.lineWidth = this.mode === 'storm' ? 1.25 : 1;

      ctx.strokeStyle = this.mode === 'storm' ? 'rgba(176, 214, 224, 0.28)' : 'rgba(168, 206, 214, 0.2)';
      ctx.beginPath();
      for (let i = 0; i < activeCount; i += 2) {
        const d = this.drops[i];
        const dvx = d.vx + this.windX * 0.55;
        const dvy = d.vy + this.windY * 0.25;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + dvx * streakMul, d.y + dvy * streakMul);
      }
      ctx.stroke();

      ctx.strokeStyle = this.mode === 'storm' ? 'rgba(160, 198, 210, 0.16)' : 'rgba(155, 195, 205, 0.11)';
      ctx.beginPath();
      for (let i = 1; i < activeCount; i += 2) {
        const d = this.drops[i];
        const dvx = d.vx + this.windX * 0.55;
        const dvy = d.vy + this.windY * 0.25;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + dvx * streakMul, d.y + dvy * streakMul);
      }
      ctx.stroke();
    } else if (this.mode === 'snow') {
      ctx.fillStyle = 'rgba(222, 240, 248, 0.55)';
      for (let i = 0; i < activeCount; i++) {
        const d = this.drops[i];
        const sz = i % 3 === 0 ? 3 : 2;
        ctx.fillRect(d.x, d.y, sz, sz);
      }
    } else if (this.mode === 'dust') {
      ctx.fillStyle = 'rgba(210, 218, 208, 0.24)';
      for (let i = 0; i < activeCount; i++) {
        const d = this.drops[i];
        ctx.fillRect(d.x, d.y, 2, 2);
      }
    }

    // Volumetric fog wisps (batched circles)
    if (this.mode === 'fog' || this.mode === 'storm' || this.mode === 'snow') {
      const fogAlphaMul = this.mode === 'fog' ? 1.85 : this.mode === 'snow' ? 0.55 : 0.75;
      ctx.fillStyle = this.mode === 'snow' ? 'rgba(182, 206, 216, 1)' : 'rgba(148, 172, 165, 1)';
      for (let i = 0; i < this.fogWisps.length; i++) {
        const w = this.fogWisps[i];
        ctx.globalAlpha = Math.min(0.24, w.alpha * fogAlphaMul);
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private resetDrop(
    drop: WeatherDrop,
    view: { left: number; top: number; width: number; height: number },
    randomY: boolean,
  ): void {
    drop.x = view.left + Math.random() * (view.width + 200) - 80;
    drop.y = randomY
      ? view.top + Math.random() * view.height
      : view.top - Math.random() * 48;

    if (this.mode === 'rain' || this.mode === 'storm') {
      const speedScale = (this.mode === 'storm' ? 1.18 : 0.9) + Math.random() * 0.35;
      drop.vx = (this.mode === 'storm' ? -55 : -25) * speedScale;
      drop.vy = 445 * speedScale;
      drop.length = 12 + Math.random() * 7;
      drop.alpha = 0.14 + Math.random() * 0.16;
    } else if (this.mode === 'snow') {
      drop.vx = -22 + Math.random() * 44;
      drop.vy = 56 + Math.random() * 48;
      drop.length = 3;
      drop.alpha = 0.4 + Math.random() * 0.35;
    } else {
      drop.vx = -18 - Math.random() * 22;
      drop.vy = 14 + Math.random() * 18;
      drop.length = 2;
      drop.alpha = 0.16 + Math.random() * 0.16;
    }
  }

  private resetFogWisp(
    wisp: FogWisp,
    view: { left: number; top: number; width: number; height: number },
    randomX: boolean,
  ): void {
    wisp.radius = 95 + Math.random() * 110;
    wisp.x = randomX
      ? view.left + Math.random() * view.width
      : view.left + view.width + wisp.radius + Math.random() * 100;
    wisp.y = view.top + Math.random() * view.height;
    wisp.vx = -18 - Math.random() * 22;
    wisp.alpha = 0.05 + Math.random() * 0.06;
  }
}
