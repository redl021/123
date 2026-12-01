import { GridContainer, InventorySystem } from '../inventory/InventorySystem';
import {
  createSeededRng,
  generateProceduralSectorLayout,
  SECTOR_04_BOUNDS,
} from './ProceduralSectorGenerator';
import {
  ACTIVE_ATMOSPHERE_PRESETS,
  ActiveAtmosphere,
  ATMOSPHERE_META_LABELS,
  AtmospherePreset,
  DestructiblePropState,
  DoorState,
  EnemyPatrolSpawnDef,
  ExtractionPointState,
  ExtractionStatus,
  KeycardTier,
  LightSwitchState,
  MineState,
  RaidAtmosphere,
  SafeState,
  SectorLayoutPlan,
  SectorZoneDef,
  SecurityCameraState,
  TunnelHatchState,
  WatchtowerState,
  WeatherDirectorState,
} from './SectorTypes';

export {
  ACTIVE_ATMOSPHERE_PRESETS,
  ATMOSPHERE_META_LABELS,
  SECTOR_04_BOUNDS,
};
export type {
  ActiveAtmosphere,
  AtmospherePreset,
  DestructiblePropState,
  DoorState,
  EnemyPatrolSpawnDef,
  ExtractionPointState,
  ExtractionStatus,
  KeycardTier,
  LightSwitchState,
  MineState,
  RaidAtmosphere,
  SafeState,
  SectorLayoutPlan,
  SectorZoneDef,
  SecurityCameraState,
  TunnelHatchState,
  WatchtowerState,
  WeatherDirectorState,
};

// Backwards-compatible preset map including 'random'
export const ATMOSPHERE_PRESETS: Record<RaidAtmosphere, AtmospherePreset> = {
  random: ACTIVE_ATMOSPHERE_PRESETS.storm,
  storm: ACTIVE_ATMOSPHERE_PRESETS.storm,
  night: ACTIVE_ATMOSPHERE_PRESETS.night,
  fog: ACTIVE_ATMOSPHERE_PRESETS.fog,
  day: ACTIVE_ATMOSPHERE_PRESETS.day,
  frost: ACTIVE_ATMOSPHERE_PRESETS.frost,
};

export interface LootContainerState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly visualKind: 'crate' | 'trunk';
  readonly container: GridContainer;
  searched: boolean;
}

export interface InteractableHint {
  id: string;
  label: string;
  actionText: string;
  canInteract: boolean;
}

export interface SectorHudSnapshot {
  sectorTitle: string;
  seed: number;
  isProcedural: boolean;
  currentZoneName: string;
  atmosphere: ActiveAtmosphere;
  requestedAtmosphere: RaidAtmosphere;
  atmosphereLabel: string;
  windLabel: string;
  weatherAlerts: string | null;
  puddlesActive: boolean;
  icingActive: boolean;
  raidTimeRemaining: number;
  credits: number;
  hasKeycard: boolean;
  keycardBlue: boolean;
  keycardRed: boolean;
  generatorOnline: boolean;
  bunkerUnlocked: boolean;
  sirenActive: boolean;
  safeLooted: boolean;
  activeExtractionName: string | null;
  extractionProgress: number;
  extractionDuration: number;
  extracted: boolean;
  interactHint: InteractableHint | null;
  statusBanner: string | null;
  zones: readonly SectorZoneDef[];
  safeCoords: ReadonlyArray<{ id: string; name: string; x: number; y: number; looted: boolean }>;
  generatorCoords: { x: number; y: number };
  tunnels: ReadonlyArray<{ id: string; name: string; x: number; y: number; targetName: string }>;
  extractions: ReadonlyArray<{
    id: string;
    name: string;
    x: number;
    y: number;
    status: ExtractionStatus;
    visualKind: string;
    cost: number;
  }>;
  playerNormPos: { x: number; y: number };
}

