import { Vector2 } from '../math/Vector2';

export interface Component {
  readonly type: string;
}

export interface PhysicsMaterial {
  readonly id: string;
  readonly friction: number;
  readonly restitution: number;
  readonly surfaceDrag: number;
}

export const PhysicsMaterials = {
  STANDARD: { id: 'standard', friction: 0.35, restitution: 0.12, surfaceDrag: 10 },
  ICE: { id: 'ice', friction: 0.04, restitution: 0.2, surfaceDrag: 1.4 },
  PUDDLE: { id: 'puddle', friction: 0.12, restitution: 0.15, surfaceDrag: 3.2 },
  SNOW: { id: 'snow', friction: 0.55, restitution: 0.08, surfaceDrag: 14.5 },
  MUD: { id: 'mud', friction: 0.85, restitution: 0.05, surfaceDrag: 24 },
  RUBBER: { id: 'rubber', friction: 0.55, restitution: 0.78, surfaceDrag: 7 },
  CRATE: { id: 'crate', friction: 0.45, restitution: 0.15, surfaceDrag: 8.5 },
} as const satisfies Record<string, PhysicsMaterial>;

export class TransformComponent implements Component {
  public readonly type = 'Transform';
  public readonly position: Vector2;
  public readonly previousPosition: Vector2;
  public rotation: number;
  public readonly scale: Vector2;
  public elevation: number;

  constructor(x = 0, y = 0, rotation = 0, elevation = 0) {
    this.position = new Vector2(x, y);
    this.previousPosition = new Vector2(x, y);
    this.rotation = rotation;
    this.scale = new Vector2(1, 1);
    this.elevation = elevation;
  }
}

export class PhysicsBodyComponent implements Component {
  public readonly type = 'PhysicsBody';
  public readonly velocity = new Vector2(0, 0);
  public readonly acceleration = new Vector2(0, 0);
  public readonly force = new Vector2(0, 0);

  public mass: number;
  public inverseMass: number;
  public maxSpeed: number;
  public accelerationRate: number;
  public linearDrag: number;
  public isStatic: boolean;
  public material: PhysicsMaterial;

  constructor(options: {
    mass?: number;
    maxSpeed?: number;
    accelerationRate?: number;
    linearDrag?: number;
    isStatic?: boolean;
    material?: PhysicsMaterial;
  } = {}) {
    this.isStatic = options.isStatic ?? false;
    this.mass = this.isStatic ? Infinity : Math.max(0.1, options.mass ?? 1);
    this.inverseMass = this.isStatic ? 0 : 1 / this.mass;
    this.maxSpeed = options.maxSpeed ?? 320;
    this.accelerationRate = options.accelerationRate ?? 2000;
    this.linearDrag = options.linearDrag ?? 10;
    this.material = options.material ?? PhysicsMaterials.STANDARD;
  }

  public applyForce(fx: number, fy: number): void {
    if (this.isStatic) return;
    this.force.x += fx;
    this.force.y += fy;
  }

  public applyImpulse(ix: number, iy: number): void {
    if (this.isStatic) return;
    this.velocity.x += ix * this.inverseMass;
    this.velocity.y += iy * this.inverseMass;
  }
}

export type ColliderKind = 'aabb' | 'circle';

export class ColliderComponent implements Component {
  public readonly type = 'Collider';
  public kind: ColliderKind;
  public halfWidth: number;
  public halfHeight: number;
  public radius: number;
  public readonly offset = new Vector2(0, 0);
  public isTrigger: boolean;
  public layer: number;
  public mask: number;

  constructor(options: {
    kind: ColliderKind;
    halfWidth?: number;
    halfHeight?: number;
    radius?: number;
    offsetX?: number;
    offsetY?: number;
    isTrigger?: boolean;
    layer?: number;
    mask?: number;
  }) {
    this.kind = options.kind;
    this.halfWidth = options.halfWidth ?? 24;
    this.halfHeight = options.halfHeight ?? 24;
    this.radius = options.radius ?? 24;
    this.offset.set(options.offsetX ?? 0, options.offsetY ?? 0);
    this.isTrigger = options.isTrigger ?? false;
    this.layer = options.layer ?? 1;
    this.mask = options.mask ?? 0xffff;
  }
}

export class SurfaceZoneComponent implements Component {
  public readonly type = 'SurfaceZone';
  public readonly halfWidth: number;
  public readonly halfHeight: number;
  public readonly material: PhysicsMaterial;
  public readonly label: string;
  public readonly tint: string;
  public readonly borderColor: string;
  public enabled: boolean;

