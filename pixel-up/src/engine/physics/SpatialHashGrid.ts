export interface AABB {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export class SpatialHashGrid<T extends { id: string }> {
  private readonly cellSize: number;
  private readonly cells = new Map<number, T[]>();

  private static cellKey(cx: number, cy: number): number {
    return (cx + 32768) * 65536 + (cy + 32768);
  }

  constructor(cellSize = 128) {
    this.cellSize = Math.max(16, cellSize);
  }

  public clear(): void {
    this.cells.clear();
  }

  public insert(item: T, bounds: AABB): void {
    const startX = Math.floor(bounds.minX / this.cellSize);
    const endX = Math.floor(bounds.maxX / this.cellSize);
    const startY = Math.floor(bounds.minY / this.cellSize);
    const endY = Math.floor(bounds.maxY / this.cellSize);

    for (let cx = startX; cx <= endX; cx++) {
      for (let cy = startY; cy <= endY; cy++) {
        const key = SpatialHashGrid.cellKey(cx, cy);
        let bucket = this.cells.get(key);
        if (!bucket) {
          bucket = [];
          this.cells.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  public query(bounds: AABB): T[] {
    const startX = Math.floor(bounds.minX / this.cellSize);
    const endX = Math.floor(bounds.maxX / this.cellSize);
    const startY = Math.floor(bounds.minY / this.cellSize);
    const endY = Math.floor(bounds.maxY / this.cellSize);

    const seen = new Set<string>();
    const results: T[] = [];

    for (let cx = startX; cx <= endX; cx++) {
      for (let cy = startY; cy <= endY; cy++) {
        const bucket = this.cells.get(SpatialHashGrid.cellKey(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!seen.has(item.id)) {
            seen.add(item.id);
            results.push(item);
          }
        }
      }
    }
    return results;
  }

  public getActiveCellCount(): number {
    return this.cells.size;
  }
}
