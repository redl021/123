import { Renderer } from '../renderer/Renderer';

export interface ParticleSpawnOptions {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  color: string;
  drag?: number;
  shrink?: boolean;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  drag: number;
  shrink: boolean;
  color: string;
}

/**
 * Zero-GC fixed-capacity ring-buffer ParticleSystem with batched rendering.
 */
export class ParticleSystem {
  private readonly pool: ParticleSlot[];
  private readonly capacity: number;
  private maxActiveCap: number;
  private writeCursor = 0;
  private activeCount = 0;

  constructor(capacity = 512) {
    this.capacity = Math.max(16, capacity);
    this.maxActiveCap = this.capacity;
    this.pool = new Array<ParticleSlot>(this.capacity);
    for (let i = 0; i < this.capacity; i++) {
      this.pool[i] = {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        age: 0,
        life: 1,
        drag: 4,
        shrink: true,
        color: '#ebb03c',
      };
    }
  }

  public setMaxActiveCap(cap: number): void {
    this.maxActiveCap = Math.max(16, Math.min(this.capacity, Math.floor(cap)));
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public getCapacity(): number {
    return this.capacity;
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i++) {
      this.pool[i].active = false;
    }
    this.activeCount = 0;
    this.writeCursor = 0;
  }

  public spawn(opts: ParticleSpawnOptions): void {
    if (this.activeCount >= this.maxActiveCap && !this.pool[this.writeCursor].active) {
      // Skip spawning non-critical excess particles under adaptive quality cap
      return;
    }

    const slot = this.pool[this.writeCursor];
    this.writeCursor = (this.writeCursor + 1) % this.capacity;

    if (!slot.active) {
      this.activeCount += 1;
    }

    slot.active = true;
    slot.x = opts.x;
    slot.y = opts.y;
    slot.vx = opts.vx;
    slot.vy = opts.vy;
    slot.size = opts.size;
    slot.age = 0;
    slot.life = Math.max(0.05, opts.life);
    slot.drag = opts.drag ?? 4;
    slot.shrink = opts.shrink ?? true;
    slot.color = opts.color;
  }

  public emitBurst(params: {
    x: number;
    y: number;
    count: number;
    minSpeed: number;
    maxSpeed: number;
    minSize: number;
    maxSize: number;
    minLife: number;
    maxLife: number;
    color: string;
    drag?: number;
  }): void {
    for (let i = 0; i < params.count; i++) {
      const angle = (Math.PI * 2 * i) / params.count + (Math.random() - 0.5) * 0.4;
      const speed =
        params.minSpeed + Math.random() * (params.maxSpeed - params.minSpeed);
      const size =
        params.minSize + Math.random() * (params.maxSize - params.minSize);
      const life =
        params.minLife + Math.random() * (params.maxLife - params.minLife);

      this.spawn({
        x: params.x,
        y: params.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size,
        life,
        color: params.color,
        drag: params.drag ?? 5,
      });
    }
  }

  public update(dt: number): void {
    if (this.activeCount === 0) return;

    let count = 0;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }

      const damping = Math.exp(-p.drag * dt);
      p.vx *= damping;
      p.vy *= damping;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      count += 1;
    }
    this.activeCount = count;
  }

  public render(renderer: Renderer): void {
    if (this.activeCount === 0) return;
    const ctx = renderer.getContext();
    const prevAlpha = ctx.globalAlpha;
    let lastColor = '';

    // Batched square/pixel-aligned particle pass (minimizes path/save overhead)
    for (let i = 0; i < this.capacity; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      const t = 1 - p.age / p.life;
      if (t <= 0.02) continue;

      const radius = p.shrink ? Math.max(0.8, p.size * t) : p.size;
      const d = radius * 2;
      ctx.globalAlpha = t > 1 ? 1 : t;
      if (p.color !== lastColor) {
        ctx.fillStyle = p.color;
        lastColor = p.color;
      }
      ctx.fillRect(p.x - radius, p.y - radius, d, d);
    }

    ctx.globalAlpha = prevAlpha;
  }
}
