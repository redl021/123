import {
  AMMO_TYPES,
  AmmoSpec,
  AmmoType,
  FireMode,
  WeaponAttachmentSlots,
} from '../weapons/WeaponTypes';
import {
  WeaponEffectiveStats,
  WeaponFireOutput,
  WeaponSystem,
} from '../weapons/WeaponSystem';

export type WeaponId = 'smg' | 'carbine' | 'shotgun' | 'pistol' | 'sniper';
export type BleedingLevel = 'none' | 'light' | 'heavy';

export interface WeaponSpec {
  readonly id: WeaponId;
  readonly slot: 1 | 2 | 3 | 4 | 5;
  readonly name: string;
  readonly role: string;
  readonly fireMode: 'auto' | 'semi';
  readonly damage: number;
  readonly pellets: number;
  readonly spreadRad: number;
  readonly fireInterval: number;
  readonly range: number;
  readonly magazineSize: number;
  readonly maxReserve: number;
  readonly reloadDuration: number;
  readonly impulse: number;
  readonly tracerColor: string;
}

export const OPERATOR_WEAPONS: Record<WeaponId, WeaponSpec> = {
  smg: {
    id: 'smg',
    slot: 1,
    name: 'ПП «Вектор-9»',
    role: 'Очередь · Ближний бой',
    fireMode: 'auto',
    damage: 18,
    pellets: 1,
    spreadRad: 0.052,
    fireInterval: 0.09,
    range: 540,
    magazineSize: 28,
    maxReserve: 140,
    reloadDuration: 1.05,
    impulse: 180,
    tracerColor: '#ebb03c',
  },
  carbine: {
    id: 'carbine',
    slot: 2,
    name: 'Карабин «АК-Сектор»',
    role: 'Точный · Средняя дистанция',
    fireMode: 'auto',
    damage: 34,
    pellets: 1,
    spreadRad: 0.024,
    fireInterval: 0.16,
    range: 720,
    magazineSize: 30,
    maxReserve: 120,
    reloadDuration: 1.25,
    impulse: 280,
    tracerColor: '#8fe0ff',
  },
  shotgun: {
    id: 'shotgun',
    slot: 3,
    name: 'Дробовик «Бастион-12»',
    role: '6 дробинок · Мощный импульс',
    fireMode: 'semi',
    damage: 17,
    pellets: 6,
    spreadRad: 0.22,
    fireInterval: 0.65,
    range: 380,
    magazineSize: 6,
    maxReserve: 36,
    reloadDuration: 1.35,
    impulse: 190,
    tracerColor: '#e06354',
  },
  pistol: {
    id: 'pistol',
    slot: 4,
    name: 'Пистолет «Гюрза-9»',
    role: 'Компактный · Бесшумный',
    fireMode: 'semi',
    damage: 26,
    pellets: 1,
    spreadRad: 0.035,
    fireInterval: 0.22,
    range: 480,
    magazineSize: 18,
    maxReserve: 90,
    reloadDuration: 0.85,
    impulse: 160,
    tracerColor: '#5ea87b',
  },
  sniper: {
    id: 'sniper',
    slot: 5,
    name: 'Винтовка «СВ-Призрак»',
    role: 'Высокая точность · Пробитие',
    fireMode: 'semi',
    damage: 85,
    pellets: 1,
    spreadRad: 0.012,
    fireInterval: 1.1,
    range: 960,
    magazineSize: 5,
    maxReserve: 25,
    reloadDuration: 1.6,
    impulse: 440,
    tracerColor: '#ffffff',
  },
};

export const WEAPON_SLOT_ORDER: readonly WeaponId[] = ['smg', 'carbine', 'shotgun', 'pistol', 'sniper'];

export interface WeaponRuntimeState {
  mag: number;
  reserve: number;
}

