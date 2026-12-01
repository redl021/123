import { Camera } from '../camera/Camera';
import { Vector2Like } from '../math/Vector2';

export interface DrawRectOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  alpha?: number;
  rotation?: number;
  centered?: boolean;
}

export interface DrawExtrudedRectOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  extrusion: number;
  sideFill: string;
  topFill: string;
  stroke?: string;
  lineWidth?: number;
  shadowAlpha?: number;
}

export interface DrawCircleOptions {
  x: number;
  y: number;
  radius: number;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  alpha?: number;
}

export interface DrawLineOptions {
  from: Vector2Like;
  to: Vector2Like;
  color: string;
  lineWidth?: number;
  alpha?: number;
  dashed?: number[];
}

export interface DrawTextOptions {
  text: string;
  x: number;
  y: number;
  color?: string;
  font?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  alpha?: number;
}

export interface DrawSpriteOptions {
  image: CanvasImageSource & { width: number; height: number };
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  alpha?: number;
  flipX?: boolean;
  flipY?: boolean;
  smoothing?: boolean;
  pivotX?: number;
  pivotY?: number;
  sourceX?: number;
  sourceY?: number;
  sourceWidth?: number;
  sourceHeight?: number;
}

export interface RenderCommand {
  layer: number;
  depth: number;
  draw: (renderer: Renderer) => void;
}

