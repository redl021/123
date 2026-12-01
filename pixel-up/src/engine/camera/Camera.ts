import { Vector2 } from '../math/Vector2';

export interface CameraBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface CameraViewportBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export class Camera {
  public readonly position = new Vector2(0, 0);
  public zoom = 1;
  public targetZoom = 1;
  public minZoom = 0.5;
  public maxZoom = 2.5;
  public zoomSpeed = 12;
  public followSpeed = 8;

  /**
   * Vertical foreshortening factor for tilted top-down perspective (1 = flat 2D, 0.82 = tactical 2.5D tilt).
   */
  public tiltY = 1;

  /**
   * Optional velocity look-ahead factor in seconds.
   */
  public lookAheadTime = 0.14;

  private viewportWidth = 1280;
  private viewportHeight = 720;
  private worldBounds: CameraBounds | null = null;
  private followTarget: { position: Vector2; velocity?: Vector2 } | null = null;

  private shakeTrauma = 0;
  private shakeTime = 0;
  private readonly shakeOffset = new Vector2(0, 0);
  public maxShakeOffset = 18;
  public shakeDecay = 2.4;

  public setViewportSize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.clampToBounds();
  }

  public getViewportSize(): { width: number; height: number } {
    return { width: this.viewportWidth, height: this.viewportHeight };
  }

  public setWorldBounds(bounds: CameraBounds | null): void {
    this.worldBounds = bounds;
    this.clampToBounds();
  }

  public getWorldBounds(): CameraBounds | null {
    return this.worldBounds;
  }

  public setZoom(zoom: number): void {
    const clamped = Math.max(this.minZoom, Math.min(this.maxZoom, zoom));
    this.zoom = clamped;
    this.targetZoom = clamped;
    this.clampToBounds();
  }

  public setTargetZoom(zoom: number): void {
    this.targetZoom = Math.max(this.minZoom, Math.min(this.maxZoom, zoom));
  }

  public zoomBy(delta: number): void {
    this.setTargetZoom(this.targetZoom + delta);
  }

  public setTiltY(tilt: number): void {
    this.tiltY = Math.max(0.65, Math.min(1, tilt));
    this.clampToBounds();
  }

  public setFollowTarget(target: { position: Vector2; velocity?: Vector2 } | null): void {
    this.followTarget = target;
  }

  public snapTo(x: number, y: number): void {
    this.position.set(x, y);
    this.clampToBounds();
  }

  public addTrauma(amount: number): void {
    this.shakeTrauma = Math.max(0, Math.min(1, this.shakeTrauma + amount));
  }

  public getShakeOffset(): Vector2 {
    return this.shakeOffset.clone();
  }

  public update(dt: number): void {
    if (this.followTarget) {
      const targetX =
        this.followTarget.position.x +
        (this.followTarget.velocity ? this.followTarget.velocity.x * this.lookAheadTime : 0);
      const targetY =
        this.followTarget.position.y +
        (this.followTarget.velocity ? this.followTarget.velocity.y * this.lookAheadTime : 0);

      const t = 1 - Math.exp(-this.followSpeed * dt);
      const next = Vector2.lerp(this.position, { x: targetX, y: targetY }, t);
      this.position.copy(next);
    }

    if (Math.abs(this.targetZoom - this.zoom) > 1e-4) {
      const zt = 1 - Math.exp(-this.zoomSpeed * dt);
      this.zoom = this.zoom + (this.targetZoom - this.zoom) * zt;
    } else {
      this.zoom = this.targetZoom;
    }

    this.clampToBounds();

    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - this.shakeDecay * dt);
      if (this.shakeTrauma > 0) {
        this.shakeTime += dt * 42;
        const intensity = this.shakeTrauma * this.shakeTrauma;
        this.shakeOffset.set(
          Math.sin(this.shakeTime * 1.37) * this.maxShakeOffset * intensity,
          Math.cos(this.shakeTime * 1.91) * this.maxShakeOffset * intensity,
        );
      } else {
        this.shakeOffset.set(0, 0);
      }
    } else {
      this.shakeOffset.set(0, 0);
    }
  }

  public worldToScreenXY(worldX: number, worldY: number, out: { x: number; y: number }): void {
    const effX = this.position.x + this.shakeOffset.x;
    const effY = this.position.y + this.shakeOffset.y;
    out.x = (worldX - effX) * this.zoom + this.viewportWidth * 0.5;
    out.y = (worldY - effY) * this.zoom * this.tiltY + this.viewportHeight * 0.5;
  }

  public worldToScreen(worldX: number, worldY: number): Vector2 {
    const effX = this.position.x + this.shakeOffset.x;
    const effY = this.position.y + this.shakeOffset.y;
    const sx = (worldX - effX) * this.zoom + this.viewportWidth * 0.5;
    const sy = (worldY - effY) * this.zoom * this.tiltY + this.viewportHeight * 0.5;
    return new Vector2(sx, sy);
  }

  public screenToWorld(screenX: number, screenY: number): Vector2 {
    const effX = this.position.x + this.shakeOffset.x;
    const effY = this.position.y + this.shakeOffset.y;
    const wx = (screenX - this.viewportWidth * 0.5) / this.zoom + effX;
    const wy = (screenY - this.viewportHeight * 0.5) / (this.zoom * this.tiltY) + effY;
    return new Vector2(wx, wy);
  }

  public getVisibleWorldBounds(): CameraViewportBounds {
    const halfW = (this.viewportWidth * 0.5) / this.zoom;
    const halfH = (this.viewportHeight * 0.5) / (this.zoom * this.tiltY);
    return {
      left: this.position.x - halfW,
      top: this.position.y - halfH,
      right: this.position.x + halfW,
      bottom: this.position.y + halfH,
      width: halfW * 2,
      height: halfH * 2,
    };
  }

  public isRectVisible(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    margin = 48,
  ): boolean {
    const halfW = (this.viewportWidth * 0.5) / this.zoom;
    const halfH = (this.viewportHeight * 0.5) / (this.zoom * this.tiltY);
    return !(
      maxX < this.position.x - halfW - margin ||
      minX > this.position.x + halfW + margin ||
      maxY < this.position.y - halfH - margin ||
      minY > this.position.y + halfH + margin
    );
  }

  public applyTransform(ctx: CanvasRenderingContext2D): void {
    const effX = this.position.x + this.shakeOffset.x;
    const effY = this.position.y + this.shakeOffset.y;
    ctx.translate(this.viewportWidth * 0.5, this.viewportHeight * 0.5);
    ctx.scale(this.zoom, this.zoom * this.tiltY);
    ctx.translate(-effX, -effY);
  }

  private clampToBounds(): void {
    if (!this.worldBounds) return;
    const halfW = (this.viewportWidth * 0.5) / this.zoom;
    const halfH = (this.viewportHeight * 0.5) / (this.zoom * this.tiltY);

    const minCamX = this.worldBounds.minX + halfW;
    const maxCamX = this.worldBounds.maxX - halfW;
    if (minCamX > maxCamX) {
      this.position.x = (this.worldBounds.minX + this.worldBounds.maxX) * 0.5;
    } else {
      this.position.x = Math.max(minCamX, Math.min(maxCamX, this.position.x));
    }

    const minCamY = this.worldBounds.minY + halfH;
    const maxCamY = this.worldBounds.maxY - halfH;
    if (minCamY > maxCamY) {
      this.position.y = (this.worldBounds.minY + this.worldBounds.maxY) * 0.5;
    } else {
      this.position.y = Math.max(minCamY, Math.min(maxCamY, this.position.y));
    }
  }
}