export interface OperatorHudSnapshot {
  hp: number;
  maxHp: number;
  delayedHp: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  maxStamina: number;
  isSprinting: boolean;
  isExhausted: boolean;
  isDashing: boolean;
  dashCooldownRemaining: number;
  dashCooldownTotal: number;
  isInvulnerable: boolean;
  hitFlashActive: boolean;
  medkits: number;
  bleeding: BleedingLevel;
  fracture: boolean;
  concussionTimer: number;
  painkillerTimer: number;
  totalCarryWeightKg: number;
  moveSpeed: number;
  isDead: boolean;
  deathCause: string | null;
  activeWeaponId: WeaponId;
  activeWeaponName: string;
  activeWeaponRole: string;
  mag: number;
  magazineSize: number;
  reserve: number;
  fireMode: FireMode;
  supportedFireModes: readonly FireMode[];
  ammoType: AmmoType;
  ammoSpec: AmmoSpec;
  isAimingDownSights: boolean;
  adsAlpha: number;
  flashlightOn: boolean;
  hasFlashlight: boolean;
  heat: number;
  isJammed: boolean;
  isUnjamming: boolean;
  unjamProgress: number;
  unjamDuration: number;
  isReloading: boolean;
  reloadProgress: number;
  reloadDuration: number;
  isTacticalReload: boolean;
  shotsFired: number;
  shotsHit: number;
  damageTaken: number;
  attachments: WeaponAttachmentSlots;
  stats: WeaponEffectiveStats;
  weapons: ReadonlyArray<{
    id: WeaponId;
    slot: 1 | 2 | 3 | 4 | 5;
    name: string;
    role: string;
    mag: number;
    magazineSize: number;
    reserve: number;
    active: boolean;
    fireMode: FireMode;
    ammoType: AmmoType;
    isSuppressed: boolean;
    heat: number;
    isJammed: boolean;
    attachments: WeaponAttachmentSlots;
    stats: WeaponEffectiveStats;
  }>;
  coopPartner?: CoopPartnerHudSnapshot | null;
}

export interface CoopPartnerHudSnapshot {
  name: string;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  mag: number;
  maxMag: number;
  weaponName: string;
  status: 'following' | 'covering' | 'engaging' | 'downed';
  callout: string | null;
  kills: number;
  isDead: boolean;
}

export interface FireAttemptResult {
  fired: boolean;
  emptyClick: boolean;
  jammedClick: boolean;
  newlyJammed: boolean;
  weapon: WeaponSpec;
  rayAngles: number[];
  casingCreated?: unknown;
  recoilKickAngle?: number;
  screenShakeTrauma?: number;
  isSuppressed?: boolean;
}

export class OperatorState {
  public readonly maxHp = 100;
  public readonly maxArmor = 50;
  public readonly maxStamina = 100;

  public hp = 100;
  public delayedHp = 100;
  public armor = 50;
  public stamina = 100;
  public medkits = 2;

  // Medical trauma states
  public bleeding: BleedingLevel = 'none';
  public fracture = false;
  public concussionTimer = 0;
  public painkillerTimer = 0;

  // Inventory cargo weight in kg (set by scene from InventorySystem)
  public cargoWeightKg = 0;

  public isSprinting = false;
  public isExhausted = false;
  private staminaRegenDelay = 0;

  public readonly dashDuration = 0.18;
  public readonly dashCooldownTotal = 1.15;
  public readonly dashStaminaCost = 28;
  public dashTimer = 0;
  public dashCooldown = 0;
  public dashInvulnTimer = 0;
  public dashDirX = 1;
  public dashDirY = 0;

  public hitFlashTimer = 0;
  public hitstopTimer = 0;
  public isDead = false;
  public deathCause: string | null = null;

  public readonly weaponSystem = new WeaponSystem();
  public damageTaken = 0;

  // Compatibility getter/setters
  public get activeWeaponId(): WeaponId {
    return this.weaponSystem.getActiveId() as WeaponId;
  }

  public set activeWeaponId(val: WeaponId) {
    this.weaponSystem.switchWeapon(val);
  }

  public get isReloading(): boolean {
    return this.weaponSystem.isReloading;
  }

  public set isReloading(val: boolean) {
    this.weaponSystem.isReloading = val;
  }

  public get reloadTimer(): number {
    return this.weaponSystem.reloadTimer;
  }

  public set reloadTimer(val: number) {
    this.weaponSystem.reloadTimer = val;
  }

