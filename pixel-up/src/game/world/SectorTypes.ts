import type { WeatherMode } from '../../engine/graphics/WeatherSystem';
import type { TileKind, WorldDecal } from '../../engine/world/WorldMap';

export type ExtractionStatus = 'open' | 'locked_power' | 'locked_paid';
export type ExtractionVisualKind = 'smoke' | 'boat' | 'heli' | 'gate';

export type ActiveAtmosphere = 'storm' | 'night' | 'fog' | 'day' | 'frost';
export type RaidAtmosphere = 'random' | ActiveAtmosphere;

export type KeycardTier = 'blue' | 'red';

export interface AtmospherePreset {
  readonly id: ActiveAtmosphere;
  readonly label: string;
  readonly ambientDarkness: number;
  readonly weatherMode: WeatherMode;
  readonly fogShroudAlpha: number;
  readonly fogRadius: number;
  readonly baseWindSpeed: number;
}

export const ACTIVE_ATMOSPHERE_PRESETS: Record<ActiveAtmosphere, AtmospherePreset> = {
  storm: {
    id: 'storm',
    label: 'Гроза и шторм',
    ambientDarkness: 0.71,
    weatherMode: 'storm',
    fogShroudAlpha: 0.77,
    fogRadius: 680,
    baseWindSpeed: 155,
  },
  night: {
    id: 'night',
    label: 'Ночной рейд',
    ambientDarkness: 0.76,
    weatherMode: 'clear',
    fogShroudAlpha: 0.8,
    fogRadius: 650,
    baseWindSpeed: 38,
  },
  fog: {
    id: 'fog',
    label: 'Густой туман',
    ambientDarkness: 0.42,
    weatherMode: 'fog',
    fogShroudAlpha: 0.72,
    fogRadius: 560,
    baseWindSpeed: 28,
  },
  day: {
    id: 'day',
    label: 'Дождливый день',
    ambientDarkness: 0.24,
    weatherMode: 'rain',
    fogShroudAlpha: 0.64,
    fogRadius: 790,
    baseWindSpeed: 88,
  },
  frost: {
    id: 'frost',
    label: 'Мороз и метель',
    ambientDarkness: 0.44,
    weatherMode: 'snow',
    fogShroudAlpha: 0.7,
    fogRadius: 690,
    baseWindSpeed: 122,
  },
};

export const ATMOSPHERE_META_LABELS: Record<RaidAtmosphere, { label: string }> = {
  random: { label: 'Случайная погода' },
  storm: { label: ACTIVE_ATMOSPHERE_PRESETS.storm.label },
  night: { label: ACTIVE_ATMOSPHERE_PRESETS.night.label },
  fog: { label: ACTIVE_ATMOSPHERE_PRESETS.fog.label },
  day: { label: ACTIVE_ATMOSPHERE_PRESETS.day.label },
  frost: { label: ACTIVE_ATMOSPHERE_PRESETS.frost.label },
};

export interface WeatherDirectorState {
  requestedMode: RaidAtmosphere;
  currentAtmosphere: ActiveAtmosphere;
  targetAtmosphere: ActiveAtmosphere;
  blend: number;
  transitionCooldown: number;
  ambientDarkness: number;
  fogShroudAlpha: number;
  fogRadius: number;
  windX: number;
  windY: number;
  targetWindX: number;
  targetWindY: number;
  puddlesActive: boolean;
  icingActive: boolean;
}

export interface SectorZoneDef {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly color: string;
}

export interface ExtractionPointState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly kind: 'always' | 'generator' | 'paid';
  readonly visualKind: ExtractionVisualKind;
  readonly cost: number;
  status: ExtractionStatus;
}

export interface DoorState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly requiredKeycard?: KeycardTier;
  isOpen: boolean;
  unlocked?: boolean;
}

export interface SafeState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly grantsKeycard: KeycardTier | null;
  readonly creditsReward: number;
  looted: boolean;
}

export interface LightSwitchState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly targetLightIds: readonly string[];
  readonly targetCameraIds?: readonly string[];
  readonly targetWatchtowerIds?: readonly string[];
  isOn: boolean;
}

