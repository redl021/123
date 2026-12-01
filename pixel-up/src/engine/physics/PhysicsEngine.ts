import { EngineEventMap, EventSystem } from '../core/EventSystem';
import {
  ColliderComponent,
  PhysicsBodyComponent,
  SurfaceZoneComponent,
  TransformComponent,
} from '../ecs/Component';
import { Entity } from '../ecs/Entity';
import { EntityManager } from '../ecs/EntityManager';
import { Vector2Like } from '../math/Vector2';
import { AABB, SpatialHashGrid } from './SpatialHashGrid';

export interface WorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface CollisionManifold {
  entityA: Entity;
  entityB: Entity;
  normalX: number;
  normalY: number;
  depth: number;
}

export interface RaycastHit {
  entity: Entity;
  point: { x: number; y: number };
  normal: { x: number; y: number };
  distance: number;
}

export interface RaycastOptions {
  includeTriggers?: boolean;
  excludeEntityId?: string;
  mask?: number;
  ignoreTags?: readonly string[];
}

export type CustomColliderResolver = (
  a: Entity,
  b: Entity,
  ta: TransformComponent,
  tb: TransformComponent,
  ca: ColliderComponent,
  cb: ColliderComponent,
) => { normalX: number; normalY: number; depth: number } | null;

export class PhysicsEngine {
  private worldBounds: WorldBounds | null = null;
  private readonly grid = new SpatialHashGrid<Entity>(128);
  private readonly events?: EventSystem<EngineEventMap>;

  private readonly activeTriggers = new Set<string>();
  private readonly customResolvers = new Map<string, CustomColliderResolver>();

  private collisionCount = 0;
  private broadphasePairsChecked = 0;
  private subSteps = 2;

  constructor(events?: EventSystem<EngineEventMap>) {
    this.events = events;
  }

  public setWorldBounds(bounds: WorldBounds | null): void {
    this.worldBounds = bounds;
  }

  public getWorldBounds(): WorldBounds | null {
    return this.worldBounds;
  }

  public setSubSteps(steps: number): void {
    this.subSteps = Math.max(1, Math.min(8, Math.floor(steps)));
  }

  public registerCustomCollider(
    pairKey: string,
    resolver: CustomColliderResolver,
  ): void {
    this.customResolvers.set(pairKey, resolver);
  }

  public getLastCollisionCount(): number {
    return this.collisionCount;
  }

  public getBroadphasePairsChecked(): number {
    return this.broadphasePairsChecked;
  }

  public getBodyCount(entities: EntityManager): number {
    return entities.queryByComponents('Transform', 'PhysicsBody').length;
  }

