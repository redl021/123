import { Camera } from '../camera/Camera';
import { EventSystem, EngineEventMap } from '../core/EventSystem';
import { TimeSnapshot } from '../core/Time';
import {
  ColliderComponent,
  PhysicsBodyComponent,
  TransformComponent,
} from '../ecs/Component';
import { EntityManager } from '../ecs/EntityManager';
import { ParticleSystem } from '../graphics/ParticleSystem';
import { PhysicsEngine } from '../physics/PhysicsEngine';
import { Renderer } from '../renderer/Renderer';

export interface DebugFlags {
  showGrid: boolean;
  showColliders: boolean;
  showVelocityVectors: boolean;
  showAccelerationVectors: boolean;
  showCoordinates: boolean;
  showCameraBounds: boolean;
  showRaycast: boolean;
  enableLighting: boolean;
  enableTilt25D: boolean;
  enableWeather: boolean;
}

export interface DebugTelemetry {
  enabled: boolean;
  flags: DebugFlags;
  time: TimeSnapshot;
  entityCount: number;
  bodyCount: number;
  collisionCount: number;
  broadphasePairs: number;
  activeParticles: number;
  triggerCount: number;
  cameraPosition: { x: number; y: number };
  cameraZoom: number;
  cameraTilt: number;
  muted: boolean;
  selectedEntity: {
    id: string;
    name: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    ax: number;
    ay: number;
    speed: number;
    mass: string;
  } | null;
  mouseWorld: { x: number; y: number };
}

export class DebugSystem {
  private enabled = true;
  private selectedEntityId: string | null = null;
  private triggerCount = 0;
  private readonly events: EventSystem<EngineEventMap>;

  public readonly flags: DebugFlags = {
    showGrid: true,
    showColliders: true,
    showVelocityVectors: true,
    showAccelerationVectors: true,
    showCoordinates: true,
    showCameraBounds: true,
    showRaycast: true,
    enableLighting: true,
    enableTilt25D: true,
    enableWeather: true,
  };