  public get shotsFired(): number {
    return this.weaponSystem.shotsFired;
  }

  public set shotsFired(val: number) {
    this.weaponSystem.shotsFired = val;
  }

  public get shotsHit(): number {
    return this.weaponSystem.shotsHit;
  }

  public set shotsHit(val: number) {
    this.weaponSystem.shotsHit = val;
  }

  public get weapons(): Record<WeaponId, WeaponRuntimeState> {
    const inst = this.weaponSystem.getHudSnapshot();
    const map: Partial<Record<WeaponId, WeaponRuntimeState>> = {};
    for (const e of inst.entries) {
      map[e.id as WeaponId] = {
        get mag() {
          return e.mag;
        },
        set mag(v: number) {
          e.mag = v;
        },
        get reserve() {
          return e.reserve;
        },
        set reserve(v: number) {
          e.reserve = v;
        },
      };
    }
    return map as Record<WeaponId, WeaponRuntimeState>;
  }

  public getActiveWeaponSpec(): WeaponSpec {
    return OPERATOR_WEAPONS[this.activeWeaponId] ?? OPERATOR_WEAPONS.smg;
  }

  /**
   * Computes movement speed taking into account weapon weight, cargo weight,
   * ergonomics during ADS, and medical fractures/painkillers.
   */
  public getMoveSpeed(): number {
    if (this.isDead) return 0;
    if (this.dashTimer > 0) return 680;

    const stats = this.weaponSystem.getWeaponEffectiveStats(this.activeWeaponId);
    // Default SMG stock weight is 3.19 kg -> neutral multiplier 1.0
    const weightDelta = stats.weightKg - 3.19 + this.cargoWeightKg * 0.25;
    const weightMultiplier = Math.max(0.74, Math.min(1.08, 1 - weightDelta * 0.032));
    const fractureMultiplier = this.fracture && this.painkillerTimer <= 0 ? 0.72 : 1.0;

    if (this.weaponSystem.isAimingDownSights) {
      // Higher ergonomics allows noticeably faster ADS strafing
      const ergoBonus = 1 + ((stats.ergonomics - 61) / 100) * 0.16;
      const baseAds = Math.round(195 * Math.max(0.85, ergoBonus) * weightMultiplier * fractureMultiplier);
      return this.activeWeaponId === 'sniper' && this.cargoWeightKg === 0 && !this.fracture
        ? Math.min(195, baseAds)
        : baseAds;
    }

    const base = this.isSprinting ? 425 : 285;
    return Math.round(base * weightMultiplier * fractureMultiplier);
  }

  public getTotalCarryWeightKg(): number {
    const stats = this.weaponSystem.getWeaponEffectiveStats(this.activeWeaponId);
    return Number((stats.weightKg + this.cargoWeightKg).toFixed(2));
  }