export const SECTOR_04_ZONES: readonly SectorZoneDef[] = [
  {
    id: 'zone_forest_kpp',
    name: 'Лесополоса и КПП',
    shortName: 'КПП',
    minX: -1536,
    minY: 192,
    maxX: -640,
    maxY: 1152,
    color: '#5ea87b',
  },
  {
    id: 'zone_cargo_yard',
    name: 'Открытый грузовой двор',
    shortName: 'Грузовой двор',
    minX: -640,
    minY: 256,
    maxX: 1472,
    maxY: 1152,
    color: '#d99b26',
  },
  {
    id: 'zone_admin_building',
    name: 'Административный корпус',
    shortName: 'Админ. корпус',
    minX: -1536,
    minY: -1152,
    maxX: -448,
    maxY: -64,
    color: '#8aa495',
  },
  {
    id: 'zone_ice_warehouse',
    name: 'Затопленный ледяной склад',
    shortName: 'Ледяной склад',
    minX: 448,
    minY: -1152,
    maxX: 1536,
    maxY: -64,
    color: '#5cb8db',
  },
  {
    id: 'zone_central_bunker',
    name: 'Центральный бункер',
    shortName: 'Бункер',
    minX: -384,
    minY: -384,
    maxX: 384,
    maxY: 192,
    color: '#e06354',
  },
] as const;

export const SECTOR_POI_COORDS = {
  playerSpawn: { x: -1240, y: 680 },
  safeAdmin: { x: -1210, y: -880 },
  generatorYard: { x: 260, y: -620 },
  bunkerDoor: { x: 0, y: 192 },
  bunkerStashLeft: { x: -220, y: -170 },
  bunkerStashRight: { x: 220, y: -170 },
  bunkerTurret: { x: 0, y: -260 },
} as const;

const ACTIVE_POOL: readonly ActiveAtmosphere[] = ['storm', 'night', 'fog', 'day', 'frost'];

function pickActiveAtmosphere(
  requested: RaidAtmosphere,
  rng: () => number,
): ActiveAtmosphere {
  if (requested === 'random') {
    return ACTIVE_POOL[Math.floor(rng() * ACTIVE_POOL.length)];
  }
  return requested;
}