  constructor(options: {
    halfWidth: number;
    halfHeight: number;
    material: PhysicsMaterial;
    label: string;
    tint: string;
    borderColor: string;
    enabled?: boolean;
  }) {
    this.halfWidth = options.halfWidth;
    this.halfHeight = options.halfHeight;
    this.material = options.material;
    this.label = options.label;
    this.tint = options.tint;
    this.borderColor = options.borderColor;
    this.enabled = options.enabled ?? true;
  }
}

export type PrimitiveShape = 'rect' | 'circle' | 'diamond';

export class ShapeRenderComponent implements Component {
  public readonly type = 'ShapeRender';
  public shape: PrimitiveShape;
  public width: number;
  public height: number;
  public radius: number;
  public heightExtrusion: number;
  public fill: string;
  public topFill: string;
  public stroke: string;
  public layer: number;
  public label?: string;

  constructor(options: {
    shape: PrimitiveShape;
    width?: number;
    height?: number;
    radius?: number;
    heightExtrusion?: number;
    fill: string;
    topFill?: string;
    stroke: string;
    layer?: number;
    label?: string;
  }) {
    this.shape = options.shape;
    this.width = options.width ?? 48;
    this.height = options.height ?? 48;
    this.radius = options.radius ?? 24;
    this.heightExtrusion = options.heightExtrusion ?? 0;
    this.fill = options.fill;
    this.topFill = options.topFill ?? options.fill;
    this.stroke = options.stroke;
    this.layer = options.layer ?? 1;
    this.label = options.label;
  }
}

export class SpriteComponent implements Component {
  public readonly type = 'Sprite';
  public assetKey: string;
  public width: number;
  public height: number;
  public alpha: number;
  public tint?: string;
  public layer: number;
  public frameX = 0;
  public frameY = 0;
  public frameWidth = 0;
  public frameHeight = 0;

  constructor(options: {
    assetKey: string;
    width: number;
    height: number;
    alpha?: number;
    layer?: number;
  }) {
    this.assetKey = options.assetKey;
    this.width = options.width;
    this.height = options.height;
    this.alpha = options.alpha ?? 1;
    this.layer = options.layer ?? 2;
  }
}

export interface AnimationClip {
  readonly name: string;
  readonly frames: readonly { x: number; y: number; w: number; h: number }[];
  readonly fps: number;
  readonly loop: boolean;
}

export class AnimationComponent implements Component {
  public readonly type = 'Animation';
  public readonly clips = new Map<string, AnimationClip>();
  public currentClip: string | null = null;
  public currentFrameIndex = 0;
  public timer = 0;
  public playing = true;

  public addClip(clip: AnimationClip): this {
    this.clips.set(clip.name, clip);
    if (!this.currentClip) {
      this.currentClip = clip.name;
    }
    return this;
  }

  public play(name: string, restart = false): void {
    if (this.currentClip === name && !restart) return;
    if (!this.clips.has(name)) return;
    this.currentClip = name;
    this.currentFrameIndex = 0;
    this.timer = 0;
    this.playing = true;
  }
}

export class LightSourceComponent implements Component {
  public readonly type = 'LightSource';
  public radius: number;
  public color: string;
  public intensity: number;
  public flickerAmplitude: number;
  public enabled: boolean;
  public coneAngle: number | null;
  public coneSpread: number;

  constructor(options: {
    radius: number;
    color: string;
    intensity?: number;
    flickerAmplitude?: number;
    enabled?: boolean;
    coneAngle?: number | null;
    coneSpread?: number;
  }) {
    this.radius = options.radius;
    this.color = options.color;
    this.intensity = options.intensity ?? 0.85;
    this.flickerAmplitude = options.flickerAmplitude ?? 0;
    this.enabled = options.enabled ?? true;
    this.coneAngle = options.coneAngle ?? null;
    this.coneSpread = options.coneSpread ?? Math.PI * 0.32;
  }
}

export class PlayerControlComponent implements Component {
  public readonly type = 'PlayerControl';
  public controllable = true;
}

/**
 * Forward-compatible component contracts for Stage 6+ Pixel Extraction gameplay systems.
 */
export interface HealthComponent extends Component {
  readonly type: 'Health';
  current: number;
  max: number;
}

export interface InventoryComponent extends Component {
  readonly type: 'Inventory';
  capacity: number;
}

export interface WeaponComponent extends Component {
  readonly type: 'Weapon';
  weaponId: string;
}

export interface AIComponent extends Component {
  readonly type: 'AI';
  state: string;
}
