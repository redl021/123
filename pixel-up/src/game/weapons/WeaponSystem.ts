import { Camera } from '../../engine/camera/Camera';
import { Renderer } from '../../engine/renderer/Renderer';
import {
  GRIP_MODS,
  MAGAZINE_MODS,
  MUZZLE_MODS,
  OPTIC_MODS,
  STOCK_MODS,
  TACTICAL_MODS,
} from './WeaponModRegistry';
import {
  AMMO_TYPES,
  AmmoSpec,
  AmmoType,
  FireMode,
  GripAttachment,
  MagazineAttachment,
  MuzzleAttachment,
  OpticAttachment,
  SpentCasing,
  StockAttachment,
  TacticalAttachment,
  WEAPON_REGISTRY,
  WeaponAttachmentSlots,
  WeaponDefinition,
} from './WeaponTypes';

export interface WeaponEffectiveStats {
  readonly id: string;
  readonly name: string;
  readonly damage: number;
  readonly recoilVertical: number;
  readonly recoilHorizontal: number;
  readonly ergonomics: number; // 0..100 rating
  readonly spreadRad: number;
  readonly magazineCapacity: number;
  readonly weightKg: number;
  readonly isSuppressed: boolean;
  readonly hasLaser: boolean;
  readonly hasFlashlight: boolean;
  readonly adsZoom: number;
  readonly fireInterval: number;
  readonly range: number;
}

export interface WeaponInstanceState {
  readonly definitionId: string;
  mag: number;
  reserve: number;
  currentFireMode: FireMode;
  ammoType: AmmoType;
  attachments: WeaponAttachmentSlots;
  heat: number; // 0..100 barrel temperature
  isJammed: boolean;
}

export interface WeaponFireOutput {
  fired: boolean;
  emptyClick: boolean;
  jammedClick: boolean;
  newlyJammed: boolean;
  definition: WeaponDefinition;
  ammoSpec: AmmoSpec;
  rayAngles: number[];
  recoilKickAngle: number;
  isSuppressed: boolean;
  screenShakeTrauma: number;
  casingCreated: SpentCasing | null;
}

export interface WeaponHudEntry {
  id: string;
  slot: number;
  name: string;
  shortName: string;
  category: string;
  caliber: string;
  mag: number;
  magazineSize: number;
  reserve: number;
  fireMode: FireMode;
  supportedFireModes: readonly FireMode[];
  ammoType: AmmoType;
  ammoSpec: AmmoSpec;
  active: boolean;
  isSuppressed: boolean;
  hasOptic: boolean;
  hasLaser: boolean;
  hasFlashlight: boolean;
  heat: number;
  isJammed: boolean;
  attachments: WeaponAttachmentSlots;
  stats: WeaponEffectiveStats;
}

export class WeaponSystem {
  private activeId = 'smg';
  private fireCooldown = 0;
  private burstRemaining = 0;
  private burstTimer = 0;
  private burstAimAngle = 0;

  public isReloading = false;
  public reloadTimer = 0;
  public reloadTotalDuration = 1.0;
  public isTacticalReload = false;

  public isUnjamming = false;
  public unjamTimer = 0;
  public unjamDuration = 0.75;

  public isAimingDownSights = false;
  public adsAlpha = 0; // 0..1 transition for smooth aiming
  public flashlightOn = true;

  public recoilAngle = 0;
  public bloom = 0; // dynamic cone expansion

  public readonly spentCasings: SpentCasing[] = [];
  public maxCasings = 48;

  public shotsFired = 0;
  public shotsHit = 0;