  public update(dt: number, wantsSprint: boolean, isMoving: boolean): void {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    if (this.concussionTimer > 0) {
      this.concussionTimer = Math.max(0, this.concussionTimer - dt);
    }
    if (this.painkillerTimer > 0) {
      this.painkillerTimer = Math.max(0, this.painkillerTimer - dt);
    }

    // Smooth delayed ghost HP bar
    if (this.delayedHp > this.hp) {
      this.delayedHp = Math.max(this.hp, this.delayedHp - 38 * dt);
    } else {
      this.delayedHp = this.hp;
    }

    if (this.isDead) {
      this.isSprinting = false;
      this.dashTimer = 0;
      return;
    }

    // Continuous bleeding HP drain
    if (this.bleeding !== 'none') {
      const bleedRate = this.bleeding === 'heavy' ? 3.5 : 1.5;
      this.hp = Math.max(0, this.hp - bleedRate * dt);
      if (this.hp <= 0) {
        this.hp = 0;
        this.isDead = true;
        this.deathCause = 'Кровопотеря';
        return;
      }
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
    }
    if (this.dashInvulnTimer > 0) {
      this.dashInvulnTimer = Math.max(0, this.dashInvulnTimer - dt);
    }
    if (this.dashCooldown > 0) {
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    }

    this.weaponSystem.update(dt, this.isSprinting, isMoving);

    if (this.staminaRegenDelay > 0) {
      this.staminaRegenDelay = Math.max(0, this.staminaRegenDelay - dt);
    }

    const fractureBlocksSprint = this.fracture && this.painkillerTimer <= 0;
    const canSprint =
      wantsSprint &&
      isMoving &&
      !fractureBlocksSprint &&
      this.dashTimer <= 0 &&
      !this.isExhausted &&
      !this.weaponSystem.isAimingDownSights &&
      this.stamina > 0;

    if (canSprint) {
      this.isSprinting = true;
      const stats = this.weaponSystem.getWeaponEffectiveStats(this.activeWeaponId);
      const weightDrainMul = Math.max(
        0.88,
        1 + Math.max(0, stats.weightKg - 3.2 + this.cargoWeightKg * 0.25) * 0.055,
      );
      this.stamina = Math.max(0, this.stamina - 24 * weightDrainMul * dt);
      this.staminaRegenDelay = 0.5;
      if (this.stamina <= 0.5) {
        this.stamina = 0;
        this.isExhausted = true;
        this.isSprinting = false;
      }
    } else {
      this.isSprinting = false;
      if (this.staminaRegenDelay <= 0) {
        const regenRate = isMoving ? 20 : 30;
        this.stamina = Math.min(this.maxStamina, this.stamina + regenRate * dt);
        if (this.isExhausted && this.stamina >= 22) {
          this.isExhausted = false;
        }
      }
    }
  }

  public tryDash(dirX: number, dirY: number): boolean {
    if (this.isDead) return false;
    if (this.dashCooldown > 0 || this.dashTimer > 0) return false;
    if (this.stamina < this.dashStaminaCost) return false;

    const len = Math.hypot(dirX, dirY);
    if (len < 1e-4) return false;

    this.dashDirX = dirX / len;
    this.dashDirY = dirY / len;
    this.stamina = Math.max(0, this.stamina - this.dashStaminaCost);
    this.staminaRegenDelay = 0.55;
    this.dashTimer = this.dashDuration;
    this.dashInvulnTimer = 0.22;
    this.dashCooldown = this.dashCooldownTotal;
    this.isSprinting = false;
    if (this.stamina <= 1) {
      this.isExhausted = true;
    }
    return true;
  }

  public switchWeapon(weaponId: WeaponId): boolean {
    if (this.isDead) return false;
    return this.weaponSystem.switchWeapon(weaponId);
  }

  public cycleWeapon(direction: 1 | -1): boolean {
    if (this.isDead) return false;
    return this.weaponSystem.cycleWeapon(direction);
  }

  public toggleFireMode(): FireMode {
    return this.weaponSystem.toggleFireMode();
  }

  public cycleAmmoType(): AmmoType {
    return this.weaponSystem.cycleAmmoType();
  }

  public setAimingDownSights(aiming: boolean): void {
    this.weaponSystem.setAimingDownSights(aiming);
  }

  public startReload(speedMultiplier = 1.0): boolean {
    if (this.isDead) return false;
    return this.weaponSystem.startReload(speedMultiplier);
  }

  public clearJam(): boolean {
    if (this.isDead) return false;
    return this.weaponSystem.startClearJam();
  }

  public tryFire(
    aimAngle: number,
    rng: () => number = Math.random,
    originX = 0,
    originY = 0,
  ): FireAttemptResult {
    if (this.isDead) {
      return {
        fired: false,
        emptyClick: false,
        jammedClick: false,
        newlyJammed: false,
        weapon: this.getActiveWeaponSpec(),
        rayAngles: [],
      };
    }

    const output: WeaponFireOutput = this.weaponSystem.tryFire(
      originX,
      originY,
      aimAngle,
      this.isSprinting,
      rng,
    );

    return {
      fired: output.fired,
      emptyClick: output.emptyClick,
      jammedClick: output.jammedClick,
      newlyJammed: output.newlyJammed,
      weapon: this.getActiveWeaponSpec(),
      rayAngles: output.rayAngles,
      casingCreated: output.casingCreated,
      recoilKickAngle: output.recoilKickAngle,
      screenShakeTrauma: output.screenShakeTrauma,
      isSuppressed: output.isSuppressed,
    };
  }

