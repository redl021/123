export type WeaponCategory = 'smg' | 'assault_rifle' | 'shotgun' | 'pistol' | 'sniper_rifle';

export type FireMode = 'auto' | 'semi' | 'burst3';

export type AmmoType = 'fmj' | 'ap' | 'hp';

export interface AmmoSpec {
  readonly type: AmmoType;
  readonly name: string;
  readonly shortName: string;
  readonly color: string;
  readonly damageMultiplier: number;
  readonly armorPenetrationMultiplier: number;
  readonly description: string;
}

export const AMMO_TYPES: Record<AmmoType, AmmoSpec> = {
  fmj: {
    type: 'fmj',
    name: 'Стандарт (FMJ)',
    shortName: 'FMJ',
    color: '#ebb03c',
    damageMultiplier: 1.0,
    armorPenetrationMultiplier: 1.0,
    description: 'Сбалансированный армейский патрон со свинцовым сердечником.',
  },
  ap: {
    type: 'ap',
    name: 'Бронебойные (AP)',
    shortName: 'AP',
    color: '#8fe0ff',
    damageMultiplier: 0.9,
    armorPenetrationMultiplier: 1.85,
    description: 'Закалённый стальной сердечник, пробивающий тяжёлые бронежилеты.',
  },
  hp: {
    type: 'hp',
    name: 'Экспансивные (HP)',
    shortName: 'HP',
    color: '#e06354',
    damageMultiplier: 1.35,
    armorPenetrationMultiplier: 0.5,
    description: 'Максимальный гидродинамический шок по небронированным целям.',
  },
};

export type MuzzleAttachment = 'none' | 'flash_hider' | 'compensator' | 'suppressor';
export type OpticAttachment = 'none' | 'iron_sights' | 'reflex' | 'scope4x';
export type GripAttachment = 'none' | 'foregrip_vertical' | 'foregrip_angled';
export type TacticalAttachment = 'none' | 'laser_pointer' | 'flashlight';
export type MagazineAttachment = 'standard' | 'extended' | 'drum';
export type StockAttachment = 'none' | 'standard' | 'tactical_buffer';

export interface WeaponAttachmentSlots {
  muzzle?: MuzzleAttachment;
  optic?: OpticAttachment;
  grip?: GripAttachment;
  tactical?: TacticalAttachment;
  magazine?: MagazineAttachment;
  stock?: StockAttachment;
}

export interface WeaponDefinition {
  readonly id: string;
  readonly slot: 1 | 2 | 3 | 4 | 5;
  readonly name: string;
  readonly shortName: string;
  readonly category: WeaponCategory;
  readonly caliber: string;
  readonly supportedFireModes: readonly FireMode[];
  readonly defaultFireMode: FireMode;
  readonly baseDamage: number;
  readonly pellets: number;
  readonly baseSpreadRad: number;
  readonly adsSpreadMultiplier: number;
  readonly fireInterval: number;
  readonly range: number;
  readonly baseMagazineSize: number;
  readonly maxReserve: number;
  readonly tacticalReloadDuration: number;
  readonly dryReloadDuration: number;
  readonly recoilVertical: number;
  readonly recoilHorizontal: number;
  readonly recoilRecoverySpeed: number;
  readonly impulse: number;
  readonly tracerColor: string;
  readonly adsZoom: number;
  readonly adsLookaheadDistance: number;
  readonly baseWeightKg: number;
  readonly defaultAttachments: WeaponAttachmentSlots;
}