  private readonly weapons: Record<string, WeaponInstanceState> = {
    smg: {
      definitionId: 'smg',
      mag: 28,
      reserve: 112,
      currentFireMode: 'auto',
      ammoType: 'fmj',
      attachments: { ...WEAPON_REGISTRY.smg.defaultAttachments },
      heat: 0,
      isJammed: false,
    },
    carbine: {
      definitionId: 'carbine',
      mag: 30,
      reserve: 90,
      currentFireMode: 'auto',
      ammoType: 'fmj',
      attachments: { ...WEAPON_REGISTRY.carbine.defaultAttachments },
      heat: 0,
      isJammed: false,
    },
    shotgun: {
      definitionId: 'shotgun',
      mag: 6,
      reserve: 24,
      currentFireMode: 'semi',
      ammoType: 'fmj',
      attachments: { ...WEAPON_REGISTRY.shotgun.defaultAttachments },
      heat: 0,
      isJammed: false,
    },
    pistol: {
      definitionId: 'pistol',
      mag: 18,
      reserve: 72,
      currentFireMode: 'semi',
      ammoType: 'ap',
      attachments: { ...WEAPON_REGISTRY.pistol.defaultAttachments },
      heat: 0,
      isJammed: false,
    },
    sniper: {
      definitionId: 'sniper',
      mag: 5,
      reserve: 20,
      currentFireMode: 'semi',
      ammoType: 'ap',
      attachments: { ...WEAPON_REGISTRY.sniper.defaultAttachments },
      heat: 0,
      isJammed: false,
    },
  };

  private readonly weaponOrder: readonly string[] = ['smg', 'carbine', 'shotgun', 'pistol', 'sniper'];

  public getActiveId(): string {
    return this.activeId;
  }

  public getActiveDefinition(): WeaponDefinition {
    return WEAPON_REGISTRY[this.activeId] ?? WEAPON_REGISTRY.smg;
  }

  public getActiveInstance(): WeaponInstanceState {
    return this.weapons[this.activeId] ?? this.weapons.smg;
  }

  public getActiveAmmoSpec(): AmmoSpec {
    const inst = this.getActiveInstance();
    return AMMO_TYPES[inst.ammoType] ?? AMMO_TYPES.fmj;
  }

  public getAttachments(weaponId: string = this.activeId): WeaponAttachmentSlots {
    const inst = this.weapons[weaponId] ?? this.getActiveInstance();
    return { ...inst.attachments };
  }

  public exportAllAttachments(): Record<string, WeaponAttachmentSlots> {
    const out: Record<string, WeaponAttachmentSlots> = {};
    for (const id of this.weaponOrder) {
      out[id] = { ...this.weapons[id].attachments };
    }
    return out;
  }

  public importAllAttachments(saved: Record<string, WeaponAttachmentSlots>): void {
    for (const id of this.weaponOrder) {
      const slots = saved[id];
      if (!slots || !this.weapons[id]) continue;
      for (const [k, v] of Object.entries(slots)) {
        if (v) {
          this.setAttachment(id, k as keyof WeaponAttachmentSlots, v);
        }
      }
    }
  }

  public toggleFlashlight(): boolean {
    this.flashlightOn = !this.flashlightOn;
    return this.flashlightOn;
  }

  public isFlashlightActive(): boolean {
    const stats = this.getWeaponEffectiveStats(this.activeId);
    return stats.hasFlashlight && this.flashlightOn;
  }

  public setAttachment(
    weaponId: string,
    slot: keyof WeaponAttachmentSlots,
    attachmentId: string,
  ): void {
    const inst = this.weapons[weaponId];
    const def = WEAPON_REGISTRY[weaponId];
    if (!inst || !def) return;

    if (slot === 'muzzle') {
      inst.attachments.muzzle = (attachmentId in MUZZLE_MODS ? attachmentId : 'none') as MuzzleAttachment;
    } else if (slot === 'optic') {
      inst.attachments.optic = (attachmentId in OPTIC_MODS ? attachmentId : 'none') as OpticAttachment;
    } else if (slot === 'grip') {
      inst.attachments.grip = (attachmentId in GRIP_MODS ? attachmentId : 'none') as GripAttachment;
    } else if (slot === 'tactical') {
      inst.attachments.tactical = (attachmentId in TACTICAL_MODS ? attachmentId : 'none') as TacticalAttachment;
    } else if (slot === 'magazine') {
      inst.attachments.magazine = (attachmentId in MAGAZINE_MODS ? attachmentId : 'standard') as MagazineAttachment;
    } else if (slot === 'stock') {
      inst.attachments.stock = (attachmentId in STOCK_MODS ? attachmentId : 'none') as StockAttachment;
    }

    const maxCap = this.getEffectiveMagazineSize(def, inst);
    if (inst.mag > maxCap) {
      const overflow = inst.mag - maxCap;
      inst.mag = maxCap;
      inst.reserve += overflow;
    }
  }