  public step(entities: EntityManager, fixedDt: number): void {
    this.collisionCount = 0;
    this.broadphasePairsChecked = 0;

    const bodies = entities.queryByComponents('Transform', 'PhysicsBody');
    const surfaceZones = entities.queryByComponents('Transform', 'SurfaceZone');
    const colliders = entities.queryByComponents('Transform', 'Collider');

    // Save pre-step positions once per fixed frame for smooth render interpolation
    for (let i = 0; i < bodies.length; i++) {
      const t = bodies[i].getComponent<TransformComponent>('Transform');
      if (t) {
        t.previousPosition.copy(t.position);
      }
    }

    const subDt = fixedDt / this.subSteps;
    const seenTriggersThisFrame = new Set<string>();

    for (let stepIdx = 0; stepIdx < this.subSteps; stepIdx++) {
      // 1. Integrate forces, acceleration, drag, velocity, and position
      for (let i = 0; i < bodies.length; i++) {
        const entity = bodies[i];
        const transform = entity.getComponent<TransformComponent>('Transform');
        const body = entity.getComponent<PhysicsBodyComponent>('PhysicsBody');
        if (!transform || !body || body.isStatic) continue;

        const surfaceDrag = this.sampleSurfaceDrag(transform, body, surfaceZones);

        // Combine explicit acceleration + F/m
        const totalAx = body.acceleration.x + body.force.x * body.inverseMass;
        const totalAy = body.acceleration.y + body.force.y * body.inverseMass;

        body.velocity.x += totalAx * subDt;
        body.velocity.y += totalAy * subDt;
        body.force.set(0, 0);

        // Apply surface/air resistance when input acceleration is absent or as damping
        const dragFactor = Math.exp(-surfaceDrag * subDt);
        if (Math.abs(body.acceleration.x) < 1e-4) {
          body.velocity.x *= dragFactor;
        }
        if (Math.abs(body.acceleration.y) < 1e-4) {
          body.velocity.y *= dragFactor;
        }

        // Extra traction cap on high-friction surfaces even while accelerating
        const effectiveMaxSpeed =
          surfaceDrag > 14
            ? body.maxSpeed * Math.max(0.45, 14 / surfaceDrag)
            : body.maxSpeed;

        const speedSq = body.velocity.lengthSquared();
        if (speedSq > effectiveMaxSpeed * effectiveMaxSpeed) {
          const clamped = body.velocity.clampMagnitude(effectiveMaxSpeed);
          body.velocity.copy(clamped);
        }

        if (Math.abs(body.velocity.x) < 0.05) body.velocity.x = 0;
        if (Math.abs(body.velocity.y) < 0.05) body.velocity.y = 0;

        transform.position.x += body.velocity.x * subDt;
        transform.position.y += body.velocity.y * subDt;
      }

      // 2. Broadphase spatial hash insertion for all colliders
      this.grid.clear();
      const aabbCache = new Map<string, AABB>();
      for (let i = 0; i < colliders.length; i++) {
        const entity = colliders[i];
        const t = entity.getComponent<TransformComponent>('Transform');
        const c = entity.getComponent<ColliderComponent>('Collider');
        if (!t || !c) continue;
        const bounds = this.computeEntityAABB(t, c);
        aabbCache.set(entity.id, bounds);
        this.grid.insert(entity, bounds);
      }

      // 3. Narrowphase pair checks via SpatialHashGrid
      const testedPairs = new Set<string>();
      for (let i = 0; i < colliders.length; i++) {
        const entityA = colliders[i];
        const boundsA = aabbCache.get(entityA.id);
        const colA = entityA.getComponent<ColliderComponent>('Collider');
        const transA = entityA.getComponent<TransformComponent>('Transform');
        if (!boundsA || !colA || !transA) continue;

        const bodyA = entityA.getComponent<PhysicsBodyComponent>('PhysicsBody');
        const invMassA = bodyA && !bodyA.isStatic ? bodyA.inverseMass : 0;
        // Static non-trigger colliders never need to initiate queries against other static walls
        if (invMassA === 0 && !colA.isTrigger) continue;

        const candidates = this.grid.query(boundsA);
        for (let j = 0; j < candidates.length; j++) {
          const entityB = candidates[j];
          if (entityA.id === entityB.id) continue;

          const pairId =
            entityA.id < entityB.id
              ? `${entityA.id}|${entityB.id}`
              : `${entityB.id}|${entityA.id}`;
          if (testedPairs.has(pairId)) continue;
          testedPairs.add(pairId);

          const colB = entityB.getComponent<ColliderComponent>('Collider');
          const transB = entityB.getComponent<TransformComponent>('Transform');
          if (!colB || !transB) continue;

          // Layer mask check
          if ((colA.layer & colB.mask) === 0 || (colB.layer & colA.mask) === 0) {
            continue;
          }

          const bodyB = entityB.getComponent<PhysicsBodyComponent>('PhysicsBody');
          const invMassB = bodyB && !bodyB.isStatic ? bodyB.inverseMass : 0;

          // Skip static-static solid checks unless one is a trigger
          if (invMassA === 0 && invMassB === 0 && !colA.isTrigger && !colB.isTrigger) {
            continue;
          }

          this.broadphasePairsChecked += 1;

          const contact = this.detectContact(
            entityA,
            entityB,
            transA,
            transB,
            colA,
            colB,
          );
          if (!contact) continue;

          if (colA.isTrigger || colB.isTrigger) {
            seenTriggersThisFrame.add(pairId);
            this.handleTriggerOverlap(pairId, entityA, entityB, colA, colB);
          } else {
            this.collisionCount += 1;
            this.resolveCollision(contact, transA, transB, bodyA, bodyB, surfaceZones);
          }
        }
      }

      // 4. Enforce world boundary constraints
      if (this.worldBounds) {
        for (let i = 0; i < bodies.length; i++) {
          const entity = bodies[i];
          const t = entity.getComponent<TransformComponent>('Transform');
          const b = entity.getComponent<PhysicsBodyComponent>('PhysicsBody');
          if (!t || !b || b.isStatic) continue;
          const c = entity.getComponent<ColliderComponent>('Collider');
          this.resolveWorldBounds(t, b, c);
        }
      }
    }

    // 5. Emit trigger-exit for previously overlapping trigger pairs no longer active
    for (const pairId of Array.from(this.activeTriggers)) {
      if (!seenTriggersThisFrame.has(pairId)) {
        this.activeTriggers.delete(pairId);
        const [idA, idB] = pairId.split('|');
        const entA = entities.getEntity(idA);
        const entB = entities.getEntity(idB);
        const colA = entA?.getComponent<ColliderComponent>('Collider');
        const triggerId = colA?.isTrigger ? idA : idB;
        const otherId = triggerId === idA ? idB : idA;
        this.events?.emit('physics:trigger-exit', { triggerId, otherId });
      }
    }
  }

