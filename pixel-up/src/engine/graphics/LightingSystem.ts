import { Camera } from '../camera/Camera';
import { LightSourceComponent, TransformComponent } from '../ecs/Component';
import { EntityManager } from '../ecs/EntityManager';
import { Renderer } from '../renderer/Renderer';

export interface DynamicConeLight {
  x: number;
  y: number;
  radius: number;
  angle: number;
  spread: number;
  color: string;
  intensity: number;
}

/**
 * Optimized half-resolution LightingSystem with cached radial gradient sprites
 * and directional spotlight / flashlight cones.
 */
export class LightingSystem {
  public enabled = true;
  public ambientDarkness = 0.52;
  public fogDensity = 0.12;
  public lightmapScale = 0.5;
  public lightningFlash = 0;

  private lightCanvas: HTMLCanvasElement | null = null;
  private lightCtx: CanvasRenderingContext2D | null = null;
  private cachedRadialMask: HTMLCanvasElement | null = null;
  private readonly screenScratch = { x: 0, y: 0 };
  private elapsed = 0;

  public setLightmapScale(scale: number): void {
    this.lightmapScale = Math.max(0.2, Math.min(1, scale));
  }

  public update(dt: number): void {
    this.elapsed += dt;
  }

  private ensureRadialMask(): HTMLCanvasElement | null {
    if (this.cachedRadialMask) return this.cachedRadialMask;
    if (typeof document === 'undefined') return null;

    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, half * 0.08, half, half, half);
    grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.48)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    this.cachedRadialMask = c;
    return c;
  }

  public render(
    renderer: Renderer,
    camera: Camera,
    entities: EntityManager,
    extraCones: readonly DynamicConeLight[] = [],
  ): void {
    if (!this.enabled) return;
    if (typeof document === 'undefined') return;

    const { width, height } = renderer.getViewportSize();
    const targetCtx = renderer.getContext();

    const scale = this.lightmapScale;
    const lw = Math.max(1, Math.floor(width * scale));
    const lh = Math.max(1, Math.floor(height * scale));

    if (!this.lightCanvas) {
      this.lightCanvas = document.createElement('canvas');
      this.lightCtx = this.lightCanvas.getContext('2d');
    }
    if (!this.lightCanvas || !this.lightCtx) return;

    if (this.lightCanvas.width !== lw || this.lightCanvas.height !== lh) {
      this.lightCanvas.width = lw;
      this.lightCanvas.height = lh;
    }

    const lctx = this.lightCtx;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, lw, lh);

    // 1. Fill ambient darkness at half resolution (dimmed briefly by lightning flashes)
    const effectiveDarkness = Math.max(0.06, this.ambientDarkness * (1 - this.lightningFlash * 0.78));
    lctx.fillStyle = `rgba(6, 10, 9, ${effectiveDarkness.toFixed(3)})`;
    lctx.fillRect(0, 0, lw, lh);

    const radialMask = this.ensureRadialMask();

    // 2. Carve out soft dynamic point & cone lights
    const lights = entities.queryByComponents('Transform', 'LightSource');
    lctx.save();
    lctx.globalCompositeOperation = 'destination-out';

    for (let i = 0; i < lights.length; i++) {
      const ent = lights[i];
      const t = ent.getComponent<TransformComponent>('Transform');
      const light = ent.getComponent<LightSourceComponent>('LightSource');
      if (!t || !light || !light.enabled) continue;

      camera.worldToScreenXY(t.position.x, t.position.y, this.screenScratch);
      const sx = this.screenScratch.x * scale;
      const sy = this.screenScratch.y * scale;
      const flicker =
        light.flickerAmplitude > 0
          ? Math.sin(this.elapsed * 9 + i * 2.1) * light.flickerAmplitude
          : 0;
      const radiusPx = Math.max(4, (light.radius + flicker) * camera.zoom * scale);

      if (
        sx + radiusPx < 0 ||
        sx - radiusPx > lw ||
        sy + radiusPx < 0 ||
        sy - radiusPx > lh
      ) {
        continue;
      }

      if (light.coneAngle !== null) {
        this.carveConeLight(lctx, sx, sy, radiusPx, light.coneAngle, light.coneSpread, light.intensity);
      } else if (radialMask) {
        lctx.globalAlpha = Math.max(0, Math.min(1, light.intensity));
        lctx.drawImage(radialMask, sx - radiusPx, sy - radiusPx, radiusPx * 2, radiusPx * 2);
      }
    }

    // Extra dynamic cone lights (e.g., player weapon flashlight)
    for (let i = 0; i < extraCones.length; i++) {
      const cone = extraCones[i];
      camera.worldToScreenXY(cone.x, cone.y, this.screenScratch);
      const sx = this.screenScratch.x * scale;
      const sy = this.screenScratch.y * scale;
      const radiusPx = Math.max(8, cone.radius * camera.zoom * scale);
      if (
        sx + radiusPx < 0 ||
        sx - radiusPx > lw ||
        sy + radiusPx < 0 ||
        sy - radiusPx > lh
      ) {
        continue;
      }
      this.carveConeLight(lctx, sx, sy, radiusPx, cone.angle, cone.spread, cone.intensity);
    }

    lctx.restore();

    // 3. Upscale half-res lightmap onto main viewport
    renderer.beginScreen();
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.drawImage(this.lightCanvas, 0, 0, width, height);

    // 4. Additive tint glow & flashlight cone beams
    targetCtx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < lights.length; i++) {
      const ent = lights[i];
      const t = ent.getComponent<TransformComponent>('Transform');
      const light = ent.getComponent<LightSourceComponent>('LightSource');
      if (!t || !light || !light.enabled) continue;

      camera.worldToScreenXY(t.position.x, t.position.y, this.screenScratch);
      const sx = this.screenScratch.x;
      const sy = this.screenScratch.y;
      const radiusPx = light.radius * camera.zoom * 0.65;
      if (
        sx + radiusPx < 0 ||
        sx - radiusPx > width ||
        sy + radiusPx < 0 ||
        sy - radiusPx > height
      ) {
        continue;
      }

      if (light.coneAngle !== null) {
        this.drawAdditiveCone(
          targetCtx,
          sx,
          sy,
          light.radius * camera.zoom,
          light.coneAngle,
          light.coneSpread,
          light.color,
        );
      } else {
        targetCtx.fillStyle = light.color;
        targetCtx.globalAlpha = 0.55;
        targetCtx.beginPath();
        targetCtx.arc(sx, sy, radiusPx * 0.62, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }

    for (let i = 0; i < extraCones.length; i++) {
      const cone = extraCones[i];
      camera.worldToScreenXY(cone.x, cone.y, this.screenScratch);
      this.drawAdditiveCone(
        targetCtx,
        this.screenScratch.x,
        this.screenScratch.y,
        cone.radius * camera.zoom,
        cone.angle,
        cone.spread,
        cone.color,
      );
    }

    targetCtx.restore();
    renderer.endScreen();
  }

  private carveConeLight(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    radiusPx: number,
    angle: number,
    spread: number,
    intensity: number,
  ): void {
    const halfSpread = spread * 0.5;
    const grad = ctx.createRadialGradient(sx, sy, radiusPx * 0.05, sx, sy, radiusPx);
    grad.addColorStop(0, `rgba(0, 0, 0, ${Math.min(1, intensity)})`);
    grad.addColorStop(0.68, `rgba(0, 0, 0, ${Math.min(1, intensity * 0.72)})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, radiusPx, angle - halfSpread, angle + halfSpread);
    ctx.closePath();
    ctx.fill();
  }

  private drawAdditiveCone(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    radiusPx: number,
    angle: number,
    spread: number,
    color: string,
  ): void {
    const halfSpread = spread * 0.5;
    const grad = ctx.createRadialGradient(sx, sy, 4, sx, sy, radiusPx);
    grad.addColorStop(0, color);
    const midColor = color.startsWith('rgba(')
      ? color.replace(/[\d.]+\)$/, '0.07)')
      : color.startsWith('rgb(')
        ? color.replace(/^rgb\(/, 'rgba(').replace(/\)$/, ', 0.07)')
        : 'rgba(255, 240, 200, 0.07)';
    grad.addColorStop(0.65, midColor);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, radiusPx, angle - halfSpread, angle + halfSpread);
    ctx.closePath();
    ctx.fill();
  }
}
