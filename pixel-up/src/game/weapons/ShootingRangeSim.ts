import { WeaponSystem } from './WeaponSystem';
import { WeaponAttachmentSlots } from './WeaponTypes';

export interface RangeTarget {
  readonly id: string;
  readonly label: string;
  readonly distanceMeters: number;
  x: number; // normalized 0..1 across width
  y: number; // normalized 0..1 vertical lane
  readonly baseX: number;
  readonly moving: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  hits: number;
  lastDamage: number;
  hitFlash: number;
  respawnTimer: number;
}

export interface RangeImpactDecal {
  x: number;
  y: number;
  life: number;
  isHit: boolean;
  color: string;
}

/**
 * Isolated simulation for the Gunsmith Shooting Range tab (10м / 25м / 50м targets).
 */
export class ShootingRangeSim {
  public readonly weaponSystem = new WeaponSystem();
  public readonly targets: RangeTarget[] = [
    {
      id: 't10',
      label: '10 м (Ближняя)',
      distanceMeters: 10,
      x: 0.25,
      y: 0.58,
      baseX: 0.25,
      moving: false,
      hp: 100,
      maxHp: 100,
      armor: 20,
      hits: 0,
      lastDamage: 0,
      hitFlash: 0,
      respawnTimer: 0,
    },
    {
      id: 't25',
      label: '25 м (Средняя)',
      distanceMeters: 25,
      x: 0.54,
      y: 0.44,
      baseX: 0.54,
      moving: false,
      hp: 120,
      maxHp: 120,
      armor: 45,
      hits: 0,
      lastDamage: 0,
      hitFlash: 0,
      respawnTimer: 0,
    },
    {
      id: 't50',
      label: '50 м (Подвижная)',
      distanceMeters: 50,
      x: 0.8,
      y: 0.31,
      baseX: 0.8,
      moving: true,
      hp: 140,
      maxHp: 140,
      armor: 60,
      hits: 0,
      lastDamage: 0,
      hitFlash: 0,
      respawnTimer: 0,
    },
  ];

  public readonly decals: RangeImpactDecal[] = [];
  public nightMode = false;
  public flashlightOn = true;
  public movingTargetEnabled = true;
  public totalShots = 0;
  public totalHits = 0;
  public totalDamage = 0;
  private elapsed = 0;
  private recentDamageWindow: Array<{ time: number; dmg: number }> = [];

  public syncWeapon(weaponId: string, attachments: WeaponAttachmentSlots): void {
    this.weaponSystem.switchWeapon(weaponId);
    for (const [slot, modId] of Object.entries(attachments)) {
      if (modId) {
        this.weaponSystem.setAttachment(weaponId, slot as keyof WeaponAttachmentSlots, modId);
      }
    }
    const inst = this.weaponSystem.getActiveInstance();
    const stats = this.weaponSystem.getWeaponEffectiveStats(weaponId);
    inst.mag = stats.magazineCapacity;
    inst.reserve = 999;
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.weaponSystem.update(dt, false, false);

    // Keep infinite reserve ammo in the shooting range
    const inst = this.weaponSystem.getActiveInstance();
    if (inst.reserve < 200) {
      inst.reserve = 999;
    }

    for (const target of this.targets) {
      if (target.hitFlash > 0) {
        target.hitFlash = Math.max(0, target.hitFlash - dt);
      }
      if (target.moving && this.movingTargetEnabled) {
        target.x = target.baseX + Math.sin(this.elapsed * 1.6) * 0.1;
      } else {
        target.x = target.baseX;
      }
      if (target.hp <= 0) {
        target.respawnTimer -= dt;
        if (target.respawnTimer <= 0) {
          target.hp = target.maxHp;
          target.armor = target.distanceMeters === 50 ? 60 : target.distanceMeters === 25 ? 45 : 20;
        }
      }
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].life -= dt;
      if (this.decals[i].life <= 0) {
        this.decals.splice(i, 1);
      }
    }

    // Trim DPS window to last 2.0s
    const cutoff = this.elapsed - 2.0;
    while (this.recentDamageWindow.length > 0 && this.recentDamageWindow[0].time < cutoff) {
      this.recentDamageWindow.shift();
    }
  }

  public fireAtNormalized(aimNormX: number, aimNormY: number, rng: () => number = Math.random): {
    fired: boolean;
    jammed: boolean;
    hitTargetId: string | null;
    damageDealt: number;
  } {
    const out = this.weaponSystem.tryFire(0.5, 0.9, -Math.PI * 0.5, false, rng);
    if (out.emptyClick) {
      this.weaponSystem.startReload(1.2);
      return { fired: false, jammed: false, hitTargetId: null, damageDealt: 0 };
    }
    if (out.jammedClick) {
      return { fired: false, jammed: true, hitTargetId: null, damageDealt: 0 };
    }
    if (!out.fired) {
      return { fired: false, jammed: false, hitTargetId: null, damageDealt: 0 };
    }

    this.totalShots += 1;
    let totalShotDmg = 0;
    let hitTargetId: string | null = null;
    const ammo = this.weaponSystem.getActiveAmmoSpec();

    for (const rayAngle of out.rayAngles) {
      const deviation = rayAngle - -Math.PI * 0.5;
      const hitX = Math.max(0.03, Math.min(0.97, aimNormX + deviation * 0.45));
      const hitY = Math.max(0.08, Math.min(0.92, aimNormY + (rng() - 0.5) * 0.035));

      let matched: RangeTarget | null = null;
      for (const target of this.targets) {
        if (target.hp <= 0) continue;
        const halfW = target.distanceMeters === 10 ? 0.055 : target.distanceMeters === 25 ? 0.044 : 0.035;
        const halfH = target.distanceMeters === 10 ? 0.13 : target.distanceMeters === 25 ? 0.1 : 0.085;
        if (Math.abs(hitX - target.x) <= halfW && Math.abs(hitY - target.y) <= halfH) {
          matched = target;
          break;
        }
      }

      if (matched) {
        const isHeadshot = hitY < matched.y - 0.04;
        const mult = (isHeadshot ? 1.55 : 1.0) * ammo.damageMultiplier;
        const dmg = Math.round(out.definition.baseDamage * mult);
        matched.hp = Math.max(0, matched.hp - dmg);
        matched.hits += 1;
        matched.lastDamage = dmg;
        matched.hitFlash = 0.14;
        if (matched.hp <= 0) {
          matched.respawnTimer = 1.6;
        }
        totalShotDmg += dmg;
        hitTargetId = matched.id;
        this.totalHits += 1;
        this.totalDamage += dmg;
        this.recentDamageWindow.push({ time: this.elapsed, dmg });
        this.decals.push({
          x: hitX,
          y: hitY,
          life: 3.5,
          isHit: true,
          color: isHeadshot ? '#e06354' : '#ebb03c',
        });
      } else {
        this.decals.push({
          x: hitX,
          y: hitY,
          life: 2.5,
          isHit: false,
          color: '#6b7e73',
        });
      }
      if (this.decals.length > 48) {
        this.decals.shift();
      }
    }

    return {
      fired: true,
      jammed: false,
      hitTargetId,
      damageDealt: totalShotDmg,
    };
  }

  public getLiveDps(): number {
    let sum = 0;
    for (const item of this.recentDamageWindow) {
      sum += item.dmg;
    }
    return Math.round(sum / 2.0);
  }

  public getAccuracyPercent(): number {
    if (this.totalShots === 0) return 100;
    return Math.min(100, Math.round((this.totalHits / this.totalShots) * 100));
  }
}