export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly commandQueue: RenderCommand[] = [];

  private width = 0;
  private height = 0;
  private dpr = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Failed to initialize Canvas 2D rendering context');
    }
    this.ctx = ctx;
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
  }

  public getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  public getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  public getViewportSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  public getDevicePixelRatio(): number {
    return this.dpr;
  }

  public resize(cssWidth: number, cssHeight: number): void {
    const safeWidth = Math.max(1, Math.floor(cssWidth));
    const safeHeight = Math.max(1, Math.floor(cssHeight));
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const dpr = Math.min(rawDpr, 2);

    if (
      this.width === safeWidth &&
      this.height === safeHeight &&
      this.dpr === dpr &&
      this.canvas.width === Math.floor(safeWidth * dpr) &&
      this.canvas.height === Math.floor(safeHeight * dpr)
    ) {
      return;
    }

    this.width = safeWidth;
    this.height = safeHeight;
    this.dpr = dpr;

    this.canvas.width = Math.floor(safeWidth * dpr);
    this.canvas.height = Math.floor(safeHeight * dpr);
  }

  public clear(backgroundColor?: string): void {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (backgroundColor) {
      this.ctx.fillStyle = backgroundColor;
      this.ctx.fillRect(0, 0, this.width, this.height);
    } else {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  public beginWorld(camera: Camera): void {
    this.ctx.save();
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    camera.applyTransform(this.ctx);
  }

  public endWorld(): void {
    this.ctx.restore();
  }

  public withCamera(camera: Camera, drawFn: (renderer: Renderer) => void): void {
    this.beginWorld(camera);
    try {
      drawFn(this);
    } finally {
      this.endWorld();
    }
  }

  public beginScreen(): void {
    this.ctx.save();
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public endScreen(): void {
    this.ctx.restore();
  }

  public withScreen(drawFn: (renderer: Renderer) => void): void {
    this.beginScreen();
    try {
      drawFn(this);
    } finally {
      this.endScreen();
    }
  }

  public submit(command: RenderCommand): void {
    this.commandQueue.push(command);
  }

  public flushQueue(): void {
    if (this.commandQueue.length === 0) return;

    this.commandQueue.sort((a, b) => {
      if (a.layer !== b.layer) return a.layer - b.layer;
      return a.depth - b.depth;
    });

    for (let i = 0; i < this.commandQueue.length; i++) {
      this.commandQueue[i].draw(this);
    }
    this.commandQueue.length = 0;
  }

  public drawRect(opts: DrawRectOptions): void {
    const ctx = this.ctx;
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

    const centered = opts.centered ?? false;
    if (opts.rotation) {
      const cx = centered ? opts.x : opts.x + opts.width * 0.5;
      const cy = centered ? opts.y : opts.y + opts.height * 0.5;
      ctx.translate(cx, cy);
      ctx.rotate(opts.rotation);
      if (opts.fill) {
        ctx.fillStyle = opts.fill;
        ctx.fillRect(-opts.width * 0.5, -opts.height * 0.5, opts.width, opts.height);
      }
      if (opts.stroke) {
        ctx.strokeStyle = opts.stroke;
        ctx.lineWidth = opts.lineWidth ?? 1;
        ctx.strokeRect(-opts.width * 0.5, -opts.height * 0.5, opts.width, opts.height);
      }
    } else {
      const rx = centered ? opts.x - opts.width * 0.5 : opts.x;
      const ry = centered ? opts.y - opts.height * 0.5 : opts.y;
      if (opts.fill) {
        ctx.fillStyle = opts.fill;
        ctx.fillRect(rx, ry, opts.width, opts.height);
      }
      if (opts.stroke) {
        ctx.strokeStyle = opts.stroke;
        ctx.lineWidth = opts.lineWidth ?? 1;
        ctx.strokeRect(rx, ry, opts.width, opts.height);
      }
    }

    ctx.restore();
  }

  /**
   * Draws a 2.5D top-down extruded block (ground shadow + front face + elevated roof).
   */
  public drawExtrudedRect(opts: DrawExtrudedRectOptions): void {
    const ctx = this.ctx;
    const left = opts.x - opts.width * 0.5;
    const top = opts.y - opts.height * 0.5;
    const ext = opts.extrusion;

    ctx.save();

    // Directional drop shadow
    ctx.fillStyle = `rgba(0, 0, 0, ${opts.shadowAlpha ?? 0.36})`;
    ctx.fillRect(left + 6, top + 6, opts.width, opts.height);

    // Front vertical face
    ctx.fillStyle = opts.sideFill;
    ctx.fillRect(left, top + opts.height - ext, opts.width, ext);

    // Elevated top face
    ctx.fillStyle = opts.topFill;
    ctx.fillRect(left, top - ext, opts.width, opts.height);

    if (opts.stroke) {
      ctx.strokeStyle = opts.stroke;
      ctx.lineWidth = opts.lineWidth ?? 1.5;
      ctx.strokeRect(left, top - ext, opts.width, opts.height);
      ctx.strokeRect(left, top + opts.height - ext, opts.width, ext);
    }

    ctx.restore();
  }

  public drawCircle(opts: DrawCircleOptions): void {
    const ctx = this.ctx;
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

    ctx.beginPath();
    ctx.arc(opts.x, opts.y, opts.radius, 0, Math.PI * 2);
    if (opts.fill) {
      ctx.fillStyle = opts.fill;
      ctx.fill();
    }
    if (opts.stroke) {
      ctx.strokeStyle = opts.stroke;
      ctx.lineWidth = opts.lineWidth ?? 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  public drawSprite(opts: DrawSpriteOptions): void {
    const ctx = this.ctx;
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    ctx.imageSmoothingEnabled = opts.smoothing ?? false;
    ctx.translate(opts.x, opts.y);
    if (opts.rotation) ctx.rotate(opts.rotation);
    if (opts.flipX || opts.flipY) {
      ctx.scale(opts.flipX ? -1 : 1, opts.flipY ? -1 : 1);
    }

    const sx = opts.sourceX ?? 0;
    const sy = opts.sourceY ?? 0;
    const sw = opts.sourceWidth || opts.image.width;
    const sh = opts.sourceHeight || opts.image.height;
    const pivotX = opts.pivotX ?? 0.5;
    const pivotY = opts.pivotY ?? 0.5;

    ctx.drawImage(
      opts.image,
      sx,
      sy,
      sw,
      sh,
      -opts.width * pivotX,
      -opts.height * pivotY,
      opts.width,
      opts.height,
    );
    ctx.restore();
  }

  public drawPolygon(
    points: readonly Vector2Like[],
    fill?: string,
    stroke?: string,
    lineWidth = 1,
    alpha = 1,
  ): void {
    if (points.length < 3) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  public drawLine(opts: DrawLineOptions): void {
    const ctx = this.ctx;
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    if (opts.dashed) ctx.setLineDash(opts.dashed);
    ctx.strokeStyle = opts.color;
    ctx.lineWidth = opts.lineWidth ?? 1;
    ctx.beginPath();
    ctx.moveTo(opts.from.x, opts.from.y);
    ctx.lineTo(opts.to.x, opts.to.y);
    ctx.stroke();
    ctx.restore();
  }

  public drawText(opts: DrawTextOptions): void {
    const ctx = this.ctx;
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    ctx.fillStyle = opts.color ?? '#eef2ee';
    ctx.font = opts.font ?? '12px "JetBrains Mono", monospace';
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = opts.baseline ?? 'top';
    ctx.fillText(opts.text, opts.x, opts.y);
    ctx.restore();
  }

  public drawCoordinateGrid(
    bounds: { minX: number; minY: number; maxX: number; maxY: number },
    step = 64,
    majorEvery = 4,
    showLabels = true,
  ): void {
    const ctx = this.ctx;
    ctx.save();

    const startX = Math.floor(bounds.minX / step) * step;
    const endX = Math.ceil(bounds.maxX / step) * step;
    const startY = Math.floor(bounds.minY / step) * step;
    const endY = Math.ceil(bounds.maxY / step) * step;

    for (let x = startX, idx = Math.round(startX / step); x <= endX; x += step, idx++) {
      const isOrigin = idx === 0;
      const isMajor = idx % majorEvery === 0;
      ctx.strokeStyle = isOrigin
        ? 'rgba(217, 155, 38, 0.45)'
        : isMajor
          ? 'rgba(148, 168, 155, 0.2)'
          : 'rgba(148, 168, 155, 0.07)';
      ctx.lineWidth = isOrigin ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(x, bounds.minY);
      ctx.lineTo(x, bounds.maxY);
      ctx.stroke();

      if (showLabels && isMajor) {
        ctx.fillStyle = 'rgba(152, 168, 157, 0.58)';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`${x}`, x + 4, 6);
      }
    }

    for (let y = startY, idx = Math.round(startY / step); y <= endY; y += step, idx++) {
      const isOrigin = idx === 0;
      const isMajor = idx % majorEvery === 0;
      ctx.strokeStyle = isOrigin
        ? 'rgba(94, 168, 123, 0.45)'
        : isMajor
          ? 'rgba(148, 168, 155, 0.2)'
          : 'rgba(148, 168, 155, 0.07)';
      ctx.lineWidth = isOrigin ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(bounds.minX, y);
      ctx.lineTo(bounds.maxX, y);
      ctx.stroke();

      if (showLabels && isMajor && y !== 0) {
        ctx.fillStyle = 'rgba(152, 168, 157, 0.58)';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`${y}`, 6, y + 4);
      }
    }

    ctx.restore();
  }
}
