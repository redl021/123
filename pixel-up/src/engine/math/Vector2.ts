export interface Vector2Like {
  x: number;
  y: number;
}

export class Vector2 {
  public x: number;
  public y: number;

  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  public static zero(): Vector2 {
    return new Vector2(0, 0);
  }

  public static one(): Vector2 {
    return new Vector2(1, 1);
  }

  public static from(v: Vector2Like): Vector2 {
    return new Vector2(v.x, v.y);
  }

  public static fromAngle(radians: number, length = 1): Vector2 {
    return new Vector2(Math.cos(radians) * length, Math.sin(radians) * length);
  }

  public static distance(a: Vector2Like, b: Vector2Like): number {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  public static distanceSquared(a: Vector2Like, b: Vector2Like): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return dx * dx + dy * dy;
  }

  public static lerp(a: Vector2Like, b: Vector2Like, t: number): Vector2 {
    const clamped = Math.max(0, Math.min(1, t));
    return new Vector2(
      a.x + (b.x - a.x) * clamped,
      a.y + (b.y - a.y) * clamped,
    );
  }

  public static moveTowards(
    current: Vector2Like,
    target: Vector2Like,
    maxDistanceDelta: number,
  ): Vector2 {
    const dx = target.x - current.x;
    const dy = target.y - current.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= maxDistanceDelta || dist < 1e-8) {
      return new Vector2(target.x, target.y);
    }
    const scale = maxDistanceDelta / dist;
    return new Vector2(current.x + dx * scale, current.y + dy * scale);
  }

  public static dot(a: Vector2Like, b: Vector2Like): number {
    return a.x * b.x + a.y * b.y;
  }

  public static cross(a: Vector2Like, b: Vector2Like): number {
    return a.x * b.y - a.y * b.x;
  }

  public static angleBetween(a: Vector2Like, b: Vector2Like): number {
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  public clone(): Vector2 {
    return new Vector2(this.x, this.y);
  }

  public set(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  public copy(v: Vector2Like): this {
    this.x = v.x;
    this.y = v.y;
    return this;
  }

  public add(v: Vector2Like): Vector2 {
    return new Vector2(this.x + v.x, this.y + v.y);
  }

  public addInPlace(v: Vector2Like): this {
    this.x += v.x;
    this.y += v.y;
    return this;
  }

  public subtract(v: Vector2Like): Vector2 {
    return new Vector2(this.x - v.x, this.y - v.y);
  }

  public subtractInPlace(v: Vector2Like): this {
    this.x -= v.x;
    this.y -= v.y;
    return this;
  }

  public scale(scalar: number): Vector2 {
    return new Vector2(this.x * scalar, this.y * scalar);
  }

  public scaleInPlace(scalar: number): this {
    this.x *= scalar;
    this.y *= scalar;
    return this;
  }

  public lengthSquared(): number {
    return this.x * this.x + this.y * this.y;
  }

  public length(): number {
    return Math.hypot(this.x, this.y);
  }

  public normalized(): Vector2 {
    const len = this.length();
    if (len <= 1e-8) {
      return new Vector2(0, 0);
    }
    return new Vector2(this.x / len, this.y / len);
  }

  public normalizeInPlace(): this {
    const len = this.length();
    if (len > 1e-8) {
      this.x /= len;
      this.y /= len;
    } else {
      this.x = 0;
      this.y = 0;
    }
    return this;
  }

  public clampMagnitude(maxLength: number): Vector2 {
    const lenSq = this.lengthSquared();
    if (lenSq > maxLength * maxLength && lenSq > 1e-12) {
      const scale = maxLength / Math.sqrt(lenSq);
      return new Vector2(this.x * scale, this.y * scale);
    }
    return this.clone();
  }

  public rotate(radians: number): Vector2 {
    const c = Math.cos(radians);
    const s = Math.sin(radians);
    return new Vector2(this.x * c - this.y * s, this.x * s + this.y * c);
  }

  public perpendicular(): Vector2 {
    return new Vector2(-this.y, this.x);
  }

  public reflect(normal: Vector2Like): Vector2 {
    const dot = this.x * normal.x + this.y * normal.y;
    return new Vector2(
      this.x - 2 * dot * normal.x,
      this.y - 2 * dot * normal.y,
    );
  }

  public angle(): number {
    return Math.atan2(this.y, this.x);
  }

  public equals(other: Vector2Like, epsilon = 1e-6): boolean {
    return (
      Math.abs(this.x - other.x) <= epsilon &&
      Math.abs(this.y - other.y) <= epsilon
    );
  }
}