function formatWindCompass(wx: number, wy: number): string {
  const speedMs = Math.round(Math.hypot(wx, wy) / 11);
  if (speedMs <= 2) return 'Штиль';
  const dirs = ['В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ', 'С', 'СВ'];
  const angle = Math.atan2(wy, wx);
  const idx = Math.round(((angle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return `${dirs[idx]} ${speedMs} м/с`;
}

export class Sector04State {
  public readonly layout: SectorLayoutPlan | null;
  public readonly zones: readonly SectorZoneDef[];
  public readonly seed: number;
  public readonly isProcedural: boolean;
  public readonly sectorTitle: string;

  public requestedAtmosphere: RaidAtmosphere = 'storm';
  public atmosphere: ActiveAtmosphere = 'storm';
  public readonly weatherDirector: WeatherDirectorState;

  public raidTimeRemaining = 720; // 12 минут
  public credits = 300;
  public readonly keycards = new Set<KeycardTier>();
  public generatorOnline = false;
  public bunkerUnlocked = false;
  public sirenActive = false;
  public safeLooted = false;
  public bunkerStashesLooted = new Set<string>();
  public explodedBarrels = new Set<string>();

  public readonly extractionDuration = 4.0;
  public activeExtractionId: string | null = null;
  public extractionTimer = 0;
  public extracted = false;

  public statusBanner: string | null = null;
  private statusBannerTimer = 0;

  public readonly safes: SafeState[] = [];
  public readonly doors: DoorState[] = [];
  public readonly lightSwitches: LightSwitchState[] = [];
  public readonly lootContainers: LootContainerState[] = [];
  public readonly extractions: ExtractionPointState[] = [];
  public readonly tunnels: TunnelHatchState[] = [];
  public readonly mines: MineState[] = [];
  public readonly destructibles: DestructiblePropState[] = [];
  public readonly cameras: SecurityCameraState[] = [];
  public readonly watchtowers: WatchtowerState[] = [];

  public readonly playerSpawn: { x: number; y: number };
  public readonly generatorPos: { x: number; y: number };
  public readonly bunkerDoorPos: { x: number; y: number };

  constructor(
    atmosphere: RaidAtmosphere = 'storm',
    rng: () => number = Math.random,
    options?: { procedural?: boolean; seed?: number },
  ) {
    this.requestedAtmosphere = atmosphere;
    const startAtmo = pickActiveAtmosphere(atmosphere, rng);
    this.atmosphere = startAtmo;

    const windAngle = rng() * Math.PI * 2;
    const preset = ACTIVE_ATMOSPHERE_PRESETS[startAtmo];
    const wx = Math.cos(windAngle) * preset.baseWindSpeed;
    const wy = Math.sin(windAngle) * preset.baseWindSpeed;

    this.weatherDirector = {
      requestedMode: atmosphere,
      currentAtmosphere: startAtmo,
      targetAtmosphere: startAtmo,
      blend: 1,
      transitionCooldown: 55 + rng() * 35,
      ambientDarkness: preset.ambientDarkness,
      fogShroudAlpha: preset.fogShroudAlpha,
      fogRadius: preset.fogRadius,
      windX: wx,
      windY: wy,
      targetWindX: wx,
      targetWindY: wy,
      puddlesActive: startAtmo === 'storm' || startAtmo === 'day',
      icingActive: startAtmo === 'frost',
    };

    if (options?.procedural) {
      const plan = generateProceduralSectorLayout(options.seed, startAtmo);
      this.layout = plan;
      this.seed = plan.seed;
      this.isProcedural = true;
      this.sectorTitle = plan.sectorTitle;
      this.zones = plan.zones;
      this.playerSpawn = { ...plan.playerSpawn };
      this.generatorPos = { ...plan.generatorPos };
      this.bunkerDoorPos = { x: plan.bunkerDoor.x, y: plan.bunkerDoor.y };

      this.safes = plan.safes.map((s) => ({ ...s }));
      this.doors = plan.doors.map((d) => ({ ...d }));
      this.lightSwitches = plan.lightSwitches.map((s) => ({ ...s }));
      this.extractions = plan.extractions.map((e) => ({ ...e }));
      this.tunnels = plan.tunnels.map((t) => ({ ...t }));
      this.mines = plan.mines.map((m) => ({ ...m }));
      this.destructibles = plan.destructibles.map((d) => ({ ...d }));
      this.cameras = plan.cameras.map((c) => ({ ...c }));
      this.watchtowers = plan.watchtowers.map((w) => ({ ...w }));

      this.seedLootFromDefs(plan.lootContainers, createSeededRng(plan.seed ^ 0x9e3779b9));
    } else {
      this.layout = null;
      this.seed = 404;
      this.isProcedural = false;
      this.sectorTitle = 'Сектор-04: Заводской периметр';
      this.zones = SECTOR_04_ZONES;
      this.playerSpawn = { ...SECTOR_POI_COORDS.playerSpawn };
      this.generatorPos = { ...SECTOR_POI_COORDS.generatorYard };
      this.bunkerDoorPos = { ...SECTOR_POI_COORDS.bunkerDoor };

      this.safes = [
        {
          id: 'safe_admin',
          name: 'Сейф электроники',
          x: SECTOR_POI_COORDS.safeAdmin.x,
          y: SECTOR_POI_COORDS.safeAdmin.y,
          grantsKeycard: 'red',
          creditsReward: 350,
          looted: false,
        },
      ];

      this.doors = [
        {
          id: 'door_admin_south',
          name: 'Дверь АДМ (Юг)',
          x: -928,
          y: -144,
          width: 156,
          height: 22,
          isOpen: false,
        },
        {
          id: 'door_admin_east',
          name: 'Дверь АДМ (Восток)',
          x: -512,
          y: -600,
          width: 22,
          height: 140,
          isOpen: false,
        },
        {
          id: 'door_ice_west',
          name: 'Ворота Склада (Запад)',
          x: 512,
          y: -608,
          width: 24,
          height: 186,
          isOpen: false,
        },
        {
          id: 'door_ice_south',
          name: 'Ворота Склада (Юг)',
          x: 992,
          y: -128,
          width: 218,
          height: 24,
          isOpen: false,
        },
      ];

      this.lightSwitches = [
        {
          id: 'switch_kpp',
          name: 'Рубильник света КПП',
          x: -885,
          y: 372,
          targetLightIds: ['light_kpp_overhead'],
          isOn: true,
        },
        {
          id: 'switch_admin',
          name: 'Щиток света АДМ',
          x: -820,
          y: -210,
          targetLightIds: ['light_admin_hall', 'light_admin_office'],
          isOn: false,
        },
        {
          id: 'switch_ice',
          name: 'Щиток освещения Склада',
          x: 565,
          y: -520,
          targetLightIds: ['light_ice_1', 'light_ice_2'],
          isOn: false,
        },
      ];

      this.extractions = [
        {
          id: 'extract_south_open',
          name: 'Южные ворота',
          x: -760,
          y: 1110,
          halfWidth: 84,
          halfHeight: 54,
          kind: 'always',
          visualKind: 'smoke',
          cost: 0,
          status: 'open',
        },
        {
          id: 'extract_north_power',
          name: 'Северный лифт',
          x: 0,
          y: -1110,
          halfWidth: 88,
          halfHeight: 54,
          kind: 'generator',
          visualKind: 'heli',
          cost: 0,
          status: 'locked_power',
        },
        {
          id: 'extract_east_paid',
          name: 'Восточный конвой',
          x: 1470,
          y: 660,
          halfWidth: 64,
          halfHeight: 84,
          kind: 'paid',
          visualKind: 'boat',
          cost: 500,
          status: 'locked_paid',
        },
      ];

      this.seedLootFromDefs(
        [
          { id: 'crate_kpp_supply', name: 'Ящик снабжения КПП', x: -940, y: 445, tier: 'standard' },
          { id: 'crate_yard_mil', name: 'Военный ящик двора', x: 520, y: 810, tier: 'military' },
          { id: 'crate_admin_med', name: 'Медконтейнер АДМ', x: -1350, y: -920, tier: 'medical' },
          { id: 'crate_ice_tech', name: 'Тех-ящик Склада', x: 1340, y: -960, tier: 'tech' },
          { id: 'crate_bunker_spec', name: 'Спец-ящик Бункера', x: 0, y: -40, tier: 'military' },
        ],
        rng,
      );
    }
  }

  public static createProcedural(
    atmosphere: RaidAtmosphere = 'random',
    seed?: number,
  ): Sector04State {
    const resolvedSeed =
      seed ?? (Math.floor(Math.random() * 899999 + 100000) >>> 0);
    const rng = createSeededRng(resolvedSeed);
    return new Sector04State(atmosphere, rng, {
      procedural: true,
      seed: resolvedSeed,
    });
  }

  public get hasKeycard(): boolean {
    return this.keycards.has('red') || this.keycards.has('blue');
  }

  public set hasKeycard(val: boolean) {
    if (val) {
      this.keycards.add('red');
    } else {
      this.keycards.clear();
    }
  }

  private seedLootFromDefs(
    defs: ReadonlyArray<{
      id: string;
      name: string;
      x: number;
      y: number;
      tier: 'standard' | 'military' | 'medical' | 'tech';
      visualKind?: 'crate' | 'trunk';
    }>,
    rng: () => number,
  ): void {
    const tempInv = new InventorySystem(false);
    for (const d of defs) {
      const container: GridContainer = {
        id: d.id,
        title: d.name,
        cols: 4,
        rows: 4,
        items: [],
      };
      for (const itemId of InventorySystem.rollLootItems(d.tier, rng)) {
        tempInv.addItem(container, itemId);
      }
      this.lootContainers.push({
        id: d.id,
        name: d.name,
        x: d.x,
        y: d.y,
        visualKind: d.visualKind ?? 'crate',
        container,
        searched: false,
      });
    }
  }

  public isIndoorPosition(x: number, y: number): boolean {
    if (this.layout) {
      for (const r of this.layout.indoorRects) {
        if (x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY) return true;
      }
      return false;
    }
    if (x >= -1472 && x <= -512 && y >= -1088 && y <= -128) return true;
    if (x >= 512 && x <= 1472 && y >= -1088 && y <= -128) return true;
    if (x >= -384 && x <= 384 && y >= -384 && y <= 192) return true;
    return false;
  }

  public getZoneAtPosition(x: number, y: number): string {
    for (const z of this.zones) {
      if (x >= z.minX && x <= z.maxX && y >= z.minY && y <= z.maxY) {
        return z.name;
      }
    }
    return 'Промышленный периметр';
  }

  public setBanner(text: string, duration = 4.5): void {
    this.statusBanner = text;
    this.statusBannerTimer = duration;
  }

  /**
   * Computes subtle ballistic angular deflection from live crosswind along bullet flight.
   */
  public getWindDeflectionRad(shotAngle: number, rangePx: number): number {
    const dirX = Math.cos(shotAngle);
    const dirY = Math.sin(shotAngle);
    // Crosswind perpendicular component
    const crossWind = -dirY * this.weatherDirector.windX + dirX * this.weatherDirector.windY;
    const rangeFactor = Math.max(0, Math.min(1.4, rangePx / 750));
    return (crossWind / 160) * 0.022 * rangeFactor;
  }

  public updateWeatherDirector(
    dt: number,
    rng: () => number = Math.random,
  ): { weatherShifted: boolean; newAtmosphere: ActiveAtmosphere } {
    const wd = this.weatherDirector;
    let shifted = false;

    if (wd.blend < 1) {
      wd.blend = Math.min(1, wd.blend + dt / 14);
      const fromPreset = ACTIVE_ATMOSPHERE_PRESETS[wd.currentAtmosphere];
      const toPreset = ACTIVE_ATMOSPHERE_PRESETS[wd.targetAtmosphere];
      const t = wd.blend;
      wd.ambientDarkness =
        fromPreset.ambientDarkness + (toPreset.ambientDarkness - fromPreset.ambientDarkness) * t;
      wd.fogShroudAlpha =
        fromPreset.fogShroudAlpha + (toPreset.fogShroudAlpha - fromPreset.fogShroudAlpha) * t;
      wd.fogRadius = fromPreset.fogRadius + (toPreset.fogRadius - fromPreset.fogRadius) * t;
      wd.windX = wd.windX + (wd.targetWindX - wd.windX) * Math.min(1, dt * 0.35);
      wd.windY = wd.windY + (wd.targetWindY - wd.windY) * Math.min(1, dt * 0.35);

      if (wd.blend >= 1) {
        wd.currentAtmosphere = wd.targetAtmosphere;
        this.atmosphere = wd.targetAtmosphere;
        wd.puddlesActive = wd.currentAtmosphere === 'storm' || wd.currentAtmosphere === 'day';
        wd.icingActive = wd.currentAtmosphere === 'frost';
        shifted = true;
      }
    } else {
      wd.transitionCooldown -= dt;
      if (wd.transitionCooldown <= 0) {
        wd.transitionCooldown = 65 + rng() * 35;
        const candidates = ACTIVE_POOL.filter((a) => a !== wd.currentAtmosphere);
        const next = candidates[Math.floor(rng() * candidates.length)];
        wd.targetAtmosphere = next;
        wd.blend = 0;

        const nextPreset = ACTIVE_ATMOSPHERE_PRESETS[next];
        const windAngle = rng() * Math.PI * 2;
        wd.targetWindX = Math.cos(windAngle) * nextPreset.baseWindSpeed;
        wd.targetWindY = Math.sin(windAngle) * nextPreset.baseWindSpeed;
        wd.puddlesActive = next === 'storm' || next === 'day' || wd.currentAtmosphere === 'storm' || wd.currentAtmosphere === 'day';
        wd.icingActive = next === 'frost' || wd.currentAtmosphere === 'frost';

        this.setBanner(
          `Погода меняется: надвигается «${nextPreset.label}»`,
          4.2,
        );
      }
    }

    return { weatherShifted: shifted, newAtmosphere: wd.currentAtmosphere };
  }

  public update(dt: number, playerX: number, playerY: number): void {
    if (!this.extracted && this.raidTimeRemaining > 0) {
      this.raidTimeRemaining = Math.max(0, this.raidTimeRemaining - dt);
    }

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) {
        this.statusBanner = null;
      }
    }

    let insideOpen: ExtractionPointState | null = null;
    for (const ext of this.extractions) {
      if (
        Math.abs(playerX - ext.x) <= ext.halfWidth &&
        Math.abs(playerY - ext.y) <= ext.halfHeight
      ) {
        if (ext.status === 'open') {
          insideOpen = ext;
        }
        break;
      }
    }

    if (insideOpen && !this.extracted) {
      if (this.activeExtractionId !== insideOpen.id) {
        this.activeExtractionId = insideOpen.id;
        this.extractionTimer = 0;
      }
      this.extractionTimer += dt;
      if (this.extractionTimer >= this.extractionDuration) {
        this.extractionTimer = this.extractionDuration;
        this.extracted = true;
        this.setBanner(`Эвакуация завершена: ${insideOpen.name}`, 8);
      }
    } else if (!this.extracted) {
      this.activeExtractionId = null;
      this.extractionTimer = 0;
    }
  }

  public damageDestructible(id: string, damage: number): {
    hit: boolean;
    destroyed: boolean;
    prop: DestructiblePropState | null;
  } {
    const prop = this.destructibles.find((d) => d.id === id);
    if (!prop || prop.destroyed || damage <= 0) {
      return { hit: false, destroyed: false, prop: prop ?? null };
    }
    prop.hp = Math.max(0, prop.hp - damage);
    if (prop.hp <= 0) {
      prop.destroyed = true;
      return { hit: true, destroyed: true, prop };
    }
    return { hit: true, destroyed: false, prop };
  }

  public getNearestInteractable(
    playerX: number,
    playerY: number,
    maxDistance = 88,
  ): InteractableHint | null {
    const candidates: Array<{ dist: number; hint: InteractableHint }> = [];

    const check = (
      id: string,
      px: number,
      py: number,
      label: string,
      actionText: string,
      canInteract: boolean,
    ) => {
      const dist = Math.hypot(playerX - px, playerY - py);
      if (dist <= maxDistance) {
        candidates.push({ dist, hint: { id, label, actionText, canInteract } });
      }
    };

    for (const safe of this.safes) {
      if (safe.looted) continue;
      const cardNote =
        safe.grantsKeycard === 'blue'
          ? 'Синяя карта + '
          : safe.grantsKeycard === 'red'
            ? 'Красная карта + '
            : '';
      check(
        safe.id,
        safe.x,
        safe.y,
        safe.name,
        `[E] Вскрыть сейф (${cardNote}${safe.creditsReward} ₵)`,
        true,
      );
    }

    if (!this.generatorOnline) {
      check(
        'generator_yard',
        this.generatorPos.x,
        this.generatorPos.y,
        'Генератор эвакуации',
        '[E] Запустить генератор питания',
        true,
      );
    }

    if (!this.bunkerUnlocked) {
      const hasRed = this.keycards.has('red');
      check(
        'bunker_door',
        this.bunkerDoorPos.x,
        this.bunkerDoorPos.y + (this.bunkerDoorPos.y > 0 ? 32 : -32),
        'Гермодверь бункера',
        hasRed
          ? '[E] Открыть бункер Красной картой'
          : 'Нужна Красная ключ-карта (в Оружейной/Админ)',
        hasRed,
      );
    }

    if (this.bunkerUnlocked) {
      const stashes = this.layout?.bunkerStashes ?? [
        {
          id: 'bunker_stash_left',
          name: 'Схрон бункера №1',
          x: SECTOR_POI_COORDS.bunkerStashLeft.x,
          y: SECTOR_POI_COORDS.bunkerStashLeft.y,
          credits: 400,
          label: '',
        },
        {
          id: 'bunker_stash_right',
          name: 'Схрон бункера №2',
          x: SECTOR_POI_COORDS.bunkerStashRight.x,
          y: SECTOR_POI_COORDS.bunkerStashRight.y,
          credits: 450,
          label: '',
        },
      ];
      for (const st of stashes) {
        if (!this.bunkerStashesLooted.has(st.id)) {
          check(
            st.id,
            st.x,
            st.y,
            st.name,
            `[E] Забрать ${st.name} (+${st.credits} ₵)`,
            true,
          );
        }
      }
    }

    const paidExt = this.extractions.find((e) => e.id === 'extract_east_paid');
    if (paidExt && paidExt.status === 'locked_paid') {
      const canPay = this.credits >= paidExt.cost;
      check(
        'extract_east_paid',
        paidExt.x,
        paidExt.y,
        paidExt.name,
        canPay
          ? `[E] Оплатить эвакуацию (${paidExt.cost} ₵)`
          : `Нужно ${paidExt.cost} ₵ для эвакуации`,
        canPay,
      );
    }

    for (const door of this.doors) {
      const lockedByCard = door.requiredKeycard && !door.unlocked;
      if (lockedByCard) {
        const hasCard = this.keycards.has(door.requiredKeycard!);
        const cardTitle = door.requiredKeycard === 'blue' ? 'Синяя карта' : 'Красная карта';
        check(
          door.id,
          door.x,
          door.y,
          door.name,
          hasCard
            ? `[E] Открыть: ${door.name} (${cardTitle})`
            : `Требуется ${cardTitle} (в сейфе Админ. блока)`,
          hasCard,
        );
      } else {
        check(
          door.id,
          door.x,
          door.y,
          door.name,
          door.isOpen ? `[E] Закрыть: ${door.name}` : `[E] Открыть: ${door.name}`,
          true,
        );
      }
    }

    for (const sw of this.lightSwitches) {
      check(
        sw.id,
        sw.x,
        sw.y,
        sw.name,
        sw.isOn
          ? `[E] Отключить питание (${sw.name})`
          : `[E] Включить питание (${sw.name})`,
        true,
      );
    }

    for (const tunnel of this.tunnels) {
      check(
        tunnel.id,
        tunnel.x,
        tunnel.y,
        tunnel.name,
        `[E] В коллектор → ${tunnel.targetName}`,
        true,
      );
    }

    for (const crate of this.lootContainers) {
      check(
        crate.id,
        crate.x,
        crate.y,
        crate.name,
        crate.container.items.length > 0
          ? `[E] Обыскать: ${crate.name}`
          : `[E] Проверить (${crate.name} пуст)`,
        true,
      );
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0].hint;
  }

  public interact(
    playerX: number,
    playerY: number,
  ): {
    performed: boolean;
    id: string | null;
    kind?: 'sector' | 'door' | 'switch' | 'loot_crate' | 'tunnel';
    teleportTo?: { x: number; y: number };
    message: string | null;
  } {
    const nearest = this.getNearestInteractable(playerX, playerY);
    if (!nearest || !nearest.canInteract) {
      if (nearest && !nearest.canInteract) {
        this.setBanner(nearest.actionText, 3);
      }
      return {
        performed: false,
        id: nearest?.id ?? null,
        message: nearest?.actionText ?? null,
      };
    }

    const safe = this.safes.find((s) => s.id === nearest.id);
    if (safe) {
      safe.looted = true;
      if (safe.id === 'safe_admin') {
        this.safeLooted = true;
      }
      if (safe.grantsKeycard) {
        this.keycards.add(safe.grantsKeycard);
      }
      this.credits += safe.creditsReward;
      const cardMsg =
        safe.grantsKeycard === 'blue'
          ? 'Синяя ключ-карта (Оружейка)'
          : safe.grantsKeycard === 'red'
            ? 'Красная ключ-карта (Бункер)'
            : 'ценности';
      const msg = `${safe.name}: получена ${cardMsg} и +${safe.creditsReward} ₵`;
      this.setBanner(msg, 4.5);
      return { performed: true, id: safe.id, kind: 'sector', message: msg };
    }

    if (nearest.id === 'generator_yard') {
      this.generatorOnline = true;
      const north = this.extractions.find((e) => e.id === 'extract_north_power');
      if (north) north.status = 'open';
      const msg = `Генератор запущен — «${north?.name ?? 'Эвакуация'}» открыта`;
      this.setBanner(msg, 4.5);
      return { performed: true, id: nearest.id, kind: 'sector', message: msg };
    }

    if (nearest.id === 'bunker_door') {
      if (!this.keycards.has('red')) {
        const msg = 'Нет Красной ключ-карты от Центрального бункера';
        this.setBanner(msg, 3);
        return { performed: false, id: nearest.id, kind: 'sector', message: msg };
      }
      this.bunkerUnlocked = true;
      this.sirenActive = true;
      const msg = 'БУНКЕР ВСКРЫТ — АКТИВИРОВАНА ТРЕВОЖНАЯ СИРЕНА';
      this.setBanner(msg, 5.5);
      return { performed: true, id: nearest.id, kind: 'sector', message: msg };
    }

    if (nearest.id === 'bunker_stash_left' || nearest.id === 'bunker_stash_right') {
      this.bunkerStashesLooted.add(nearest.id);
      const reward = nearest.id === 'bunker_stash_left' ? 400 : 450;
      this.credits += reward;
      const msg = `${nearest.label}: найдены ресурсы (+${reward} ₵)`;
      this.setBanner(msg, 4);
      return { performed: true, id: nearest.id, kind: 'sector', message: msg };
    }

    if (nearest.id === 'extract_east_paid') {
      const paid = this.extractions.find((e) => e.id === 'extract_east_paid');
      if (!paid || this.credits < paid.cost) {
        return { performed: false, id: nearest.id, message: 'Недостаточно кредитов' };
      }
      this.credits -= paid.cost;
      paid.status = 'open';
      const msg = `${paid.name}: оплачено — эвакуация открыта`;
      this.setBanner(msg, 4.5);
      return { performed: true, id: nearest.id, kind: 'sector', message: msg };
    }

    const door = this.doors.find((d) => d.id === nearest.id);
    if (door) {
      if (door.requiredKeycard && !door.unlocked) {
        if (!this.keycards.has(door.requiredKeycard)) {
          return { performed: false, id: door.id, message: 'Нет нужной ключ-карты' };
        }
        door.unlocked = true;
      }
      door.isOpen = !door.isOpen;
      const msg = door.isOpen ? `${door.name}: открыта` : `${door.name}: закрыта`;
      this.setBanner(msg, 2.2);
      return { performed: true, id: door.id, kind: 'door', message: msg };
    }

    const sw = this.lightSwitches.find((s) => s.id === nearest.id);
    if (sw) {
      sw.isOn = !sw.isOn;
      if (sw.targetCameraIds) {
        for (const cid of sw.targetCameraIds) {
          const cam = this.cameras.find((c) => c.id === cid);
          if (cam && !cam.destroyed) cam.powered = sw.isOn;
        }
      }
      if (sw.targetWatchtowerIds) {
        for (const wid of sw.targetWatchtowerIds) {
          const wt = this.watchtowers.find((w) => w.id === wid);
          if (wt) wt.powered = sw.isOn;
        }
      }
      const msg = `${sw.name}: ${sw.isOn ? 'питание включено' : 'обесточено (свет и камеры выкл)'}`;
      this.setBanner(msg, 2.5);
      return { performed: true, id: sw.id, kind: 'switch', message: msg };
    }

    const tunnel = this.tunnels.find((t) => t.id === nearest.id);
    if (tunnel) {
      const msg = `Переход по коллектору → ${tunnel.targetName}`;
      this.setBanner(msg, 2.8);
      return {
        performed: true,
        id: tunnel.id,
        kind: 'tunnel',
        teleportTo: { x: tunnel.targetX, y: tunnel.targetY },
        message: msg,
      };
    }

    const crate = this.lootContainers.find((c) => c.id === nearest.id);
    if (crate) {
      crate.searched = true;
      return { performed: true, id: crate.id, kind: 'loot_crate', message: null };
    }

    return { performed: false, id: null, message: null };
  }

  public toHudSnapshot(playerX: number, playerY: number): SectorHudSnapshot {
    const activeExt = this.activeExtractionId
      ? this.extractions.find((e) => e.id === this.activeExtractionId) ?? null
      : null;

    const normX =
      (playerX - SECTOR_04_BOUNDS.minX) /
      (SECTOR_04_BOUNDS.maxX - SECTOR_04_BOUNDS.minX);
    const normY =
      (playerY - SECTOR_04_BOUNDS.minY) /
      (SECTOR_04_BOUNDS.maxY - SECTOR_04_BOUNDS.minY);

    return {
      sectorTitle: this.sectorTitle,
      seed: this.seed,
      isProcedural: this.isProcedural,
      currentZoneName: this.getZoneAtPosition(playerX, playerY),
      atmosphere: this.atmosphere,
      requestedAtmosphere: this.requestedAtmosphere,
      atmosphereLabel: ACTIVE_ATMOSPHERE_PRESETS[this.atmosphere].label,
      windLabel: formatWindCompass(this.weatherDirector.windX, this.weatherDirector.windY),
      weatherAlerts: this.weatherDirector.icingActive
        ? 'ГОЛОЛЁД'
        : this.weatherDirector.puddlesActive
          ? 'ЛУЖИ'
          : null,
      puddlesActive: this.weatherDirector.puddlesActive,
      icingActive: this.weatherDirector.icingActive,
      raidTimeRemaining: this.raidTimeRemaining,
      credits: this.credits,
      hasKeycard: this.hasKeycard,
      keycardBlue: this.keycards.has('blue'),
      keycardRed: this.keycards.has('red'),
      generatorOnline: this.generatorOnline,
      bunkerUnlocked: this.bunkerUnlocked,
      sirenActive: this.sirenActive,
      safeLooted: this.safeLooted || this.safes.every((s) => s.looted),
      activeExtractionName: activeExt ? activeExt.name : null,
      extractionProgress: this.extractionTimer,
      extractionDuration: this.extractionDuration,
      extracted: this.extracted,
      interactHint: this.getNearestInteractable(playerX, playerY),
      statusBanner: this.statusBanner,
      zones: this.zones,
      safeCoords: this.safes.map((s) => ({
        id: s.id,
        name: s.name,
        x: s.x,
        y: s.y,
        looted: s.looted,
      })),
      generatorCoords: this.generatorPos,
      tunnels: this.tunnels.map((t) => ({
        id: t.id,
        name: t.name,
        x: t.x,
        y: t.y,
        targetName: t.targetName,
      })),
      extractions: this.extractions.map((e) => ({
        id: e.id,
        name: e.name,
        x: e.x,
        y: e.y,
        status: e.status,
        visualKind: e.visualKind,
        cost: e.cost,
      })),
      playerNormPos: {
        x: Math.max(0, Math.min(1, normX)),
        y: Math.max(0, Math.min(1, normY)),
      },
    };
  }
}
