import { Camera } from '../camera/Camera';
import { ColliderComponent, TransformComponent } from '../ecs/Component';
import { Entity } from '../ecs/Entity';
import { EntityManager } from '../ecs/EntityManager';
import { Renderer } from '../renderer/Renderer';

export interface OccluderRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Ray-cast Line-of-Sight Fog of War system.
 * Masks unseen rooms & corridors occluded by walls, containers, and closed doors.
 */
export class FogOfWarSystem {
  public enabled = true;
  public viewRadius = 740;
  public shroudAlpha = 0.72;
  public rayCount = 136;
  public scale = 0.5;

  private fogCanvas: HTMLCanvasElement | null = null;
  private fogCtx: CanvasRenderingContext2D | null = null;
  private readonly polyX = new Float32Array(256);
  private readonly polyY = new Float32Array(256);
  private readonly screenScratch = { x: 0, y: 0 };
  private polyLen = 0;

  public collectOccluders(
    entities: EntityManager,
    originX: number,
    originY: number,
    radius: number,
  ): OccluderRect[] {
    const out: OccluderRect[] = [];
    const colliders = entities.queryByComponents('Transform', 'Collider');
    const rPad = radius + 120;

    for (let i = 0; i < colliders.length; i++) {
      const ent: Entity = colliders[i];
      if (!ent.hasTag('static-obstacle') && !ent.hasTag('closed-door')) continue;
      if (
        ent.hasTag('explosive-barrel') ||
        ent.hasTag('interactable') ||
        ent.hasTag('window') ||
        ent.hasTag('security-camera')
      ) {
        continue;
      }

      const t = ent.getComponent<TransformComponent>('Transform');
      const c = ent.getComponent<ColliderComponent>('Collider');
      if (!t || !c || c.isTrigger) continue;

      if (c.kind !== 'aabb') continue;
      // Ignore small low props, only walls/containers/closed doors block LOS
      if (c.halfWidth < 14 && c.halfHeight < 14) continue;

      const cx = t.position.x + c.offset.x;
      const cy = t.position.y + c.offset.y;
      if (Math.abs(cx - originX) - c.halfWidth > rPad) continue;
      if (Math.abs(cy - originY) - c.halfHeight > rPad) continue;

      out.push({
        minX: cx - c.halfWidth,
        minY: cy - c.halfHeight,
        maxX: cx + c.halfWidth,
        maxY: cy + c.halfHeight,
      });
    }

    return out;
  }

  public computeVisibilityPolygon(
    originX: number,
    originY: number,
    radius: number,
    occluders: readonly OccluderRect[],
    count = this.rayCount,
  ): number {
    const safeCount = Math.min(256, Math.max(24, count));
    this.polyLen = safeCount;

    for (let i = 0; i < safeCount; i++) {
      const angle = (Math.PI * 2 * i) / safeCount;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let bestDist = radius;

      for (let j = 0; j < occluders.length; j++) {
        const b = occluders[j];
        const hitDist = FogOfWarSystem.intersectRayRect(
          originX,
          originY,
          dx,
          dy,
          b.minX,
          b.minY,
          b.maxX,
          b.maxY,
          bestDist,
        );
        if (hitDist !== null && hitDist < bestDist) {
          bestDist = hitDist;
        }
      }

      // Slightly over-penetrate into wall face so wall faces themselves remain visible
      const visDist = bestDist < radius ? Math.min(radius, bestDist + 14) : radius;
      this.polyX[i] = originX + dx * visDist;
      this.polyY[i] = originY + dy * visDist;
    }

    return this.polyLen;
  }

  public static hasLineOfSight(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    occluders: readonly OccluderRect[],
  ): boolean {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-4) return true;
    const nx = dx / dist;
    const ny = dy / dist;

    for (let i = 0; i < occluders.length; i++) {
      const b = occluders[i];
      const hitDist = FogOfWarSystem.intersectRayRect(
        fromX,
        fromY,
        nx,
        ny,
        b.minX,
        b.minY,
        b.maxX,
        b.maxY,
        dist - 4,
      );
      if (hitDist !== null) return false;
    }
    return true;
  }

  public hasLineOfSight(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    occluders: readonly OccluderRect[],
  ): boolean {
    return FogOfWarSystem.hasLineOfSight(fromX, fromY, toX, toY, occluders);
  }

  public render(
    renderer: Renderer,
    camera: Camera,
    entities: EntityManager,
    originX: number,
    originY: number,
    precomputedOccluders?: readonly OccluderRect[],
  ): void {
    if (!this.enabled || typeof document === 'undefined') return;

    const occluders =
      precomputedOccluders ??
      this.collectOccluders(entities, originX, originY, this.viewRadius);
    this.computeVisibilityPolygon(originX, originY, this.viewRadius, occluders);
    if (this.polyLen < 3) return;

    const { width, height } = renderer.getViewportSize();
    const fw = Math.max(1, Math.floor(width * this.scale));
    const fh = Math.max(1, Math.floor(height * this.scale));

    if (!this.fogCanvas) {
      this.fogCanvas = document.createElement('canvas');
      this.fogCtx = this.fogCanvas.getContext('2d');
    }
    if (!this.fogCanvas || !this.fogCtx) return;

    if (this.fogCanvas.width !== fw || this.fogCanvas.height !== fh) {
      this.fogCanvas.width = fw;
      this.fogCanvas.height = fh;
    }

    const fctx = this.fogCtx;
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, fw, fh);

    // Dark fog-of-war shroud
    fctx.fillStyle = `rgba(6, 9, 8, ${this.shroudAlpha})`;
    fctx.fillRect(0, 0, fw, fh);

    // Carve out raycasted line-of-sight visibility polygon
    camera.worldToScreenXY(originX, originY, this.screenScratch);
    const ox = this.screenScratch.x * this.scale;
    const oy = this.screenScratch.y * this.scale;
    const radScreen = this.viewRadius * camera.zoom * this.scale;

    fctx.save();
    fctx.globalCompositeOperation = 'destination-out';

    const grad = fctx.createRadialGradient(ox, oy, radScreen * 0.55, ox, oy, radScreen);
    grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(0.85, 'rgba(0, 0, 0, 0.92)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    fctx.fillStyle = grad;

    fctx.beginPath();
    camera.worldToScreenXY(this.polyX[0], this.polyY[0], this.screenScratch);
    fctx.moveTo(this.screenScratch.x * this.scale, this.screenScratch.y * this.scale);
    for (let i = 1; i < this.polyLen; i++) {
      camera.worldToScreenXY(this.polyX[i], this.polyY[i], this.screenScratch);
      fctx.lineTo(this.screenScratch.x * this.scale, this.screenScratch.y * this.scale);
    }
    fctx.closePath();
    fctx.fill();
    fctx.restore();

    renderer.beginScreen();
    const targetCtx = renderer.getContext();
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.drawImage(this.fogCanvas, 0, 0, width, height);
    targetCtx.restore();
    renderer.endScreen();
  }

  public static intersectRayRect(
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    maxDist: number,
  ): number | null {
    let tMin = 0;
    let tMax = maxDist;

    if (Math.abs(dx) < 1e-8) {
      if (ox < minX || ox > maxX) return null;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - ox) * inv;
      let t2 = (maxX - ox) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    if (Math.abs(dy) < 1e-8) {
      if (oy < minY || oy > maxY) return null;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - oy) * inv;
      let t2 = (maxY - oy) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    if (tMin < 0 || tMin > maxDist) return null;
    return tMin;
  }
}
