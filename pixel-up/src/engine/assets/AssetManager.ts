export type TextureSource = CanvasImageSource & { width: number; height: number };

export interface AssetManifestEntry {
  key: string;
  type: 'image' | 'json';
  url: string;
}

export class AssetManager {
  private readonly textures = new Map<string, TextureSource>();
  private readonly data = new Map<string, unknown>();

  public async loadImage(key: string, url: string): Promise<HTMLImageElement> {
    const cached = this.textures.get(key);
    if (cached && typeof HTMLImageElement !== 'undefined' && cached instanceof HTMLImageElement) {
      return cached;
    }

    const image = new Image();
    image.src = url;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    });
    this.textures.set(key, image);
    return image;
  }

  public async loadJson<T = unknown>(key: string, url: string): Promise<T> {
    if (this.data.has(key)) {
      return this.data.get(key) as T;
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load JSON (${response.status}): ${url}`);
    }
    const json = (await response.json()) as T;
    this.data.set(key, json);
    return json;
  }

  public async loadBatch(
    entries: readonly AssetManifestEntry[],
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<void> {
    let loaded = 0;
    const total = entries.length;
    await Promise.all(
      entries.map(async (entry) => {
        if (entry.type === 'image') {
          await this.loadImage(entry.key, entry.url);
        } else {
          await this.loadJson(entry.key, entry.url);
        }
        loaded += 1;
        onProgress?.(loaded, total);
      }),
    );
  }

  /**
   * Generates and caches a crisp procedural offscreen texture (sprite sheet or tile atlas).
   */
  public createProceduralTexture(
    key: string,
    width: number,
    height: number,
    drawFn: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  ): TextureSource | null {
    const existing = this.textures.get(key);
    if (existing) return existing;
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(width));
    canvas.height = Math.max(1, Math.floor(height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, canvas.width, canvas.height);
    this.textures.set(key, canvas);
    return canvas;
  }

  public registerTexture(key: string, texture: TextureSource): void {
    this.textures.set(key, texture);
  }

  public getTexture(key: string): TextureSource | undefined {
    return this.textures.get(key);
  }

  public getImage(key: string): HTMLImageElement | undefined {
    const tex = this.textures.get(key);
    if (tex && typeof HTMLImageElement !== 'undefined' && tex instanceof HTMLImageElement) {
      return tex;
    }
    return undefined;
  }

  public setData<T>(key: string, value: T): void {
    this.data.set(key, value);
  }

  public getData<T>(key: string): T | undefined {
    return this.data.get(key) as T | undefined;
  }

  public hasAsset(key: string): boolean {
    return this.textures.has(key) || this.data.has(key);
  }

  public getLoadedCount(): number {
    return this.textures.size + this.data.size;
  }

  public clear(): void {
    this.textures.clear();
    this.data.clear();
  }
}
