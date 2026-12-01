import { Camera } from '../camera/Camera';
import { ProceduralTextures } from '../graphics/ProceduralTextures';
import { Vector2 } from '../math/Vector2';
import { Renderer } from '../renderer/Renderer';

export type TileKind =
  | 'floor'
  | 'concrete'
  | 'metal'
  | 'hazard'
  | 'forest'
  | 'asphalt'
  | 'ice'
  | 'snow';

export interface TileCell {
  kind: TileKind;
  elevation: number;
  variant: number;
}

export interface WorldDecal {
  x: number;
  y: number;
  kind: 'tire_track' | 'oil_stain' | 'crack' | 'caution_line' | 'foliage' | 'scorch_crater';
  width: number;
  height: number;
  rotation: number;
  alpha: number;
}

type ChunkCanvas = HTMLCanvasElement | OffscreenCanvas;

function createChunkCanvas(w: number, h: number): ChunkCanvas | null {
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

/**
 * Chunked 512x512 OffscreenCanvas WorldMap with procedural pixel-art tiles,
 * neighbor auto-tiling edge transitions, and baked floor decals.
 */
export class WorldMap {
  public readonly cols: number;
  public readonly rows: number;
  public readonly tileSize: number;
  public readonly originX: number;
  public readonly originY: number;

  public readonly chunkTiles = 8; // 8 * 64 = 512px chunks
  public readonly chunkCols: number;
  public readonly chunkRows: number;

  private readonly tiles: TileCell[];
  private readonly decals: WorldDecal[] = [];
  private readonly chunks: Array<ChunkCanvas | null>;
  private readonly dirtyChunks: boolean[];

  constructor(cols: number, rows: number, tileSize = 64) {
    this.cols = cols;
    this.rows = rows;
    this.tileSize = tileSize;
    this.originX = -(cols * tileSize) * 0.5;
    this.originY = -(rows * tileSize) * 0.5;

    this.chunkCols = Math.ceil(cols / this.chunkTiles);
    this.chunkRows = Math.ceil(rows / this.chunkTiles);
    const totalChunks = this.chunkCols * this.chunkRows;
    this.chunks = new Array<ChunkCanvas | null>(totalChunks).fill(null);
    this.dirtyChunks = new Array<boolean>(totalChunks).fill(true);

    this.tiles = new Array<TileCell>(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = ((c * 73856093) ^ (r * 19349663)) >>> 0;
        const isBorder = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;

        let kind: TileKind = 'floor';
        if (isBorder) kind = 'hazard';
        else if (hash % 23 === 0) kind = 'metal';

        this.tiles[r * cols + c] = {
          kind,
          elevation: 0,
          variant: hash % 4,
        };
      }
    }
  }

  public addDecal(decal: WorldDecal): void {
    this.decals.push(decal);
    this.markAllChunksDirty();
  }

  public getDecals(): readonly WorldDecal[] {
    return this.decals;
  }

  public getChunkStats(): { chunkCols: number; chunkRows: number; bakedCount: number } {
    let bakedCount = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      if (this.chunks[i] && !this.dirtyChunks[i]) bakedCount += 1;
    }
    return { chunkCols: this.chunkCols, chunkRows: this.chunkRows, bakedCount };
  }

  private markAllChunksDirty(): void {
    this.dirtyChunks.fill(true);
  }

  private markChunkDirtyAtTile(col: number, row: number): void {
    const cc = Math.floor(col / this.chunkTiles);
    const cr = Math.floor(row / this.chunkTiles);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const ncc = cc + dc;
        const ncr = cr + dr;
        if (ncc >= 0 && ncc < this.chunkCols && ncr >= 0 && ncr < this.chunkRows) {
          this.dirtyChunks[ncr * this.chunkCols + ncc] = true;
        }
      }
    }
  }

  public setTile(col: number, row: number, kind: TileKind): void {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    const cell = this.tiles[row * this.cols + col];
    if (cell.kind !== kind) {
      cell.kind = kind;
      this.markChunkDirtyAtTile(col, row);
    }
  }

  public setTileRegion(
    minCol: number,
    minRow: number,
    maxCol: number,
    maxRow: number,
    kind: TileKind,
  ): void {
    const c0 = Math.max(0, Math.floor(minCol));
    const r0 = Math.max(0, Math.floor(minRow));
    const c1 = Math.min(this.cols - 1, Math.floor(maxCol));
    const r1 = Math.min(this.rows - 1, Math.floor(maxRow));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        this.tiles[r * this.cols + c].kind = kind;
      }
    }
    this.markAllChunksDirty();
  }

  public paintWorldRect(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    kind: TileKind,
  ): void {
    const p0 = this.worldToTile(minX, minY);
    const p1 = this.worldToTile(maxX - 1, maxY - 1);
    this.setTileRegion(p0.col, p0.row, p1.col, p1.row, kind);
  }

  public getWorldBounds(): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } {
    return {
      minX: this.originX,
      minY: this.originY,
      maxX: this.originX + this.cols * this.tileSize,
      maxY: this.originY + this.rows * this.tileSize,
    };
  }

  public worldToTile(worldX: number, worldY: number): { col: number; row: number } {
    return {
      col: Math.floor((worldX - this.originX) / this.tileSize),
      row: Math.floor((worldY - this.originY) / this.tileSize),
    };
  }

  public getSurfaceKindAtWorld(worldX: number, worldY: number): TileKind {
    const { col, row } = this.worldToTile(worldX, worldY);
    return this.getTile(col, row)?.kind ?? 'floor';
  }

  public tileToWorld(col: number, row: number): Vector2 {
    return new Vector2(
      this.originX + (col + 0.5) * this.tileSize,
      this.originY + (row + 0.5) * this.tileSize,
    );
  }

  public getTile(col: number, row: number): TileCell | null {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return null;
    return this.tiles[row * this.cols + col];
  }

  /**
   * Renders only visible 512x512 pre-baked chunks (frustum-culled).
   */
  public renderVisible(renderer: Renderer, camera: Camera): number {
    const view = camera.getVisibleWorldBounds();
    const minCol = Math.max(0, Math.floor((view.left - this.originX) / this.tileSize));
    const maxCol = Math.min(this.cols - 1, Math.floor((view.right - this.originX) / this.tileSize));
    const minRow = Math.max(0, Math.floor((view.top - this.originY) / this.tileSize));
    const maxRow = Math.min(this.rows - 1, Math.floor((view.bottom - this.originY) / this.tileSize));

    const visibleTiles = Math.max(0, maxCol - minCol + 1) * Math.max(0, maxRow - minRow + 1);
    if (visibleTiles === 0) return 0;

    if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') {
      return visibleTiles;
    }

    const minChunkCol = Math.max(0, Math.floor(minCol / this.chunkTiles));
    const maxChunkCol = Math.min(this.chunkCols - 1, Math.floor(maxCol / this.chunkTiles));
    const minChunkRow = Math.max(0, Math.floor(minRow / this.chunkTiles));
    const maxChunkRow = Math.min(this.chunkRows - 1, Math.floor(maxRow / this.chunkTiles));

    const ctx = renderer.getContext();
    const chunkPx = this.chunkTiles * this.tileSize;

    for (let cr = minChunkRow; cr <= maxChunkRow; cr++) {
      for (let cc = minChunkCol; cc <= maxChunkCol; cc++) {
        const chunk = this.ensureChunkBaked(cc, cr);
        if (!chunk) continue;
        const dx = this.originX + cc * chunkPx;
        const dy = this.originY + cr * chunkPx;
        ctx.drawImage(chunk, dx, dy);
      }
    }

    return visibleTiles;
  }

  private ensureChunkBaked(cc: number, cr: number): ChunkCanvas | null {
    const idx = cr * this.chunkCols + cc;
    if (this.chunks[idx] && !this.dirtyChunks[idx]) {
      return this.chunks[idx];
    }

    const startCol = cc * this.chunkTiles;
    const startRow = cr * this.chunkTiles;
    const endCol = Math.min(this.cols, startCol + this.chunkTiles);
    const endRow = Math.min(this.rows, startRow + this.chunkTiles);
    const w = (endCol - startCol) * this.tileSize;
    const h = (endRow - startRow) * this.tileSize;
    if (w <= 0 || h <= 0) return null;

    let canvas = this.chunks[idx];
    if (!canvas || canvas.width !== w || canvas.height !== h) {
      canvas = createChunkCanvas(w, h);
      this.chunks[idx] = canvas;
    }
    if (!canvas) return null;

    const ctx = canvas.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!ctx) return null;

    ctx.clearRect(0, 0, w, h);

    // 1. Base procedural pixel-art tiles
    for (let r = startRow; r < endRow; r++) {
      const ly = (r - startRow) * this.tileSize;
      for (let c = startCol; c < endCol; c++) {
        const lx = (c - startCol) * this.tileSize;
        const tile = this.tiles[r * this.cols + c];
        const tex = ProceduralTextures.getTileTexture(tile.kind, tile.variant, this.tileSize);
        if (tex) {
          ctx.drawImage(tex, lx, ly);
        } else {
          ctx.fillStyle = '#141a17';
          ctx.fillRect(lx, ly, this.tileSize, this.tileSize);
        }

        // 2. Auto-tiling cardinal transition edges between different terrain kinds
        this.paintAutoTileEdges(ctx, c, r, lx, ly, tile.kind);
      }
    }

    // 3. Baked world decals overlapping this chunk
    const chunkMinX = this.originX + startCol * this.tileSize;
    const chunkMinY = this.originY + startRow * this.tileSize;
    const chunkMaxX = chunkMinX + w;
    const chunkMaxY = chunkMinY + h;

    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      const pad = Math.max(d.width, d.height);
      if (
        d.x + pad < chunkMinX ||
        d.x - pad > chunkMaxX ||
        d.y + pad < chunkMinY ||
        d.y - pad > chunkMaxY
      ) {
        continue;
      }
      this.paintDecal(ctx, d, d.x - chunkMinX, d.y - chunkMinY);
    }

    this.dirtyChunks[idx] = false;
    return canvas;
  }

  private paintAutoTileEdges(
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    col: number,
    row: number,
    lx: number,
    ly: number,
    kind: TileKind,
  ): void {
    const s = this.tileSize;
    const nKind = this.getTile(col, row - 1)?.kind ?? kind;
    const sKind = this.getTile(col, row + 1)?.kind ?? kind;
    const wKind = this.getTile(col - 1, row)?.kind ?? kind;
    const eKind = this.getTile(col + 1, row)?.kind ?? kind;

    const edgeColorFor = (neighbor: TileKind): string | null => {
      if (neighbor === kind) return null;
      if (neighbor === 'ice' || kind === 'ice') return 'rgba(130, 212, 240, 0.22)';
      if (neighbor === 'snow' || kind === 'snow') return 'rgba(205, 224, 232, 0.26)';
      if (neighbor === 'forest' || kind === 'forest') return 'rgba(42, 74, 48, 0.35)';
      if (neighbor === 'concrete' && kind === 'asphalt') return 'rgba(148, 168, 155, 0.18)';
      if (neighbor === 'hazard') return 'rgba(217, 155, 38, 0.28)';
      return 'rgba(12, 16, 14, 0.32)';
    };

    const drawEdge = (side: 'n' | 's' | 'w' | 'e', neighbor: TileKind) => {
      const color = edgeColorFor(neighbor);
      if (!color) return;
      ctx.fillStyle = color;
      if (side === 'n') ctx.fillRect(lx, ly, s, 4);
      else if (side === 's') ctx.fillRect(lx, ly + s - 4, s, 4);
      else if (side === 'w') ctx.fillRect(lx, ly, 4, s);
      else ctx.fillRect(lx + s - 4, ly, 4, s);
    };

    drawEdge('n', nKind);
    drawEdge('s', sKind);
    drawEdge('w', wKind);
    drawEdge('e', eKind);
  }

  private paintDecal(
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    decal: WorldDecal,
    localX: number,
    localY: number,
  ): void {
    ctx.save();
    ctx.translate(localX, localY);
    if (decal.rotation) ctx.rotate(decal.rotation);
    ctx.globalAlpha = decal.alpha;

    if (decal.kind === 'tire_track') {
      ctx.fillStyle = '#090b0a';
      ctx.fillRect(-decal.width * 0.5, -10, decal.width, 5);
      ctx.fillRect(-decal.width * 0.5, 5, decal.width, 5);
    } else if (decal.kind === 'oil_stain') {
      ctx.fillStyle = '#0a0d0c';
      ctx.beginPath();
      ctx.ellipse(0, 0, decal.width * 0.5, decal.height * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(72, 112, 118, 0.25)';
      ctx.beginPath();
      ctx.ellipse(-4, -3, decal.width * 0.26, decal.height * 0.22, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (decal.kind === 'crack') {
      ctx.strokeStyle = '#0c100e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-decal.width * 0.5, -2);
      ctx.lineTo(-decal.width * 0.1, 4);
      ctx.lineTo(decal.width * 0.2, -3);
      ctx.lineTo(decal.width * 0.5, 2);
      ctx.stroke();
    } else if (decal.kind === 'caution_line') {
      ctx.fillStyle = '#d99b26';
      for (let x = -decal.width * 0.5; x < decal.width * 0.5; x += 18) {
        ctx.fillRect(x, -decal.height * 0.5, 10, decal.height);
      }
    } else if (decal.kind === 'foliage') {
      ctx.fillStyle = '#213a26';
      ctx.fillRect(-decal.width * 0.4, -decal.height * 0.3, 6, 4);
      ctx.fillRect(4, -2, 8, 5);
      ctx.fillStyle = '#335238';
      ctx.fillRect(-6, 5, 5, 4);
    } else if (decal.kind === 'scorch_crater') {
      ctx.fillStyle = '#070807';
      ctx.beginPath();
      ctx.arc(0, 0, decal.width * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 99, 84, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, decal.width * 0.24, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}