  public useMedkit(): { used: boolean; healed: number } {
    if (this.isDead || this.medkits <= 0) {
      return { used: false, healed: 0 };
    }
    if (this.hp >= this.maxHp && this.bleeding === 'none') {
      return { used: false, healed: 0 };
    }
    const before = this.hp;
    this.medkits -= 1;
    this.hp = Math.min(this.maxHp, this.hp + 45);
    if (this.bleeding === 'light') {
      this.bleeding = 'none';
    } else if (this.bleeding === 'heavy') {
      this.bleeding = 'light';
    }
    return { used: true, healed: Math.round(this.hp - before) };
  }

  public applyMedicalItem(itemId: string): { applied: boolean; message: string } {
    if (this.isDead) return { applied: false, message: '' };
    if (itemId === 'bandage') {
      if (this.bleeding === 'none') return { applied: false, message: 'Кровотечения нет' };
      this.bleeding = 'none';
      return { applied: true, message: 'Бинт: кровотечение остановлено' };
    }
    if (itemId === 'tourniquet') {
      if (this.bleeding === 'none') return { applied: false, message: 'Кровотечения нет' };
      this.bleeding = 'none';
      this.hp = Math.min(this.maxHp, this.hp + 10);
      return { applied: true, message: 'Жгут Эсмарха: тяжёлое кровотечение остановлено (+10 HP)' };
    }
    if (itemId === 'splint') {
      if (!this.fracture) return { applied: false, message: 'Переломов нет' };
      this.fracture = false;
      return { applied: true, message: 'Шина наложена: перелом стабилизирован' };
    }
    if (itemId === 'painkiller') {
      this.painkillerTimer = 45;
      this.concussionTimer = 0;
      return { applied: true, message: 'Анальгин: боль и контузия сняты на 45с' };
    }
    if (itemId === 'ifak') {
      if (this.hp >= this.maxHp && this.bleeding === 'none') {
        return { applied: false, message: 'Показатели здоровья в норме' };
      }
      this.hp = Math.min(this.maxHp, this.hp + 55);
      this.bleeding = 'none';
      return { applied: true, message: 'Аптечка IFAK: +55 HP и остановка кровотечения' };
    }
    return { applied: false, message: '' };
  }

  public grantResupply(params: {
    ammoFraction?: number;
    armorRepair?: number;
    medkits?: number;
  }): void {
    const frac = params.ammoFraction ?? 0;
    if (frac > 0) {
      this.weaponSystem.grantAmmoResupply(frac);
    }
    if (params.armorRepair) {
      this.armor = Math.min(this.maxArmor, this.armor + params.armorRepair);
    }
    if (params.medkits) {
      this.medkits = Math.min(4, this.medkits + params.medkits);
    }
  }

  public applyDamage(
    rawAmount: number,
    sourceLabel: string,
    rng: () => number = Math.random,
  ): { applied: boolean; hpLost: number; armorLost: number; killed: boolean; traumaApplied?: string } {
    if (this.isDead || rawAmount <= 0 || this.dashInvulnTimer > 0) {
      return { applied: false, hpLost: 0, armorLost: 0, killed: false };
    }

    let armorLost = 0;
    let hpLost = rawAmount;

    if (this.armor > 0) {
      const absorb = Math.min(this.armor, rawAmount * 0.65);
      armorLost = absorb;
      this.armor = Math.max(0, this.armor - absorb);
      hpLost = rawAmount - absorb;
    }

    this.hp = Math.max(0, this.hp - hpLost);
    this.damageTaken += Math.round(hpLost + armorLost);
    this.hitFlashTimer = 0.08;
    this.hitstopTimer = 0.04;

    // Chance of tactical trauma on solid hits
    let traumaApplied: string | undefined;
    if (this.hp > 0 && hpLost >= 8) {
      const roll = rng();
      if (roll < 0.24 && this.bleeding === 'none') {
        this.bleeding = hpLost >= 18 ? 'heavy' : 'light';
        traumaApplied = this.bleeding === 'heavy' ? 'Тяжёлое кровотечение' : 'Кровотечение';
      } else if (roll >= 0.24 && roll < 0.36 && !this.fracture && rawAmount >= 18) {
        this.fracture = true;
        traumaApplied = 'Перелом';
      }
      if (rawAmount >= 22 || sourceLabel.includes('бочк') || sourceLabel.includes('Детонац')) {
        this.concussionTimer = Math.max(this.concussionTimer, 5.5);
        traumaApplied = traumaApplied ?? 'Контузия';
      }
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.isDead = true;
      this.deathCause = sourceLabel;
      return { applied: true, hpLost, armorLost, killed: true, traumaApplied };
    }

    return { applied: true, hpLost, armorLost, killed: false, traumaApplied };
  }