export interface TunnelHatchState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly targetId: string;
  readonly targetName: string;
  readonly targetX: number;
  readonly targetY: number;
  readonly zoneLabel: string;
}

export interface MineState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly triggerRadius: number;
  detonated: boolean;
}

export interface DestructiblePropState {
  readonly id: string;
  readonly name: string;
  readonly kind: 'wooden_crate' | 'partition';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  readonly dropsBonus: boolean;
}

export interface SecurityCameraState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly baseAngle: number;
  readonly sweepAmplitude: number;
  readonly sweepSpeed: number;
  readonly range: number;
  readonly fovSpread: number;
  readonly zoneBreakerId?: string;
  angle: number;
  powered: boolean;
  destroyed: boolean;
  alertCooldown: number;
  spotting: boolean;
}

export interface WatchtowerState {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly baseAngle: number;
  readonly sweepAmplitude: number;
  readonly sweepSpeed: number;
  readonly range: number;
  readonly spread: number;
  readonly zoneBreakerId?: string;
  angle: number;
  powered: boolean;
  alertCooldown: number;
  spotting: boolean;
}

export interface SectorObstacleDef {
  readonly id?: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly ext?: number;
  readonly kind: 'wall' | 'window' | 'barricade' | 'container' | 'tree' | 'vehicle';
  readonly radius?: number;
  readonly fill?: string;
  readonly topFill?: string;
  readonly stroke?: string;
  readonly label?: string;
  readonly lightColor?: string;
  readonly lightRadius?: number;
}

export interface SectorLightDef {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: string;
  readonly intensity: number;
  readonly enabled: boolean;
}

export interface SectorSurfaceZoneDef {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly materialKey: 'ice' | 'mud' | 'snow' | 'puddle';
  readonly label: string;
  readonly tint: string;
  readonly borderColor: string;
  readonly weatherTrigger?: 'wet' | 'freeze';
}

export interface LootContainerSpawnDef {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly tier: 'standard' | 'military' | 'medical' | 'tech';
  readonly visualKind?: 'crate' | 'trunk';
}

export interface EnemyPatrolSpawnDef {
  readonly id: string;
  readonly name: string;
  readonly role: 'scav' | 'raider';
  readonly patrol: ReadonlyArray<{ x: number; y: number }>;
}

export interface SectorLayoutPlan {
  readonly seed: number;
  readonly isProcedural: boolean;
  readonly sectorTitle: string;
  readonly zones: readonly SectorZoneDef[];
  readonly tilePaints: ReadonlyArray<{
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    kind: TileKind;
  }>;
  readonly decals: readonly WorldDecal[];
  readonly surfaceZones: readonly SectorSurfaceZoneDef[];
  readonly obstacles: readonly SectorObstacleDef[];
  readonly lights: readonly SectorLightDef[];
  readonly barrels: ReadonlyArray<{ id: string; label: string; x: number; y: number }>;
  readonly playerSpawn: { x: number; y: number };
  readonly safes: readonly SafeState[];
  readonly generatorPos: { x: number; y: number };
  readonly bunkerDoor: { x: number; y: number; w: number; h: number };
  readonly bunkerStashes: ReadonlyArray<{
    id: string;
    name: string;
    x: number;
    y: number;
    credits: number;
    label: string;
  }>;
  readonly bunkerTurretPos: { x: number; y: number };
  readonly bunkerSirenRect: { x: number; y: number; width: number; height: number };
  readonly doors: readonly DoorState[];
  readonly lightSwitches: readonly LightSwitchState[];
  readonly lootContainers: readonly LootContainerSpawnDef[];
  readonly extractions: readonly ExtractionPointState[];
  readonly tunnels: readonly TunnelHatchState[];
  readonly mines: readonly MineState[];
  readonly destructibles: readonly DestructiblePropState[];
  readonly cameras: readonly SecurityCameraState[];
  readonly watchtowers: readonly WatchtowerState[];
  readonly enemySpawns: readonly EnemyPatrolSpawnDef[];
  readonly indoorRects: ReadonlyArray<{
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }>;
}