  public raycast(
    origin: Vector2Like,
    direction: Vector2Like,
    maxDistance: number,
    entities: EntityManager,
    options: RaycastOptions = {},
  ): RaycastHit | null {
    const dirLen = Math.hypot(direction.x, direction.y);
    if (dirLen < 1e-8 || maxDistance <= 0) return null;

    const dx = direction.x / dirLen;
    const dy = direction.y / dirLen;
    const includeTriggers = options.includeTriggers ?? false;
    const mask = options.mask ?? 0xffff;

    let closestHit: RaycastHit | null = null;
    let closestDist = maxDistance;

    const colliders = entities.queryByComponents('Transform', 'Collider');
    for (let i = 0; i < colliders.length; i++) {
      const entity = colliders[i];
      if (options.excludeEntityId && entity.id === options.excludeEntityId) continue;
      if (options.ignoreTags && options.ignoreTags.some((tag) => entity.hasTag(tag))) continue;

      const t = entity.getComponent<TransformComponent>('Transform');
      const c = entity.getComponent<ColliderComponent>('Collider');
      if (!t || !c) continue;
      if (!includeTriggers && c.isTrigger) continue;
      if ((c.layer & mask) === 0) continue;

      const cx = t.position.x + c.offset.x;
      const cy = t.position.y + c.offset.y;

      const hit =
        c.kind === 'circle'
          ? this.intersectRayCircle(origin.x, origin.y, dx, dy, cx, cy, c.radius, closestDist)
          : this.intersectRayAABB(
              origin.x,
              origin.y,
              dx,
              dy,
              cx - c.halfWidth,
              cy - c.halfHeight,
              cx + c.halfWidth,
              cy + c.halfHeight,
              closestDist,
            );

      if (hit && hit.distance < closestDist) {
        closestDist = hit.distance;
        closestHit = {
          entity,
          point: {
            x: origin.x + dx * hit.distance,
            y: origin.y + dy * hit.distance,
          },
          normal: { x: hit.nx, y: hit.ny },
          distance: hit.distance,
        };
      }
    }

    return closestHit;
  }

  private intersectRayCircle(
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    cx: number,
    cy: number,
    radius: number,
    maxDist: number,
  ): { distance: number; nx: number; ny: number } | null {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - radius * radius;

    // Origin is inside circle
    if (c <= 0) {
      const len = Math.hypot(fx, fy) || 1;
      return { distance: 0, nx: fx / len, ny: fy / len };
    }

    const disc = b * b - 4 * c;
    if (disc < 0) return null;

    const sqrtDisc = Math.sqrt(disc);
    const t = (-b - sqrtDisc) * 0.5;
    if (t < 0 || t > maxDist) return null;

    const hx = ox + dx * t;
    const hy = oy + dy * t;
    const nx = (hx - cx) / radius;
    const ny = (hy - cy) / radius;
    return { distance: t, nx, ny };
  }