  public resetAttachments(weaponId: string, preset: 'bare' | 'stock' | 'max'): void {
    const inst = this.weapons[weaponId];
    const def = WEAPON_REGISTRY[weaponId];
    if (!inst || !def) return;

    if (preset === 'bare') {
      inst.attachments = {
        muzzle: 'none',
        optic: 'none',
        grip: 'none',
        tactical: 'none',
        magazine: 'standard',
        stock: 'none',
      };
    } else if (preset === 'stock') {
      inst.attachments = { ...def.defaultAttachments };
    } else if (preset === 'max') {
      inst.attachments = {
        muzzle: 'suppressor',
        optic: def.category === 'sniper_rifle' ? 'scope4x' : 'reflex',
        grip: 'foregrip_vertical',
        tactical: 'laser_pointer',
        magazine: def.category === 'shotgun' ? 'standard' : 'extended',
        stock: 'tactical_buffer',
      };
    }

    const maxCap = this.getEffectiveMagazineSize(def, inst);
    if (inst.mag > maxCap) {
      const overflow = inst.mag - maxCap;
      inst.mag = maxCap;
      inst.reserve += overflow;
    }
  }

  public getWeaponEffectiveStats(weaponId: string = this.activeId): WeaponEffectiveStats {
    const def = WEAPON_REGISTRY[weaponId] ?? WEAPON_REGISTRY.smg;
    const inst = this.weapons[weaponId] ?? this.weapons.smg;

    const muzzleDef = MUZZLE_MODS[inst.attachments.muzzle ?? 'none'] ?? MUZZLE_MODS.none;
    const opticDef = OPTIC_MODS[inst.attachments.optic ?? 'none'] ?? OPTIC_MODS.none;
    const gripDef = GRIP_MODS[inst.attachments.grip ?? 'none'] ?? GRIP_MODS.none;
    const tacticalDef = TACTICAL_MODS[inst.attachments.tactical ?? 'none'] ?? TACTICAL_MODS.none;
    const magDef = MAGAZINE_MODS[inst.attachments.magazine ?? 'standard'] ?? MAGAZINE_MODS.standard;
    const stockDef = STOCK_MODS[inst.attachments.stock ?? 'none'] ?? STOCK_MODS.none;

    const recoilVertMod =
      muzzleDef.recoilVerticalMod *
      gripDef.recoilVerticalMod *
      stockDef.recoilVerticalMod *
      magDef.recoilVerticalMod;

    const recoilHorizMod =
      muzzleDef.recoilHorizontalMod *
      gripDef.recoilHorizontalMod *
      stockDef.recoilHorizontalMod *
      magDef.recoilHorizontalMod;

    const ergoMult =
      muzzleDef.ergonomicsMod *
      opticDef.ergonomicsMod *
      gripDef.ergonomicsMod *
      tacticalDef.ergonomicsMod *
      magDef.ergonomicsMod *
      stockDef.ergonomicsMod;

    const spreadMult =
      muzzleDef.spreadMod *
      opticDef.spreadMod *
      gripDef.spreadMod *
      tacticalDef.spreadMod *
      magDef.spreadMod *
      stockDef.spreadMod;

    const recoilVert = Number((def.recoilVertical * recoilVertMod).toFixed(4));
    const recoilHoriz = Number((def.recoilHorizontal * recoilHorizMod).toFixed(4));
    const ergoRating = Math.round(Math.min(100, Math.max(12, 58 * ergoMult)));
    const spreadRad = Number((def.baseSpreadRad * spreadMult).toFixed(4));
    const capacity = def.baseMagazineSize + magDef.capacityBonus;

    let weightExtra = 0;
    if (inst.attachments.muzzle === 'suppressor') weightExtra += 0.45;
    else if (inst.attachments.muzzle === 'compensator') weightExtra += 0.18;
    if (inst.attachments.optic === 'scope4x') weightExtra += 0.62;
    else if (inst.attachments.optic === 'reflex') weightExtra += 0.25;
    if (inst.attachments.grip === 'foregrip_vertical') weightExtra += 0.22;
    else if (inst.attachments.grip === 'foregrip_angled') weightExtra += 0.12;
    if (inst.attachments.tactical === 'laser_pointer') weightExtra += 0.14;
    else if (inst.attachments.tactical === 'flashlight') weightExtra += 0.18;
    if (inst.attachments.magazine === 'extended') weightExtra += 0.28;
    else if (inst.attachments.magazine === 'drum') weightExtra += 0.65;
    if (inst.attachments.stock === 'tactical_buffer') weightExtra += 0.35;
    else if (inst.attachments.stock === 'standard') weightExtra += 0.3;

    const weightKg = Number((def.baseWeightKg + weightExtra).toFixed(2));
    const adsZoom = Number((def.adsZoom * (opticDef.adsZoomMod ?? 1.0)).toFixed(2));

    return {
      id: def.id,
      name: def.name,
      damage: def.baseDamage,
      recoilVertical: recoilVert,
      recoilHorizontal: recoilHoriz,
      ergonomics: ergoRating,
      spreadRad,
      magazineCapacity: capacity,
      weightKg,
      isSuppressed: Boolean(muzzleDef.isSuppressed),
      hasLaser: Boolean(tacticalDef.hasLaser),
      hasFlashlight: inst.attachments.tactical === 'flashlight',
      adsZoom,
      fireInterval: def.fireInterval,
      range: def.range,
    };
  }