  constructor(events: EventSystem<EngineEventMap>) {
    this.events = events;
    this.events.on('physics:trigger-enter', () => {
      this.triggerCount += 1;
    });
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(value: boolean): void {
    if (this.enabled === value) return;
    this.enabled = value;
    this.events.emit('debug:toggled', { enabled: value });
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public setFlag<K extends keyof DebugFlags>(flag: K, value: boolean): void {
    this.flags[flag] = value;
  }

  public setSelectedEntityId(id: string | null): void {
    this.selectedEntityId = id;
  }

  public getSelectedEntityId(): string | null {
    return this.selectedEntityId;
  }

  public resetCounters(): void {
    this.triggerCount = 0;
  }

  public selectEntityAtWorldPoint(
    worldX: number,
    worldY: number,
    entities: EntityManager,
  ): string | null {
    const colliders = entities.queryByComponents('Transform', 'Collider');
    for (let i = colliders.length - 1; i >= 0; i--) {
      const entity = colliders[i];
      const t = entity.getComponent<TransformComponent>('Transform');
      const c = entity.getComponent<ColliderComponent>('Collider');
      if (!t || !c) continue;

      const cx = t.position.x + c.offset.x;
      const cy = t.position.y + c.offset.y;

      if (c.kind === 'circle') {
        const distSq = (worldX - cx) ** 2 + (worldY - cy) ** 2;
        if (distSq <= c.radius * c.radius) {
          this.selectedEntityId = entity.id;
          return entity.id;
        }
      } else {
        if (
          Math.abs(worldX - cx) <= c.halfWidth &&
          Math.abs(worldY - cy) <= c.halfHeight
        ) {
          this.selectedEntityId = entity.id;
          return entity.id;
        }
      }
    }
    return null;
  }

  public renderWorldOverlays(
    renderer: Renderer,
    camera: Camera,
    entities: EntityManager,
  ): void {
    if (!this.enabled) return;

    const all = entities.getActive();
    for (let i = 0; i < all.length; i++) {
      const entity = all[i];
      const transform = entity.getComponent<TransformComponent>('Transform');
      if (!transform) continue;
      if (!camera.isRectVisible(transform.position.x - 100, transform.position.y - 100, transform.position.x + 100, transform.position.y + 100)) {
        continue;
      }

      const collider = entity.getComponent<ColliderComponent>('Collider');
      const body = entity.getComponent<PhysicsBodyComponent>('PhysicsBody');
      const isSelected = entity.id === this.selectedEntityId;

      if (this.flags.showColliders && collider) {
        const strokeColor = collider.isTrigger
          ? 'rgba(92, 184, 219, 0.85)'
          : body && !body.isStatic
            ? 'rgba(217, 155, 38, 0.92)'
            : 'rgba(94, 168, 123, 0.72)';

        if (collider.kind === 'circle') {
          renderer.drawCircle({
            x: transform.position.x + collider.offset.x,
            y: transform.position.y + collider.offset.y,
            radius: collider.radius,
            stroke: strokeColor,
            lineWidth: isSelected ? 2.5 : 1.5,
          });
        } else {
          renderer.drawRect({
            x: transform.position.x + collider.offset.x,
            y: transform.position.y + collider.offset.y,
            width: collider.halfWidth * 2,
            height: collider.halfHeight * 2,
            centered: true,
            stroke: strokeColor,
            lineWidth: isSelected ? 2.5 : 1.5,
          });
        }
      }

      if (isSelected && collider) {
        const halfW = collider.kind === 'circle' ? collider.radius + 6 : collider.halfWidth + 6;
        const halfH = collider.kind === 'circle' ? collider.radius + 6 : collider.halfHeight + 6;
        renderer.drawRect({
          x: transform.position.x,
          y: transform.position.y,
          width: halfW * 2,
          height: halfH * 2,
          centered: true,
          stroke: 'rgba(255, 255, 255, 0.65)',
          lineWidth: 1,
        });
      }

      if (this.flags.showVelocityVectors && body && body.velocity.lengthSquared() > 2) {
        const tipX = transform.position.x + body.velocity.x * 0.25;
        const tipY = transform.position.y + body.velocity.y * 0.25;
        renderer.drawLine({
          from: transform.position,
          to: { x: tipX, y: tipY },
          color: '#ebb03c',
          lineWidth: 2,
        });
        renderer.drawCircle({
          x: tipX,
          y: tipY,
          radius: 3,
          fill: '#ebb03c',
        });
      }

      if (this.flags.showAccelerationVectors && body && body.acceleration.lengthSquared() > 2) {
        const tipX = transform.position.x + body.acceleration.x * 0.035;
        const tipY = transform.position.y + body.acceleration.y * 0.035;
        renderer.drawLine({
          from: transform.position,
          to: { x: tipX, y: tipY },
          color: '#4fc3b0',
          lineWidth: 2,
          dashed: [4, 3],
        });
        renderer.drawCircle({
          x: tipX,
          y: tipY,
          radius: 2.5,
          fill: '#4fc3b0',
        });
      }

      if (this.flags.showCoordinates && collider) {
        const bottomOffset =
          collider.kind === 'circle' ? collider.radius : collider.halfHeight;
        const coordText = `(${Math.round(transform.position.x)}, ${Math.round(transform.position.y)})`;
        renderer.drawText({
          text: coordText,
          x: transform.position.x,
          y: transform.position.y + bottomOffset + 8,
          color: isSelected ? '#ffffff' : 'rgba(238, 242, 238, 0.72)',
          font: '10px "JetBrains Mono", monospace',
          align: 'center',
          baseline: 'top',
        });
      }
    }

    if (this.flags.showCameraBounds) {
      const visible = camera.getVisibleWorldBounds();
      const inset = 12 / camera.zoom;
      renderer.drawRect({
        x: visible.left + inset,
        y: visible.top + inset,
        width: visible.width - inset * 2,
        height: visible.height - inset * 2,
        stroke: 'rgba(217, 155, 38, 0.26)',
        lineWidth: 1,
      });
    }
  }

  public collectTelemetry(params: {
    time: TimeSnapshot;
    entities: EntityManager;
    physics: PhysicsEngine;
    particles: ParticleSystem;
    camera: Camera;
    mouseWorld: { x: number; y: number };
    muted?: boolean;
  }): DebugTelemetry {
    const selected = this.selectedEntityId
      ? params.entities.getEntity(this.selectedEntityId)
      : undefined;

    let selectedSnapshot: DebugTelemetry['selectedEntity'] = null;
    if (selected) {
      const t = selected.getComponent<TransformComponent>('Transform');
      const b = selected.getComponent<PhysicsBodyComponent>('PhysicsBody');
      if (t) {
        const vx = b?.velocity.x ?? 0;
        const vy = b?.velocity.y ?? 0;
        const ax = b?.acceleration.x ?? 0;
        const ay = b?.acceleration.y ?? 0;
        selectedSnapshot = {
          id: selected.id,
          name: selected.name,
          x: Math.round(t.position.x),
          y: Math.round(t.position.y),
          vx: Math.round(vx),
          vy: Math.round(vy),
          ax: Math.round(ax),
          ay: Math.round(ay),
          speed: Math.round(Math.hypot(vx, vy)),
          mass: b ? (b.isStatic ? 'INF' : b.mass.toFixed(1)) : 'N/A',
        };
      }
    }

    return {
      enabled: this.enabled,
      flags: { ...this.flags },
      time: params.time,
      entityCount: params.entities.count(),
      bodyCount: params.physics.getBodyCount(params.entities),
      collisionCount: params.physics.getLastCollisionCount(),
      broadphasePairs: params.physics.getBroadphasePairsChecked(),
      activeParticles: params.particles.getActiveCount(),
      triggerCount: this.triggerCount,
      cameraPosition: {
        x: Math.round(params.camera.position.x),
        y: Math.round(params.camera.position.y),
      },
      cameraZoom: Number(params.camera.zoom.toFixed(2)),
      cameraTilt: Number(params.camera.tiltY.toFixed(2)),
      muted: params.muted ?? false,
      selectedEntity: selectedSnapshot,
      mouseWorld: {
        x: Math.round(params.mouseWorld.x),
        y: Math.round(params.mouseWorld.y),
      },
    };
  }
}