  private intersectRayAABB(
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    maxDist: number,
  ): { distance: number; nx: number; ny: number } | null {
    let tMin = 0;
    let tMax = maxDist;
    let nx = 0;
    let ny = 0;

    if (Math.abs(dx) < 1e-8) {
      if (ox < minX || ox > maxX) return null;
    } else {
      const invDx = 1 / dx;
      let t1 = (minX - ox) * invDx;
      let t2 = (maxX - ox) * invDx;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        nx = sign;
        ny = 0;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    if (Math.abs(dy) < 1e-8) {
      if (oy < minY || oy > maxY) return null;
    } else {
      const invDy = 1 / dy;
      let t1 = (minY - oy) * invDy;
      let t2 = (maxY - oy) * invDy;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        nx = 0;
        ny = sign;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }

    if (tMin < 0 || tMin > maxDist) return null;
    if (nx === 0 && ny === 0) {
      // Ray started inside AABB
      nx = -dx;
      ny = -dy;
    }
    return { distance: tMin, nx, ny };
  }

  private sampleSurfaceDrag(
    transform: TransformComponent,
    body: PhysicsBodyComponent,
    surfaceZones: Entity[],
  ): number {
    for (let i = 0; i < surfaceZones.length; i++) {
      const zoneEnt = surfaceZones[i];
      const zt = zoneEnt.getComponent<TransformComponent>('Transform');
      const zone = zoneEnt.getComponent<SurfaceZoneComponent>('SurfaceZone');
      if (!zt || !zone || !zone.enabled) continue;

      if (
        Math.abs(transform.position.x - zt.position.x) <= zone.halfWidth &&
        Math.abs(transform.position.y - zt.position.y) <= zone.halfHeight
      ) {
        return zone.material.surfaceDrag;
      }
    }
    return body.material.surfaceDrag || body.linearDrag;
  }

  private computeEntityAABB(
    transform: TransformComponent,
    collider: ColliderComponent,
  ): AABB {
    const cx = transform.position.x + collider.offset.x;
    const cy = transform.position.y + collider.offset.y;
    if (collider.kind === 'circle') {
      return {
        minX: cx - collider.radius,
        minY: cy - collider.radius,
        maxX: cx + collider.radius,
        maxY: cy + collider.radius,
      };
    }
    return {
      minX: cx - collider.halfWidth,
      minY: cy - collider.halfHeight,
      maxX: cx + collider.halfWidth,
      maxY: cy + collider.halfHeight,
    };
  }

  private detectContact(
    entityA: Entity,
    entityB: Entity,
    ta: TransformComponent,
    tb: TransformComponent,
    ca: ColliderComponent,
    cb: ColliderComponent,
  ): CollisionManifold | null {
    const customKey = `${ca.kind}:${cb.kind}`;
    const custom = this.customResolvers.get(customKey);
    if (custom) {
      const hit = custom(entityA, entityB, ta, tb, ca, cb);
      if (!hit) return null;
      return { entityA, entityB, ...hit };
    }

    const ax = ta.position.x + ca.offset.x;
    const ay = ta.position.y + ca.offset.y;
    const bx = tb.position.x + cb.offset.x;
    const by = tb.position.y + cb.offset.y;

    if (ca.kind === 'circle' && cb.kind === 'circle') {
      const dx = bx - ax;
      const dy = by - ay;
      const distSq = dx * dx + dy * dy;
      const radiusSum = ca.radius + cb.radius;
      if (distSq >= radiusSum * radiusSum) return null;

      const dist = Math.sqrt(distSq);
      if (dist < 1e-6) {
        return {
          entityA,
          entityB,
          normalX: 1,
          normalY: 0,
          depth: radiusSum,
        };
      }
      return {
        entityA,
        entityB,
        normalX: dx / dist,
        normalY: dy / dist,
        depth: radiusSum - dist,
      };
    }

    if (ca.kind === 'aabb' && cb.kind === 'aabb') {
      const dx = bx - ax;
      const dy = by - ay;
      const overlapX = ca.halfWidth + cb.halfWidth - Math.abs(dx);
      if (overlapX <= 0) return null;

      const overlapY = ca.halfHeight + cb.halfHeight - Math.abs(dy);
      if (overlapY <= 0) return null;

      if (overlapX < overlapY) {
        return {
          entityA,
          entityB,
          normalX: dx >= 0 ? 1 : -1,
          normalY: 0,
          depth: overlapX,
        };
      }
      return {
        entityA,
        entityB,
        normalX: 0,
        normalY: dy >= 0 ? 1 : -1,
        depth: overlapY,
      };
    }

    // Circle vs AABB (normal points from A -> B)
    const circleIsA = ca.kind === 'circle';
    const cx = circleIsA ? ax : bx;
    const cy = circleIsA ? ay : by;
    const radius = circleIsA ? ca.radius : cb.radius;

    const rx = circleIsA ? bx : ax;
    const ry = circleIsA ? by : ay;
    const hw = circleIsA ? cb.halfWidth : ca.halfWidth;
    const hh = circleIsA ? cb.halfHeight : ca.halfHeight;

    const closestX = Math.max(rx - hw, Math.min(cx, rx + hw));
    const closestY = Math.max(ry - hh, Math.min(cy, ry + hh));

    const dx = cx - closestX;
    const dy = cy - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq > radius * radius) return null;

    let nx = 0;
    let ny = 0;
    let depth = 0;

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      // Normal from AABB -> Circle
      nx = dx / dist;
      ny = dy / dist;
      depth = radius - dist;
    } else {
      // Circle center is inside AABB: push out along nearest edge
      const leftPen = cx - (rx - hw);
      const rightPen = rx + hw - cx;
      const topPen = cy - (ry - hh);
      const bottomPen = ry + hh - cy;
      const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

      if (minPen === leftPen) {
        nx = -1;
        ny = 0;
      } else if (minPen === rightPen) {
        nx = 1;
        ny = 0;
      } else if (minPen === topPen) {
        nx = 0;
        ny = -1;
      } else {
        nx = 0;
        ny = 1;
      }
      depth = radius + minPen;
    }