  public toHudSnapshot(): OperatorHudSnapshot {
    const ws = this.weaponSystem.getHudSnapshot();
    const active = ws.active;

    return {
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      delayedHp: Math.round(this.delayedHp),
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      isSprinting: this.isSprinting,
      isExhausted: this.isExhausted,
      isDashing: this.dashTimer > 0,
      dashCooldownRemaining: this.dashCooldown,
      dashCooldownTotal: this.dashCooldownTotal,
      isInvulnerable: this.dashInvulnTimer > 0,
      hitFlashActive: this.hitFlashTimer > 0,
      medkits: this.medkits,
      bleeding: this.bleeding,
      fracture: this.fracture,
      concussionTimer: Number(this.concussionTimer.toFixed(1)),
      painkillerTimer: Number(this.painkillerTimer.toFixed(1)),
      totalCarryWeightKg: this.getTotalCarryWeightKg(),
      moveSpeed: this.getMoveSpeed(),
      isDead: this.isDead,
      deathCause: this.deathCause,
      activeWeaponId: active.id as WeaponId,
      activeWeaponName: active.name,
      activeWeaponRole: `${active.caliber} · ${active.fireMode.toUpperCase()}`,
      mag: active.mag,
      magazineSize: active.magazineSize,
      reserve: active.reserve,
      fireMode: active.fireMode,
      supportedFireModes: active.supportedFireModes,
      ammoType: active.ammoType,
      ammoSpec: active.ammoSpec,
      isAimingDownSights: ws.isAimingDownSights,
      adsAlpha: ws.adsAlpha,
      flashlightOn: ws.flashlightOn,
      hasFlashlight: active.hasFlashlight,
      heat: active.heat,
      isJammed: active.isJammed,
      isUnjamming: ws.isUnjamming,
      unjamProgress: ws.unjamProgress,
      unjamDuration: ws.unjamDuration,
      isReloading: ws.isReloading,
      reloadProgress: ws.reloadProgress,
      reloadDuration: ws.reloadTotalDuration,
      isTacticalReload: ws.isTacticalReload,
      shotsFired: ws.shotsFired,
      shotsHit: ws.shotsHit,
      damageTaken: this.damageTaken,
      attachments: active.attachments,
      stats: active.stats,
      weapons: ws.entries.map((e) => ({
        id: e.id as WeaponId,
        slot: e.slot as 1 | 2 | 3 | 4 | 5,
        name: e.name,
        role: `${e.caliber}`,
        mag: e.mag,
        magazineSize: e.magazineSize,
        reserve: e.reserve,
        active: e.active,
        fireMode: e.fireMode,
        ammoType: e.ammoType,
        isSuppressed: e.isSuppressed,
        heat: e.heat,
        isJammed: e.isJammed,
        attachments: e.attachments,
        stats: e.stats,
      })),
    };
  }

  public setWeaponAttachment(
    weaponId: string,
    slot: keyof WeaponAttachmentSlots,
    attachmentId: string,
  ): void {
    this.weaponSystem.setAttachment(weaponId, slot, attachmentId);
  }

  public resetWeaponAttachments(weaponId: string, preset: 'bare' | 'stock' | 'max'): void {
    this.weaponSystem.resetAttachments(weaponId, preset);
  }

  public getWeaponEffectiveStats(weaponId: string = this.activeWeaponId): WeaponEffectiveStats {
    return this.weaponSystem.getWeaponEffectiveStats(weaponId);
  }
}