  public getEffectiveMagazineSize(def: WeaponDefinition, inst: WeaponInstanceState): number {
    const magDef = MAGAZINE_MODS[inst.attachments.magazine ?? 'standard'] ?? MAGAZINE_MODS.standard;
    return def.baseMagazineSize + magDef.capacityBonus;
  }

  public setAimingDownSights(isAiming: boolean): void {
    this.isAimingDownSights = isAiming;
  }

  public switchWeapon(id: string): boolean {
    if (!this.weapons[id] || this.activeId === id) return false;
    this.activeId = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.isUnjamming = false;
    this.unjamTimer = 0;
    this.burstRemaining = 0;
    this.fireCooldown = Math.min(this.fireCooldown, 0.15);
    this.recoilAngle = 0;
    return true;
  }

  public cycleWeapon(direction: 1 | -1): boolean {
    const currentIndex = this.weaponOrder.indexOf(this.activeId);
    if (currentIndex === -1) return false;
    const nextIndex = (currentIndex + direction + this.weaponOrder.length) % this.weaponOrder.length;
    return this.switchWeapon(this.weaponOrder[nextIndex]);
  }

  public toggleFireMode(): FireMode {
    const def = this.getActiveDefinition();
    const inst = this.getActiveInstance();
    if (def.supportedFireModes.length <= 1) return inst.currentFireMode;

    const currentIdx = def.supportedFireModes.indexOf(inst.currentFireMode);
    const nextIdx = (currentIdx + 1) % def.supportedFireModes.length;
    inst.currentFireMode = def.supportedFireModes[nextIdx];
    this.burstRemaining = 0;
    return inst.currentFireMode;
  }

  public cycleAmmoType(): AmmoType {
    const inst = this.getActiveInstance();
    const types: AmmoType[] = ['fmj', 'ap', 'hp'];
    const currentIdx = types.indexOf(inst.ammoType);
    const nextIdx = (currentIdx + 1) % types.length;
    inst.ammoType = types[nextIdx];
    return inst.ammoType;
  }