    // Ensure normal points from entityA -> entityB
    if (circleIsA) {
      return { entityA, entityB, normalX: -nx, normalY: -ny, depth };
    }
    return { entityA, entityB, normalX: nx, normalY: ny, depth };
  }

  private resolveCollision(
    manifold: CollisionManifold,
    ta: TransformComponent,
    tb: TransformComponent,
    bodyA: PhysicsBodyComponent | undefined,
    bodyB: PhysicsBodyComponent | undefined,
    _surfaceZones: Entity[],
  ): void {
    const invMassA = bodyA && !bodyA.isStatic ? bodyA.inverseMass : 0;
    const invMassB = bodyB && !bodyB.isStatic ? bodyB.inverseMass : 0;
    const totalInvMass = invMassA + invMassB;
    if (totalInvMass <= 0) return;

    // 1. Positional separation (prevents sinking / overlap)
    const slop = 0.01;
    const percent = 0.9;
    const correction =
      (Math.max(manifold.depth - slop, 0) / totalInvMass) * percent;

    ta.position.x -= manifold.normalX * correction * invMassA;
    ta.position.y -= manifold.normalY * correction * invMassA;
    tb.position.x += manifold.normalX * correction * invMassB;
    tb.position.y += manifold.normalY * correction * invMassB;

    // 2. Relative velocity impulse resolution
    const vxA = bodyA?.velocity.x ?? 0;
    const vyA = bodyA?.velocity.y ?? 0;
    const vxB = bodyB?.velocity.x ?? 0;
    const vyB = bodyB?.velocity.y ?? 0;

    const rvx = vxB - vxA;
    const rvy = vyB - vyA;
    const velAlongNormal = rvx * manifold.normalX + rvy * manifold.normalY;

    // Do not apply impulse if bodies are already separating
    if (velAlongNormal > 0) return;

    const restA = bodyA?.material.restitution ?? 0.1;
    const restB = bodyB?.material.restitution ?? 0.1;
    const restitution = Math.min(restA, restB);

    const j = (-(1 + restitution) * velAlongNormal) / totalInvMass;
    const impulseX = j * manifold.normalX;
    const impulseY = j * manifold.normalY;

    if (bodyA && invMassA > 0) {
      bodyA.velocity.x -= impulseX * invMassA;
      bodyA.velocity.y -= impulseY * invMassA;
    }
    if (bodyB && invMassB > 0) {
      bodyB.velocity.x += impulseX * invMassB;
      bodyB.velocity.y += impulseY * invMassB;
    }

    // 3. Tangential friction impulse
    const tx = rvx - velAlongNormal * manifold.normalX;
    const ty = rvy - velAlongNormal * manifold.normalY;
    const tLen = Math.hypot(tx, ty);
    if (tLen > 1e-5) {
      const tanX = tx / tLen;
      const tanY = ty / tLen;
      const jt = -(rvx * tanX + rvy * tanY) / totalInvMass;
      const mu = Math.sqrt(
        (bodyA?.material.friction ?? 0.35) * (bodyB?.material.friction ?? 0.35),
      );
      const frictionImpulse = Math.abs(jt) < j * mu ? jt : -j * mu;

      if (bodyA && invMassA > 0) {
        bodyA.velocity.x -= frictionImpulse * tanX * invMassA;
        bodyA.velocity.y -= frictionImpulse * tanY * invMassA;
      }
      if (bodyB && invMassB > 0) {
        bodyB.velocity.x += frictionImpulse * tanX * invMassB;
        bodyB.velocity.y += frictionImpulse * tanY * invMassB;
      }
    }

    const impactSpeed = Math.abs(velAlongNormal);
    if (impactSpeed > 45) {
      this.events?.emit('physics:collision', {
        entityA: manifold.entityA.id,
        entityB: manifold.entityB.id,
        normalX: manifold.normalX,
        normalY: manifold.normalY,
        depth: manifold.depth,
        impactSpeed,
      });
    }
  }

  private handleTriggerOverlap(
    pairId: string,
    entityA: Entity,
    entityB: Entity,
    colA: ColliderComponent,
    _colB: ColliderComponent,
  ): void {
    const triggerId = colA.isTrigger ? entityA.id : entityB.id;
    const otherId = triggerId === entityA.id ? entityB.id : entityA.id;

    if (!this.activeTriggers.has(pairId)) {
      this.activeTriggers.add(pairId);
      this.events?.emit('physics:trigger-enter', { triggerId, otherId });
    } else {
      this.events?.emit('physics:trigger-stay', { triggerId, otherId });
    }
  }

  private resolveWorldBounds(
    transform: TransformComponent,
    body: PhysicsBodyComponent,
    collider: ColliderComponent | undefined,
  ): void {
    if (!this.worldBounds) return;

    const marginX = collider
      ? collider.kind === 'circle'
        ? collider.radius
        : collider.halfWidth
      : 20;
    const marginY = collider
      ? collider.kind === 'circle'
        ? collider.radius
        : collider.halfHeight
      : 20;

    const minX = this.worldBounds.minX + marginX;
    const maxX = this.worldBounds.maxX - marginX;
    const minY = this.worldBounds.minY + marginY;
    const maxY = this.worldBounds.maxY - marginY;
    const bounce = body.material.restitution;

    if (transform.position.x < minX) {
      transform.position.x = minX;
      if (body.velocity.x < 0) body.velocity.x = -body.velocity.x * bounce;
      this.collisionCount += 1;
    } else if (transform.position.x > maxX) {
      transform.position.x = maxX;
      if (body.velocity.x > 0) body.velocity.x = -body.velocity.x * bounce;
      this.collisionCount += 1;
    }

    if (transform.position.y < minY) {
      transform.position.y = minY;
      if (body.velocity.y < 0) body.velocity.y = -body.velocity.y * bounce;
      this.collisionCount += 1;
    } else if (transform.position.y > maxY) {
      transform.position.y = maxY;
      if (body.velocity.y > 0) body.velocity.y = -body.velocity.y * bounce;
      this.collisionCount += 1;
    }
  }
}
