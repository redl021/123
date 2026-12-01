import type { TileKind } from '../world/WorldMap';

type CanvasLike = HTMLCanvasElement | OffscreenCanvas;

function createOffscreenOrCanvas(w: number, h: number): CanvasLike | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

function get2d(c: CanvasLike): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null {
  return c.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
}

/** Deterministic PRNG for crisp reproducible pixel art. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ProceduralTextures {
  private static tileCache = new Map<string, CanvasLike>();

  public static clearCache(): void {
    this.tileCache.clear();
  }

  public static getTileTexture(kind: TileKind, variant: number, tileSize = 64): CanvasLike | null {
    const v = ((variant % 4) + 4) % 4;
    const key = `${kind}:${v}:${tileSize}`;
    const existing = this.tileCache.get(key);
    if (existing) return existing;

    const canvas = createOffscreenOrCanvas(tileSize, tileSize);
    if (!canvas) return null;
    const ctx = get2d(canvas);
    if (!ctx) return null;

    // Render at 32x32 pixel-art grid scaled cleanly to tileSize for authentic crisp pixels
    const px = 2; // 2x2 pixel texels inside 64x64
    const cols = Math.floor(tileSize / px);
    const seed =
      (kind.charCodeAt(0) * 131 + kind.charCodeAt(kind.length - 1) * 977 + v * 7919) >>> 0;
    const rng = mulberry32(seed);

    this.paintTilePixels(ctx, kind, v, cols, px, tileSize, rng);
    this.tileCache.set(key, canvas);
    return canvas;
  }

  private static paintTilePixels(
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    kind: TileKind,
    variant: number,
    cols: number,
    px: number,
    size: number,
    rng: () => number,
  ): void {
    const palettes: Record<TileKind, readonly [string, string, string, string]> = {
      floor: ['#141a17', '#171e1a', '#111613', '#1e2722'],
      concrete: ['#1e2521', '#232b26', '#191f1c', '#2c3630'],
      metal: ['#1b2422', '#212c29', '#151c1a', '#354540'],
      hazard: ['#1c1e16', '#24241a', '#161711', '#d99b26'],
      forest: ['#111b14', '#152218', '#0e1610', '#243c29'],
      asphalt: ['#151917', '#181c1a', '#111413', '#232825'],
      ice: ['#16282e', '#1b3138', '#122126', '#4c7e8c'],
      snow: ['#2c393e', '#35454b', '#222d32', '#64818c'],
    };

    const [base, mid, dark, accent] = palettes[kind];
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    // Pixel grain & micro-texture
    for (let r = 0; r < cols; r++) {
      for (let c = 0; c < cols; c++) {
        const n = rng();
        if (n < 0.18) {
          ctx.fillStyle = dark;
          ctx.fillRect(c * px, r * px, px, px);
        } else if (n > 0.82) {
          ctx.fillStyle = mid;
          ctx.fillRect(c * px, r * px, px, px);
        }
      }
    }

    if (kind === 'concrete') {
      // Concrete slab seams + tiny aggregate chips + subtle cracks
      ctx.fillStyle = 'rgba(10, 14, 12, 0.55)';
      ctx.fillRect(0, 0, size, px);
      ctx.fillRect(0, 0, px, size);
      ctx.fillStyle = 'rgba(148, 168, 155, 0.08)';
      ctx.fillRect(px, px, size - px, px);
      ctx.fillRect(px, px, px, size - px);

      if (variant === 1 || variant === 3) {
        // Expansion joint cross or diagonal crack
        ctx.fillStyle = dark;
        let cx = variant === 1 ? 10 : 42;
        let cy = variant === 1 ? 16 : 8;
        for (let i = 0; i < 10; i++) {
          ctx.fillRect(cx, cy, px, px);
          cx += variant === 1 ? px : -px;
          if (i % 2 === 0) cy += px;
        }
      }
      if (variant === 2) {
        ctx.fillStyle = accent;
        ctx.fillRect(18, 28, px * 2, px);
        ctx.fillRect(46, 44, px, px * 2);
      }
    } else if (kind === 'asphalt') {
      // Rough road tar & pebble speckles
      for (let i = 0; i < 18; i++) {
        const x = Math.floor(rng() * (cols - 1)) * px;
        const y = Math.floor(rng() * (cols - 1)) * px;
        ctx.fillStyle = rng() > 0.5 ? accent : 'rgba(8, 10, 9, 0.7)';
        ctx.fillRect(x, y, px, px);
      }
      if (variant === 2) {
        // Faded worn lane paint smudge
        ctx.fillStyle = 'rgba(195, 185, 130, 0.14)';
        ctx.fillRect(24, 14, 16, 4);
      }
    } else if (kind === 'metal') {
      // Diamond plate & rivets
      ctx.fillStyle = dark;
      ctx.fillRect(0, size * 0.5 - 1, size, 2);
      ctx.fillRect(size * 0.5 - 1, 0, 2, size);
      ctx.fillStyle = 'rgba(130, 160, 148, 0.15)';
      for (let ry = 8; ry < size; ry += 16) {
        for (let rx = 8; rx < size; rx += 16) {
          ctx.fillRect(rx, ry, px * 2, px);
          ctx.fillRect(rx + px, ry + px, px, px);
        }
      }
      // Corner rivets
      ctx.fillStyle = accent;
      ctx.fillRect(4, 4, 3, 3);
      ctx.fillRect(size - 7, 4, 3, 3);
      ctx.fillRect(4, size - 7, 3, 3);
      ctx.fillRect(size - 7, size - 7, 3, 3);
    } else if (kind === 'forest') {
      // Moss patches, pine needles & roots
      for (let i = 0; i < 12; i++) {
        const x = Math.floor(rng() * (cols - 2)) * px;
        const y = Math.floor(rng() * (cols - 2)) * px;
        ctx.fillStyle = rng() > 0.45 ? accent : '#3c5c3f';
        ctx.fillRect(x, y, px * 2, px);
        if (rng() > 0.6) {
          ctx.fillStyle = '#2d2318'; // fallen twig
          ctx.fillRect(x + px, y + px, px * 2, px);
        }
      }
      if (variant === 0 || variant === 3) {
        ctx.fillStyle = 'rgba(94, 168, 123, 0.16)';
        ctx.fillRect(14, 18, 6, 4);
        ctx.fillRect(40, 42, 8, 4);
      }
    } else if (kind === 'ice') {
      // Glacial frost streaks + specular crystal glint
      ctx.fillStyle = 'rgba(143, 224, 255, 0.18)';
      for (let i = 0; i < 4; i++) {
        const sx = 6 + ((variant * 13 + i * 15) % 44);
        const sy = 8 + ((variant * 19 + i * 12) % 40);
        for (let s = 0; s < 7; s++) {
          ctx.fillRect(sx + s * px, sy + s * px, px, px);
        }
      }
      ctx.fillStyle = 'rgba(218, 246, 255, 0.28)';
      ctx.fillRect(10 + variant * 8, 14, px * 2, px);
      ctx.fillRect(44 - variant * 5, 42, px, px * 2);
    } else if (kind === 'snow') {
      // Crisp wind-swept frost drifts and sparkle pixels
      ctx.fillStyle = 'rgba(186, 214, 226, 0.22)';
      for (let i = 0; i < 6; i++) {
        const dx = Math.floor(rng() * (cols - 4)) * px;
        const dy = Math.floor(rng() * (cols - 1)) * px;
        ctx.fillRect(dx, dy, px * 3, px);
      }
      ctx.fillStyle = 'rgba(232, 246, 252, 0.28)';
      ctx.fillRect(12 + variant * 9, 20, px, px);
      ctx.fillRect(46 - variant * 6, 48, px * 2, px);
    } else if (kind === 'hazard') {
      // Industrial yellow/black diagonal hazard border strip
      ctx.fillStyle = 'rgba(217, 155, 38, 0.22)';
      for (let d = -size; d < size * 2; d += 16) {
        for (let k = 0; k < 6; k++) {
          ctx.fillRect(d + k, 0, px, 6);
          ctx.fillRect(d + k, size - 6, px, 6);
        }
      }
      ctx.fillStyle = 'rgba(217, 155, 38, 0.12)';
      ctx.fillRect(8, 8, size - 16, px);
      ctx.fillRect(8, size - 10, size - 16, px);
    } else {
      // Industrial dark floor panels
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(0, 0, size, 1);
      ctx.fillRect(0, 0, 1, size);
      if (variant === 1) {
        ctx.fillStyle = accent;
        ctx.fillRect(28, 28, 4, 4);
      }
    }
  }
}