  public startClearJam(): boolean {
    const inst = this.getActiveInstance();
    if (!inst.isJammed || this.isUnjamming || this.isReloading) return false;
    const stats = this.getWeaponEffectiveStats(this.activeId);
    this.isUnjamming = true;
    this.unjamTimer = 0;
    // Higher ergonomics clears jams faster
    this.unjamDuration = Math.max(0.45, 0.9 - (stats.ergonomics / 100) * 0.35);
    this.burstRemaining = 0;
    return true;
  }

  public startReload(speedMultiplier = 1.0): boolean {
    const inst = this.getActiveInstance();
    if (inst.isJammed) {
      return this.startClearJam();
    }
    if (this.isReloading || this.isUnjamming) return false;
    const def = this.getActiveDefinition();
    const maxMag = this.getEffectiveMagazineSize(def, inst);

    if (inst.mag >= maxMag || inst.reserve <= 0) {
      return false;
    }

    this.isTacticalReload = inst.mag > 0;
    const baseDur = this.isTacticalReload
      ? def.tacticalReloadDuration
      : def.dryReloadDuration;
    this.reloadTotalDuration = Number((baseDur / Math.max(0.6, speedMultiplier)).toFixed(3));
    this.isReloading = true;
    this.reloadTimer = 0;
    this.burstRemaining = 0;
    return true;
  }

  private finishReload(): void {
    const def = this.getActiveDefinition();
    const inst = this.getActiveInstance();
    const maxMag = this.getEffectiveMagazineSize(def, inst);
    const needed = maxMag - inst.mag;
    const transfer = Math.min(needed, inst.reserve);

    inst.mag += transfer;
    inst.reserve -= transfer;
    this.isReloading = false;
    this.reloadTimer = 0;
  }

  public update(dt: number, isSprinting: boolean, _isMoving: boolean): void {
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }

    // Cool down all weapon barrels continuously
    for (const id of this.weaponOrder) {
      const w = this.weapons[id];
      if (w.heat > 0) {
        const coolRate = w.attachments.muzzle === 'suppressor' ? 12 : 16;
        w.heat = Math.max(0, w.heat - coolRate * dt);
      }
    }

    // ADS transition (higher ergonomics = faster ADS aim-down-sights transition)
    const stats = this.getWeaponEffectiveStats(this.activeId);
    const targetAds = this.isAimingDownSights && !isSprinting ? 1 : 0;
    const adsSpeed = 5.5 + (stats.ergonomics / 100) * 9.5;
    this.adsAlpha += (targetAds - this.adsAlpha) * Math.min(1, dt * adsSpeed);

    // Recoil recovery
    const def = this.getActiveDefinition();
    const recoveryRate = def.recoilRecoverySpeed * (this.isAimingDownSights ? 1.4 : 1.0);
    if (Math.abs(this.recoilAngle) > 1e-4) {
      this.recoilAngle += (0 - this.recoilAngle) * Math.min(1, dt * recoveryRate);
    } else {
      this.recoilAngle = 0;
    }

    // Bloom decay
    const bloomDecayRate = 12 * (this.isAimingDownSights ? 1.5 : 1.0);
    this.bloom = Math.max(0, this.bloom - bloomDecayRate * dt);

    // Unjam progress
    if (this.isUnjamming) {
      this.unjamTimer += dt;
      if (this.unjamTimer >= this.unjamDuration) {
        this.isUnjamming = false;
        this.unjamTimer = 0;
        const inst = this.getActiveInstance();
        inst.isJammed = false;
        inst.heat = Math.max(0, inst.heat - 18);
      }
    }

    // Reload progress
    if (this.isReloading) {
      this.reloadTimer += dt;
      if (this.reloadTimer >= this.reloadTotalDuration) {
        this.finishReload();
      }
    }