export const WEAPON_REGISTRY: Record<string, WeaponDefinition> = {
  smg: {
    id: 'smg',
    slot: 1,
    name: 'ПП «Вектор-9»',
    shortName: 'Вектор-9',
    category: 'smg',
    caliber: '9×19 мм 7Н21',
    supportedFireModes: ['auto', 'burst3'],
    defaultFireMode: 'auto',
    baseDamage: 18,
    pellets: 1,
    baseSpreadRad: 0.052,
    adsSpreadMultiplier: 0.28,
    fireInterval: 0.09,
    range: 540,
    baseMagazineSize: 28,
    maxReserve: 140,
    tacticalReloadDuration: 1.05,
    dryReloadDuration: 1.35,
    recoilVertical: 0.038,
    recoilHorizontal: 0.024,
    recoilRecoverySpeed: 8.5,
    impulse: 180,
    tracerColor: '#ebb03c',
    adsZoom: 1.12,
    adsLookaheadDistance: 130,
    baseWeightKg: 2.7,
    defaultAttachments: {
      muzzle: 'flash_hider',
      optic: 'iron_sights',
      grip: 'none',
      tactical: 'laser_pointer',
      magazine: 'standard',
      stock: 'tactical_buffer',
    },
  },
  carbine: {
    id: 'carbine',
    slot: 2,
    name: 'Карабин «АК-Сектор»',
    shortName: 'АК-Сектор',
    category: 'assault_rifle',
    caliber: '5.45×39 мм БП',
    supportedFireModes: ['auto', 'semi'],
    defaultFireMode: 'auto',
    baseDamage: 34,
    pellets: 1,
    baseSpreadRad: 0.024,
    adsSpreadMultiplier: 0.2,
    fireInterval: 0.16,
    range: 720,
    baseMagazineSize: 30,
    maxReserve: 120,
    tacticalReloadDuration: 1.25,
    dryReloadDuration: 1.6,
    recoilVertical: 0.054,
    recoilHorizontal: 0.032,
    recoilRecoverySpeed: 7.0,
    impulse: 280,
    tracerColor: '#8fe0ff',
    adsZoom: 1.2,
    adsLookaheadDistance: 170,
    baseWeightKg: 3.4,
    defaultAttachments: {
      muzzle: 'compensator',
      optic: 'reflex',
      grip: 'foregrip_vertical',
      tactical: 'flashlight',
      magazine: 'standard',
      stock: 'standard',
    },
  },
  shotgun: {
    id: 'shotgun',
    slot: 3,
    name: 'Дробовик «Бастион-12»',
    shortName: 'Бастион-12',
    category: 'shotgun',
    caliber: '12/70 Картечь 8.5мм',
    supportedFireModes: ['semi'],
    defaultFireMode: 'semi',
    baseDamage: 17,
    pellets: 6,
    baseSpreadRad: 0.22,
    adsSpreadMultiplier: 0.45,
    fireInterval: 0.65,
    range: 380,
    baseMagazineSize: 6,
    maxReserve: 36,
    tacticalReloadDuration: 1.35,
    dryReloadDuration: 1.75,
    recoilVertical: 0.12,
    recoilHorizontal: 0.045,
    recoilRecoverySpeed: 4.8,
    impulse: 190,
    tracerColor: '#e06354',
    adsZoom: 1.08,
    adsLookaheadDistance: 110,
    baseWeightKg: 3.8,
    defaultAttachments: {
      muzzle: 'none',
      optic: 'iron_sights',
      grip: 'none',
      tactical: 'flashlight',
      magazine: 'standard',
      stock: 'none',
    },
  },
  pistol: {
    id: 'pistol',
    slot: 4,
    name: 'Пистолет «Гюрза-9»',
    shortName: 'Гюрза-9',
    category: 'pistol',
    caliber: '9×21 мм СП-10',
    supportedFireModes: ['semi'],
    defaultFireMode: 'semi',
    baseDamage: 26,
    pellets: 1,
    baseSpreadRad: 0.035,
    adsSpreadMultiplier: 0.25,
    fireInterval: 0.22,
    range: 480,
    baseMagazineSize: 18,
    maxReserve: 90,
    tacticalReloadDuration: 0.85,
    dryReloadDuration: 1.1,
    recoilVertical: 0.042,
    recoilHorizontal: 0.018,
    recoilRecoverySpeed: 9.5,
    impulse: 160,
    tracerColor: '#5ea87b',
    adsZoom: 1.1,
    adsLookaheadDistance: 120,
    baseWeightKg: 0.95,
    defaultAttachments: {
      muzzle: 'suppressor',
      optic: 'iron_sights',
      grip: 'none',
      tactical: 'laser_pointer',
      magazine: 'standard',
      stock: 'none',
    },
  },
  sniper: {
    id: 'sniper',
    slot: 5,
    name: 'Винтовка «СВ-Призрак»',
    shortName: 'СВ-Призрак',
    category: 'sniper_rifle',
    caliber: '7.62×54 мм R СН',
    supportedFireModes: ['semi'],
    defaultFireMode: 'semi',
    baseDamage: 85,
    pellets: 1,
    baseSpreadRad: 0.012,
    adsSpreadMultiplier: 0.12,
    fireInterval: 1.1,
    range: 960,
    baseMagazineSize: 5,
    maxReserve: 25,
    tacticalReloadDuration: 1.6,
    dryReloadDuration: 2.1,
    recoilVertical: 0.16,
    recoilHorizontal: 0.035,
    recoilRecoverySpeed: 4.0,
    impulse: 440,
    tracerColor: '#ffffff',
    adsZoom: 1.38,
    adsLookaheadDistance: 240,
    baseWeightKg: 4.6,
    defaultAttachments: {
      muzzle: 'suppressor',
      optic: 'scope4x',
      grip: 'foregrip_angled',
      tactical: 'none',
      magazine: 'standard',
      stock: 'standard',
    },
  },
};

export interface SpentCasing {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
  height: number;
}
