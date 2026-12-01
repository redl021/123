export type QualityTier = 'high' | 'medium' | 'low';

export interface QualitySettings {
  tier: QualityTier;
  lightmapScale: number;
  weatherDensityMultiplier: number;
  maxParticles: number;
  fogRayCount: number;
}

const TIER_PRESETS: Record<QualityTier, QualitySettings> = {
  high: {
    tier: 'high',
    lightmapScale: 0.5,
    weatherDensityMultiplier: 1.0,
    maxParticles: 512,
    fogRayCount: 140,
  },
  medium: {
    tier: 'medium',
    lightmapScale: 0.35,
    weatherDensityMultiplier: 0.65,
    maxParticles: 320,
    fogRayCount: 96,
  },
  low: {
    tier: 'low',
    lightmapScale: 0.25,
    weatherDensityMultiplier: 0.35,
    maxParticles: 180,
    fogRayCount: 64,
  },
};

/**
 * Adaptive FPS quality controller monitoring rolling frame times and scaling
 * lighting resolution, weather density, particle caps, and LOS ray counts.
 */
export class QualityManager {
  public autoAdjust = true;
  private tier: QualityTier = 'high';
  private emaFrameMs = 16.67;
  private cooldown = 0;

  public getTier(): QualityTier {
    return this.tier;
  }

  public getSettings(): QualitySettings {
    return TIER_PRESETS[this.tier];
  }

  public setTier(tier: QualityTier): void {
    this.tier = tier;
  }

  public getAverageFps(): number {
    return this.emaFrameMs > 0.1 ? 1000 / this.emaFrameMs : 60;
  }

  public update(dtSeconds: number): QualitySettings {
    if (!this.autoAdjust) return this.getSettings();

    const frameMs = Math.max(1, Math.min(200, dtSeconds * 1000));
    this.emaFrameMs = this.emaFrameMs * 0.92 + frameMs * 0.08;

    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dtSeconds);
      return this.getSettings();
    }

    if (this.emaFrameMs > 27 && this.tier === 'high') {
      // Below ~37 FPS -> step down to medium
      this.tier = 'medium';
      this.cooldown = 3.0;
    } else if (this.emaFrameMs > 36 && this.tier === 'medium') {
      // Below ~28 FPS -> step down to low
      this.tier = 'low';
      this.cooldown = 3.0;
    } else if (this.emaFrameMs < 18.5 && this.tier === 'low') {
      // Smooth ~54+ FPS -> recover to medium
      this.tier = 'medium';
      this.cooldown = 4.0;
    } else if (this.emaFrameMs < 17.5 && this.tier === 'medium') {
      // Smooth ~57+ FPS -> recover to high
      this.tier = 'high';
      this.cooldown = 4.0;
    }

    return this.getSettings();
  }
}