    // Burst-3 progression
    if (this.burstRemaining > 0 && !this.isReloading && !this.isUnjamming) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.fireBurstBullet();
      }
    }

    // Update spent brass casings physics
    for (let i = this.spentCasings.length - 1; i >= 0; i--) {
      const c = this.spentCasings[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.spentCasings.splice(i, 1);
        continue;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rotation += c.vRot * dt;
      c.vx *= Math.exp(-6.5 * dt);
      c.vy *= Math.exp(-6.5 * dt);
      c.vRot *= Math.exp(-7.0 * dt);
    }
  }

  public tryFire(
    originX: number,
    originY: number,
    aimAngle: number,
    isSprinting: boolean,
    rng: () => number = Math.random,
  ): WeaponFireOutput {
    const def = this.getActiveDefinition();
    const inst = this.getActiveInstance();
    const ammo = this.getActiveAmmoSpec();
    const isSuppressed = inst.attachments.muzzle === 'suppressor';

    if (this.isReloading || this.isUnjamming || this.fireCooldown > 0) {
      return {
        fired: false,
        emptyClick: false,
        jammedClick: false,
        newlyJammed: false,
        definition: def,
        ammoSpec: ammo,
        rayAngles: [],
        recoilKickAngle: 0,
        isSuppressed,
        screenShakeTrauma: 0,
        casingCreated: null,
      };
    }

    if (inst.isJammed) {
      this.fireCooldown = 0.22;
      return {
        fired: false,
        emptyClick: false,
        jammedClick: true,
        newlyJammed: false,
        definition: def,
        ammoSpec: ammo,
        rayAngles: [],
        recoilKickAngle: 0,
        isSuppressed,
        screenShakeTrauma: 0,
        casingCreated: null,
      };
    }

    if (inst.mag <= 0) {
      this.fireCooldown = 0.22;
      return {
        fired: false,
        emptyClick: true,
        jammedClick: false,
        newlyJammed: false,
        definition: def,
        ammoSpec: ammo,
        rayAngles: [],
        recoilKickAngle: 0,
        isSuppressed,
        screenShakeTrauma: 0,
        casingCreated: null,
      };
    }

    // Rare jam check when barrel heat > 82%
    if (inst.heat >= 82) {
      const jamProb = (inst.heat - 80) * 0.009; // up to ~18% at 100 heat
      if (rng() < jamProb) {
        inst.isJammed = true;
        this.fireCooldown = 0.25;
        this.burstRemaining = 0;
        return {
          fired: false,
          emptyClick: false,
          jammedClick: true,
          newlyJammed: true,
          definition: def,
          ammoSpec: ammo,
          rayAngles: [],
          recoilKickAngle: 0,
          isSuppressed,
          screenShakeTrauma: 0.04,
          casingCreated: null,
        };
      }
    }

    if (inst.currentFireMode === 'burst3') {
      this.burstRemaining = Math.min(inst.mag, 3);
      this.burstAimAngle = aimAngle;
      return this.fireBurstBullet(originX, originY, isSprinting, rng);
    }

    return this.executeSingleShot(originX, originY, aimAngle, isSprinting, rng);
  }

  private fireBurstBullet(
    originX = 0,
    originY = 0,
    isSprinting = false,
    rng: () => number = Math.random,
  ): WeaponFireOutput {
    const def = this.getActiveDefinition();
    const inst = this.getActiveInstance();
    const ammo = this.getActiveAmmoSpec();
    const isSuppressed = inst.attachments.muzzle === 'suppressor';

    if (inst.mag <= 0 || this.burstRemaining <= 0 || inst.isJammed) {
      this.burstRemaining = 0;
      return {
        fired: false,
        emptyClick: false,
        jammedClick: inst.isJammed,
        newlyJammed: false,
        definition: def,
        ammoSpec: ammo,
        rayAngles: [],
        recoilKickAngle: 0,
        isSuppressed,
        screenShakeTrauma: 0,
        casingCreated: null,
      };
    }

    this.burstRemaining -= 1;
    this.burstTimer = 0.07;
    return this.executeSingleShot(originX, originY, this.burstAimAngle, isSprinting, rng);
  }

  private executeSingleShot(
    originX: number,
    originY: number,
    aimAngle: number,
    isSprinting: boolean,
    rng: () => number,
  ): WeaponFireOutput {
    const def = this.getActiveDefinition();
    const inst = this.getActiveInstance();
    const ammo = this.getActiveAmmoSpec();
    const stats = this.getWeaponEffectiveStats(this.activeId);

    inst.mag -= 1;
    this.fireCooldown = def.fireInterval;
    this.shotsFired += 1;

    // Accumulate barrel heat (suppressors retain slightly more heat)
    const heatPerShot =
      def.category === 'shotgun'
        ? 11
        : def.category === 'sniper_rifle'
          ? 14
          : def.category === 'assault_rifle'
            ? 4.4
            : 3.1;
    const suppHeatMul = stats.isSuppressed ? 1.18 : 1.0;
    inst.heat = Math.min(100, inst.heat + heatPerShot * suppHeatMul);

    const laserBonus = inst.attachments.tactical === 'laser_pointer' ? 0.6 : 1.0;
    const isSuppressed = stats.isSuppressed;

    const adsFactor = 1 - (1 - def.adsSpreadMultiplier) * this.adsAlpha;
    const sprintFactor = isSprinting ? 1.75 : 1.0;
    const overheatSpreadBonus = inst.heat > 70 ? (inst.heat - 70) * 0.0012 : 0;
    const effectiveSpread =
      stats.spreadRad * adsFactor * sprintFactor * laserBonus + this.bloom + overheatSpreadBonus;

    const kickSign = rng() > 0.5 ? 1 : -1;
    const kickAngle = rng() * stats.recoilHorizontal * kickSign + stats.recoilVertical;
    this.recoilAngle += kickAngle;
    this.bloom = Math.min(0.12, this.bloom + 0.018 * adsFactor);

    const rayAngles: number[] = [];
    for (let i = 0; i < def.pellets; i++) {
      const spreadOffset = (rng() - 0.5) * 2 * effectiveSpread;
      rayAngles.push(aimAngle + this.recoilAngle * 0.35 + spreadOffset);
    }

    const casing = this.spawnCasing(originX, originY, aimAngle, def, rng);
    const shake = (def.impulse / 1200) * (isSuppressed ? 0.65 : 1.0);

    return {
      fired: true,
      emptyClick: false,
      jammedClick: false,
      newlyJammed: false,
      definition: def,
      ammoSpec: ammo,
      rayAngles,
      recoilKickAngle: kickAngle,
      isSuppressed,
      screenShakeTrauma: shake,
      casingCreated: casing,
    };
  }

  private spawnCasing(
    x: number,
    y: number,
    aimAngle: number,
    def: WeaponDefinition,
    rng: () => number,
  ): SpentCasing {
    const ejectAngle = aimAngle + Math.PI * 0.5 + (rng() - 0.5) * 0.45;
    const ejectSpeed = 85 + rng() * 95;

    const isShotgun = def.category === 'shotgun';
    const isSniper = def.category === 'sniper_rifle';

    const casing: SpentCasing = {
      x,
      y,
      vx: Math.cos(ejectAngle) * ejectSpeed,
      vy: Math.sin(ejectAngle) * ejectSpeed,
      rotation: rng() * Math.PI * 2,
      vRot: (rng() - 0.5) * 36,
      life: 2.5 + rng() * 1.5,
      maxLife: 4.0,
      color: isShotgun ? '#e06354' : isSniper ? '#c5a059' : '#ebb03c',
      width: isShotgun ? 4.5 : isSniper ? 3.5 : 2.5,
      height: isShotgun ? 7.5 : isSniper ? 6.5 : 4.5,
    };

    if (this.spentCasings.length >= this.maxCasings) {
      this.spentCasings.shift();
    }
    this.spentCasings.push(casing);
    return casing;
  }

  public grantAmmoResupply(fraction: number): void {
    for (const key of Object.keys(this.weapons)) {
      const def = WEAPON_REGISTRY[key];
      const inst = this.weapons[key];
      if (!def || !inst) continue;
      const add = Math.round(def.maxReserve * fraction);
      inst.reserve = Math.min(def.maxReserve, inst.reserve + add);
    }
  }

  public getAdsCameraLookahead(aimAngle: number): { x: number; y: number; zoomModifier: number } {
    if (this.adsAlpha <= 0.01) {
      return { x: 0, y: 0, zoomModifier: 1.0 };
    }
    const def = this.getActiveDefinition();
    const stats = this.getWeaponEffectiveStats(this.activeId);
    const dist = def.adsLookaheadDistance * this.adsAlpha;
    const zoomMod = 1 + (stats.adsZoom - 1) * this.adsAlpha;

    return {
      x: Math.cos(aimAngle) * dist,
      y: Math.sin(aimAngle) * dist,
      zoomModifier: zoomMod,
    };
  }

  /**
   * Batched casing renderer: eliminates per-casing renderer.drawRect save/restore overhead.
   */
  public renderCasings(renderer: Renderer, camera: Camera): void {
    if (this.spentCasings.length === 0) return;
    const ctx = renderer.getContext();
    const prevAlpha = ctx.globalAlpha;
    let lastColor = '';

    for (let i = 0; i < this.spentCasings.length; i++) {
      const c = this.spentCasings[i];
      if (!camera.isRectVisible(c.x - 8, c.y - 8, c.x + 8, c.y + 8)) continue;

      ctx.globalAlpha = Math.min(1, c.life / 0.8) * 0.85;
      if (c.color !== lastColor) {
        ctx.fillStyle = c.color;
        lastColor = c.color;
      }
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rotation);
      ctx.fillRect(-c.width * 0.5, -c.height * 0.5, c.width, c.height);
      ctx.rotate(-c.rotation);
      ctx.translate(-c.x, -c.y);
    }

    ctx.globalAlpha = prevAlpha;
  }

  public getHudSnapshot(): {
    active: WeaponHudEntry;
    entries: WeaponHudEntry[];
    isReloading: boolean;
    reloadProgress: number;
    reloadTotalDuration: number;
    isTacticalReload: boolean;
    isUnjamming: boolean;
    unjamProgress: number;
    unjamDuration: number;
    isAimingDownSights: boolean;
    adsAlpha: number;
    flashlightOn: boolean;
    shotsFired: number;
    shotsHit: number;
  } {
    const entries: WeaponHudEntry[] = this.weaponOrder.map((id) => {
      const def = WEAPON_REGISTRY[id] ?? WEAPON_REGISTRY.smg;
      const inst = this.weapons[id] ?? this.weapons.smg;
      const ammo = AMMO_TYPES[inst.ammoType] ?? AMMO_TYPES.fmj;
      const maxMag = this.getEffectiveMagazineSize(def, inst);
      const stats = this.getWeaponEffectiveStats(id);

      return {
        id: def.id,
        slot: def.slot,
        name: def.name,
        shortName: def.shortName,
        category: def.category,
        caliber: def.caliber,
        mag: inst.mag,
        magazineSize: maxMag,
        reserve: inst.reserve,
        fireMode: inst.currentFireMode,
        supportedFireModes: def.supportedFireModes,
        ammoType: inst.ammoType,
        ammoSpec: ammo,
        active: def.id === this.activeId,
        isSuppressed: stats.isSuppressed,
        hasOptic: Boolean(inst.attachments.optic && inst.attachments.optic !== 'none' && inst.attachments.optic !== 'iron_sights'),
        hasLaser: stats.hasLaser,
        hasFlashlight: stats.hasFlashlight,
        heat: Math.round(inst.heat),
        isJammed: inst.isJammed,
        attachments: { ...inst.attachments },
        stats,
      };
    });

    const active = entries.find((e) => e.active) ?? entries[0];

    return {
      active,
      entries,
      isReloading: this.isReloading,
      reloadProgress: this.reloadTimer,
      reloadTotalDuration: this.reloadTotalDuration,
      isTacticalReload: this.isTacticalReload,
      isUnjamming: this.isUnjamming,
      unjamProgress: this.unjamTimer,
      unjamDuration: this.unjamDuration,
      isAimingDownSights: this.isAimingDownSights,
      adsAlpha: this.adsAlpha,
      flashlightOn: this.flashlightOn,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
    };
  }
}
