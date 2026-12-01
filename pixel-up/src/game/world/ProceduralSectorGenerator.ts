import type { WorldDecal } from '../../engine/world/WorldMap';
import {
  ActiveAtmosphere,
  DestructiblePropState,
  DoorState,
  EnemyPatrolSpawnDef,
  ExtractionPointState,
  LightSwitchState,
  LootContainerSpawnDef,
  MineState,
  SafeState,
  SectorLayoutPlan,
  SectorLightDef,
  SectorObstacleDef,
  SectorSurfaceZoneDef,
  SectorZoneDef,
  SecurityCameraState,
  TunnelHatchState,
  WatchtowerState,
} from './SectorTypes';

export const SECTOR_04_BOUNDS = {
  cols: 80,
  rows: 60,
  tileSize: 64,
  minX: -2560,
  minY: -1920,
  maxX: 2560,
  maxY: 1920,
} as const;

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

type QuadrantKey = 'NW' | 'NE' | 'SW' | 'SE';
type ModuleKind = 'admin' | 'barracks' | 'warehouse' | 'checkpoint';

interface QuadrantBox {
  key: QuadrantKey;
  cx: number;
  cy: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const QUADRANTS: Record<QuadrantKey, QuadrantBox> = {
  NW: { key: 'NW', cx: -1536, cy: -1152, minX: -2176, minY: -1664, maxX: -896, maxY: -640 },
  NE: { key: 'NE', cx: 1536, cy: -1152, minX: 896, minY: -1664, maxX: 2176, maxY: -640 },
  SW: { key: 'SW', cx: -1536, cy: 1152, minX: -2176, minY: 640, maxX: -896, maxY: 1664 },
  SE: { key: 'SE', cx: 1536, cy: 1152, minX: 896, minY: 640, maxX: 2176, maxY: 1664 },
};

const SECTOR_TITLES = [
  'Заводской периметр',
  'Промзона «Север-М»',
  'Логистический узел',
  'Сектор перехвата',
  'Промбаза «Кварц»',
];

export function generateProceduralSectorLayout(
  seedInput?: number,
  initialWeather?: ActiveAtmosphere,
): SectorLayoutPlan {
  const seed = ((seedInput ?? Math.floor(Math.random() * 899999 + 100000)) >>> 0) || 4041;
  const rng = createSeededRng(seed);
  const winterBiased = initialWeather === 'frost';

  const zones: SectorZoneDef[] = [];
  const tilePaints: Array<{
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    kind: 'floor' | 'concrete' | 'metal' | 'hazard' | 'forest' | 'asphalt' | 'ice' | 'snow';
  }> = [];
  const decals: WorldDecal[] = [];
  const surfaceZones: SectorSurfaceZoneDef[] = [];
  const obstacles: SectorObstacleDef[] = [];
  const lights: SectorLightDef[] = [];
  const barrels: Array<{ id: string; label: string; x: number; y: number }> = [];
  const safes: SafeState[] = [];
  const doors: DoorState[] = [];
  const lightSwitches: LightSwitchState[] = [];
  const lootContainers: LootContainerSpawnDef[] = [];
  const tunnels: TunnelHatchState[] = [];
  const mines: MineState[] = [];
  const destructibles: DestructiblePropState[] = [];
  const cameras: SecurityCameraState[] = [];
  const watchtowers: WatchtowerState[] = [];
  const enemySpawns: EnemyPatrolSpawnDef[] = [];
  const indoorRects: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];

  // Base terrain outskirts (snowy tundra in frost raids, dark forest/soil otherwise)
  tilePaints.push({
    minX: -2560,
    minY: -1920,
    maxX: 2560,
    maxY: 1920,
    kind: winterBiased || rng() < 0.45 ? 'snow' : 'forest',
  });

  // Main connecting cross-sector asphalt highways & ring roads
  tilePaints.push({ minX: -2400, minY: 200, maxX: 2400, maxY: 380, kind: 'asphalt' });
  tilePaints.push({ minX: -800, minY: -1800, maxX: -560, maxY: 1800, kind: 'asphalt' });
  tilePaints.push({ minX: 560, minY: -1800, maxX: 800, maxY: 1800, kind: 'asphalt' });
  tilePaints.push({ minX: -800, minY: -800, maxX: 800, maxY: -560, kind: 'asphalt' });
  tilePaints.push({ minX: -800, minY: 560, maxX: 800, maxY: 800, kind: 'asphalt' });

  // Road tire tracks
  for (let x = -1280; x <= 1280; x += 320) {
    decals.push({
      kind: 'tire_track',
      x,
      y: 240,
      width: 170,
      height: 26,
      rotation: (rng() - 0.5) * 0.08,
      alpha: 0.4,
    });
  }
  for (let y = -920; y <= 920; y += 310) {
    decals.push({
      kind: 'tire_track',
      x: -436,
      y,
      width: 150,
      height: 24,
      rotation: Math.PI * 0.5,
      alpha: 0.36,
    });
    decals.push({
      kind: 'tire_track',
      x: 436,
      y,
      width: 150,
      height: 24,
      rotation: Math.PI * 0.5,
      alpha: 0.36,
    });
  }

  // Dynamic weather road puddles (wet) & black ice patches (freeze)
  const wetSpots = [
    { x: -436, y: -640, hw: 76, hh: 110 },
    { x: 436, y: 580, hw: 76, hh: 120 },
    { x: -120, y: 240, hw: 145, hh: 68 },
  ];
  wetSpots.forEach((p, idx) => {
    surfaceZones.push({
      id: `weather_puddle_${idx}`,
      name: `Лужа_${idx}`,
      x: p.x,
      y: p.y,
      halfWidth: p.hw,
      halfHeight: p.hh,
      materialKey: 'puddle',
      label: 'ЛУЖА (СКОЛЬЗКО)',
      tint: 'rgba(66, 134, 174, 0.16)',
      borderColor: 'rgba(112, 186, 224, 0.45)',
      weatherTrigger: 'wet',
    });
  });

  const freezeSpots = [
    { x: 436, y: -640, hw: 76, hh: 125 },
    { x: -436, y: 580, hw: 76, hh: 125 },
    { x: 140, y: 240, hw: 145, hh: 68 },
  ];
  freezeSpots.forEach((p, idx) => {
    surfaceZones.push({
      id: `weather_ice_${idx}`,
      name: `Гололёд_${idx}`,
      x: p.x,
      y: p.y,
      halfWidth: p.hw,
      halfHeight: p.hh,
      materialKey: 'ice',
      label: 'ГОЛОЛЁД (ТРЕНИЕ 0.04)',
      tint: 'rgba(128, 214, 244, 0.17)',
      borderColor: 'rgba(155, 228, 255, 0.5)',
      weatherTrigger: 'freeze',
    });
  });

  // Shuffle which Quadrant gets which tactical Module
  const quadrantKeys: QuadrantKey[] = ['NW', 'NE', 'SW', 'SE'];
  const moduleOrder = shuffleWithRng<ModuleKind>(
    ['admin', 'barracks', 'warehouse', 'checkpoint'],
    rng,
  );
  const assignedModules = new Map<QuadrantKey, ModuleKind>();
  quadrantKeys.forEach((qk, idx) => {
    assignedModules.set(qk, moduleOrder[idx]);
  });

  const tunnelAnchors: Array<{ key: QuadrantKey; x: number; y: number; zoneName: string }> = [];

  for (const qk of quadrantKeys) {
    const q = QUADRANTS[qk];
    const mod = assignedModules.get(qk)!;
    const { cx, cy } = q;

    if (mod === 'admin') {
      zones.push({
        id: `zone_${qk}_admin`,
        name: 'Административный корпус',
        shortName: 'Админ. блок',
        minX: q.minX,
        minY: q.minY,
        maxX: q.maxX,
        maxY: q.maxY,
        color: '#8aa495',
      });
      tilePaints.push({
        minX: cx - 416,
        minY: cy - 336,
        maxX: cx + 416,
        maxY: cy + 336,
        kind: 'concrete',
      });
      indoorRects.push({
        minX: cx - 400,
        minY: cy - 320,
        maxX: cx + 400,
        maxY: cy + 320,
      });

      // Outer walls with shoot-through windows & doorways
      obstacles.push(
        { name: 'АДМ-С-З', x: cx - 298, y: cy - 320, w: 236, h: 32, ext: 22, kind: 'wall' },
        { name: 'АДМ-ОКНО-С1', x: cx - 110, y: cy - 320, w: 140, h: 20, ext: 10, kind: 'window', label: 'ОКНО' },
        { name: 'АДМ-С-Ц', x: cx + 30, y: cy - 320, w: 140, h: 32, ext: 22, kind: 'wall' },
        { name: 'АДМ-ОКНО-С2', x: cx + 170, y: cy - 320, w: 140, h: 20, ext: 10, kind: 'window', label: 'ОКНО' },
        { name: 'АДМ-С-В', x: cx + 328, y: cy - 320, w: 176, h: 32, ext: 22, kind: 'wall' },

        { name: 'АДМ-Ю-З', x: cx - 253, y: cy + 320, w: 326, h: 32, ext: 22, kind: 'wall' },
        { name: 'АДМ-Ю-В', x: cx + 253, y: cy + 320, w: 326, h: 32, ext: 22, kind: 'wall' },

        { name: 'АДМ-З-С', x: cx - 400, y: cy - 192, w: 32, h: 224, ext: 22, kind: 'wall' },
        { name: 'АДМ-ОКНО-З', x: cx - 400, y: cy, w: 20, h: 160, ext: 10, kind: 'window', label: 'ОКНО' },
        { name: 'АДМ-З-Ю', x: cx - 400, y: cy + 192, w: 32, h: 224, ext: 22, kind: 'wall' },

        { name: 'АДМ-В-С', x: cx + 400, y: cy - 192, w: 32, h: 224, ext: 22, kind: 'wall' },
        { name: 'АДМ-В-Ю', x: cx + 400, y: cy + 192, w: 32, h: 224, ext: 22, kind: 'wall' },

        // Interior wall + desk
        { name: 'КОРИДОР-АДМ', x: cx - 252, y: cy - 20, w: 264, h: 26, ext: 20, kind: 'wall' },
        { name: 'КОРИДОР-АДМ-В', x: cx + 318, y: cy - 20, w: 132, h: 26, ext: 20, kind: 'wall' },
        { name: 'СТОЛ-АРХИВ', x: cx - 180, y: cy + 165, w: 120, h: 46, ext: 14, kind: 'container', label: 'АРХИВ' },
      );

      // Destructible partition & wooden crate
      destructibles.push(
        {
          id: 'dest_admin_part',
          name: 'ПЕРЕГОРОДКА АДМ',
          kind: 'partition',
          x: cx + 160,
          y: cy - 20,
          width: 140,
          height: 22,
          hp: 55,
          maxHp: 55,
          destroyed: false,
          dropsBonus: false,
        },
        {
          id: 'dest_admin_crate',
          name: 'ТАРА АДМ',
          kind: 'wooden_crate',
          x: cx + 270,
          y: cy + 180,
          width: 40,
          height: 40,
          hp: 35,
          maxHp: 35,
          destroyed: false,
          dropsBonus: true,
        },
      );

      doors.push(
        {
          id: 'door_admin_south',
          name: 'Дверь АДМ (Юг)',
          x: cx,
          y: cy + 320,
          width: 174,
          height: 22,
          isOpen: false,
        },
        {
          id: 'door_admin_east',
          name: 'Дверь АДМ (Восток)',
          x: cx + 400,
          y: cy,
          width: 22,
          height: 154,
          isOpen: false,
        },
      );

      lights.push(
        {
          id: 'light_admin_hall',
          name: 'СВЕТ АДМ-ХОЛЛ',
          x: cx,
          y: cy + 140,
          radius: 340,
          color: 'rgba(235, 224, 185, 0.24)',
          intensity: 0.92,
          enabled: false,
        },
        {
          id: 'light_admin_office',
          name: 'СВЕТ АДМ-КАБИНЕТ',
          x: cx - 160,
          y: cy - 170,
          radius: 320,
          color: 'rgba(235, 224, 185, 0.24)',
          intensity: 0.92,
          enabled: false,
        },
      );

      cameras.push({
        id: 'cam_admin_hall',
        name: 'Камера АДМ',
        x: cx,
        y: cy - 282,
        baseAngle: Math.PI * 0.5,
        sweepAmplitude: 0.65,
        sweepSpeed: 0.9,
        range: 310,
        fovSpread: 0.58,
        zoneBreakerId: 'switch_admin',
        angle: Math.PI * 0.5,
        powered: false,
        destroyed: false,
        alertCooldown: 0,
        spotting: false,
      });

      lightSwitches.push({
        id: 'switch_admin',
        name: 'Электрощиток АДМ',
        x: cx + 130,
        y: cy + 265,
        targetLightIds: ['light_admin_hall', 'light_admin_office'],
        targetCameraIds: ['cam_admin_hall'],
        isOn: false,
      });

      safes.push({
        id: 'safe_admin',
        name: 'Сейф электроники',
        x: cx - 280,
        y: cy - 210,
        grantsKeycard: 'blue',
        creditsReward: 350,
        looted: false,
      });

      lootContainers.push({
        id: 'crate_admin_med',
        name: 'Медконтейнер АДМ',
        x: cx + 290,
        y: cy - 220,
        tier: 'medical',
        visualKind: 'crate',
      });

      decals.push(
        { kind: 'crack', x: cx - 90, y: cy + 90, width: 92, height: 22, rotation: 0.4, alpha: 0.62 },
        { kind: 'crack', x: cx + 140, y: cy - 140, width: 84, height: 20, rotation: 1.8, alpha: 0.58 },
      );

      enemySpawns.push(
        {
          id: 'enemy_admin_corridor',
          name: 'Патрульный АДМ',
          role: 'scav',
          patrol: [
            { x: cx - 220, y: cy + 120 },
            { x: cx + 200, y: cy + 120 },
          ],
        },
        {
          id: 'enemy_admin_office',
          name: 'Охранник сейфа',
          role: 'raider',
          patrol: [
            { x: cx - 140, y: cy - 180 },
            { x: cx + 140, y: cy - 180 },
          ],
        },
      );

      tunnelAnchors.push({ key: qk, x: cx - 448, y: cy + 350, zoneName: 'Админ. блок' });
    } else if (mod === 'barracks') {
      zones.push({
        id: `zone_${qk}_barracks`,
        name: 'Казармы и Оружейная',
        shortName: 'Казармы',
        minX: q.minX,
        minY: q.minY,
        maxX: q.maxX,
        maxY: q.maxY,
        color: '#d99b26',
      });
      tilePaints.push({
        minX: cx - 416,
        minY: cy - 336,
        maxX: cx + 416,
        maxY: cy + 336,
        kind: 'concrete',
      });
      tilePaints.push({
        minX: cx + 80,
        minY: cy - 320,
        maxX: cx + 400,
        maxY: cy + 80,
        kind: 'metal',
      });
      indoorRects.push({
        minX: cx - 400,
        minY: cy - 320,
        maxX: cx + 400,
        maxY: cy + 320,
      });

      obstacles.push(
        // Outer shell
        { name: 'КАЗ-С-З', x: cx - 178, y: cy - 320, w: 476, h: 32, ext: 22, kind: 'wall' },
        { name: 'КАЗ-ОКНО-С', x: cx + 140, y: cy - 320, w: 160, h: 20, ext: 10, kind: 'window', label: 'БОЙНИЦА' },
        { name: 'КАЗ-С-В', x: cx + 318, y: cy - 320, w: 196, h: 32, ext: 22, kind: 'wall' },

        { name: 'КАЗ-Ю-З', x: cx - 253, y: cy + 320, w: 326, h: 32, ext: 22, kind: 'wall' },
        { name: 'КАЗ-Ю-В', x: cx + 253, y: cy + 320, w: 326, h: 32, ext: 22, kind: 'wall' },

        { name: 'КАЗ-З-С', x: cx - 400, y: cy - 207, w: 32, h: 226, ext: 22, kind: 'wall' },
        { name: 'КАЗ-З-Ю', x: cx - 400, y: cy + 207, w: 32, h: 226, ext: 22, kind: 'wall' },

        { name: 'КАЗ-В-С', x: cx + 400, y: cy - 192, w: 32, h: 224, ext: 22, kind: 'wall' },
        { name: 'КАЗ-ОКНО-В', x: cx + 400, y: cy, w: 20, h: 160, ext: 10, kind: 'window', label: 'БОЙНИЦА' },
        { name: 'КАЗ-В-Ю', x: cx + 400, y: cy + 192, w: 32, h: 224, ext: 22, kind: 'wall' },

        // Armory Vault interior walls (NE sub-room: x in [+80..+400], y in [-320..+80])
        { name: 'ОРУЖ-СТЕНА-С', x: cx + 80, y: cy - 232, w: 28, h: 144, ext: 22, kind: 'wall' },
        { name: 'ОРУЖ-ОКНО', x: cx + 80, y: cy - 100, w: 18, h: 120, ext: 10, kind: 'window', label: 'БРОНЕСТЕКЛО' },
        { name: 'ОРУЖ-СТЕНА-Ю', x: cx + 80, y: cy + 20, w: 28, h: 120, ext: 22, kind: 'wall' },
        { name: 'ОРУЖ-СТЕНА-В', x: cx + 324, y: cy + 80, w: 120, h: 28, ext: 22, kind: 'wall' },

        // Barracks bunks / lockers
        { name: 'КОЙКА-01', x: cx - 230, y: cy - 170, w: 140, h: 46, ext: 14, kind: 'container', fill: '#262d24', topFill: '#374234', label: 'КАЗАРМА' },
        { name: 'КОЙКА-02', x: cx - 230, y: cy + 140, w: 140, h: 46, ext: 14, kind: 'container', fill: '#262d24', topFill: '#374234', label: 'ШКАФЫ' },
      );

      destructibles.push(
        {
          id: 'dest_barracks_crate_1',
          name: 'ЯЩИК БОЕПРИПАСОВ',
          kind: 'wooden_crate',
          x: cx - 60,
          y: cy - 190,
          width: 42,
          height: 42,
          hp: 36,
          maxHp: 36,
          destroyed: false,
          dropsBonus: true,
        },
        {
          id: 'dest_barracks_part',
          name: 'ПЕРЕГОРОДКА КАЗАРМ',
          kind: 'partition',
          x: cx - 80,
          y: cy + 80,
          width: 24,
          height: 130,
          hp: 50,
          maxHp: 50,
          destroyed: false,
          dropsBonus: false,
        },
      );

      doors.push(
        {
          id: 'door_barracks_south',
          name: 'Дверь Казармы (Юг)',
          x: cx,
          y: cy + 320,
          width: 174,
          height: 22,
          isOpen: false,
        },
        {
          id: 'door_barracks_west',
          name: 'Дверь Казармы (Запад)',
          x: cx - 400,
          y: cy,
          width: 22,
          height: 182,
          isOpen: false,
        },
        {
          id: 'armory_door',
          name: 'Дверь Оружейной',
          x: cx + 172,
          y: cy + 80,
          width: 154,
          height: 24,
          requiredKeycard: 'blue',
          isOpen: false,
          unlocked: false,
        },
      );

      lights.push(
        {
          id: 'light_barracks_main',
          name: 'СВЕТ КАЗАРМ',
          x: cx - 140,
          y: cy,
          radius: 340,
          color: 'rgba(235, 198, 130, 0.22)',
          intensity: 0.9,
          enabled: false,
        },
        {
          id: 'light_armory_vault',
          name: 'СВЕТ ОРУЖЕЙНОЙ',
          x: cx + 240,
          y: cy - 140,
          radius: 260,
          color: 'rgba(92, 184, 219, 0.22)',
          intensity: 0.88,
          enabled: true,
        },
      );

      cameras.push({
        id: 'cam_barracks',
        name: 'Камера Оружейной',
        x: cx - 350,
        y: cy - 275,
        baseAngle: 0.55,
        sweepAmplitude: 0.58,
        sweepSpeed: 0.85,
        range: 320,
        fovSpread: 0.56,
        zoneBreakerId: 'switch_barracks',
        angle: 0.55,
        powered: true,
        destroyed: false,
        alertCooldown: 0,
        spotting: false,
      });

      lightSwitches.push({
        id: 'switch_barracks',
        name: 'Электрощиток Казарм',
        x: cx - 140,
        y: cy + 265,
        targetLightIds: ['light_barracks_main'],
        targetCameraIds: ['cam_barracks'],
        isOn: false,
      });

      safes.push({
        id: 'safe_armory',
        name: 'Оружейный сейф',
        x: cx + 280,
        y: cy - 210,
        grantsKeycard: 'red',
        creditsReward: 450,
        looted: false,
      });

      lootContainers.push(
        {
          id: 'crate_armory_mil',
          name: 'Ящик вооружения',
          x: cx + 280,
          y: cy - 75,
          tier: 'military',
          visualKind: 'crate',
        },
        {
          id: 'crate_barracks_std',
          name: 'Вещевой ящик',
          x: cx - 290,
          y: cy + 220,
          tier: 'standard',
          visualKind: 'crate',
        },
      );

      decals.push({
        kind: 'caution_line',
        x: cx + 172,
        y: cy + 108,
        width: 140,
        height: 10,
        rotation: 0,
        alpha: 0.65,
      });

      enemySpawns.push(
        {
          id: 'enemy_barracks_guard',
          name: 'Часовой казармы',
          role: 'scav',
          patrol: [
            { x: cx - 180, y: cy - 40 },
            { x: cx - 40, y: cy + 190 },
          ],
        },
        {
          id: 'enemy_barracks_raider',
          name: 'Спецназовец Оружейной',
          role: 'raider',
          patrol: [
            { x: cx + 160, y: cy + 210 },
            { x: cx + 310, y: cy + 160 },
          ],
        },
      );

      tunnelAnchors.push({ key: qk, x: cx + 448, y: cy + 350, zoneName: 'Казармы' });
    } else if (mod === 'warehouse') {
      zones.push({
        id: `zone_${qk}_warehouse`,
        name: 'Затопленный ледяной склад',
        shortName: 'Ледяной склад',
        minX: q.minX,
        minY: q.minY,
        maxX: q.maxX,
        maxY: q.maxY,
        color: '#5cb8db',
      });
      tilePaints.push({
        minX: cx - 416,
        minY: cy - 320,
        maxX: cx + 416,
        maxY: cy + 320,
        kind: 'metal',
      });
      tilePaints.push({
        minX: cx - 352,
        minY: cy - 256,
        maxX: cx + 352,
        maxY: cy + 256,
        kind: 'ice',
      });
      indoorRects.push({
        minX: cx - 400,
        minY: cy - 310,
        maxX: cx + 400,
        maxY: cy + 310,
      });

      surfaceZones.push({
        id: 'zone_ice_warehouse_floor',
        name: 'Зона_Лёд_Склад',
        x: cx,
        y: cy,
        halfWidth: 345,
        halfHeight: 245,
        materialKey: 'ice',
        label: 'ТРЕНИЕ: ЛЁД (0.04)',
        tint: 'rgba(92, 184, 219, 0.11)',
        borderColor: 'rgba(130, 212, 240, 0.44)',
      });

      obstacles.push(
        { name: 'СКЛАД-С-З', x: cx - 298, y: cy - 310, w: 236, h: 32, ext: 22, kind: 'wall' },
        { name: 'СКЛАД-ОКНО-С', x: cx - 100, y: cy - 310, w: 160, h: 20, ext: 10, kind: 'window', label: 'ОКНО' },
        { name: 'СКЛАД-С-В', x: cx + 198, y: cy - 310, w: 436, h: 32, ext: 22, kind: 'wall' },

        { name: 'СКЛАД-Ю-З', x: cx - 260, y: cy + 310, w: 312, h: 32, ext: 22, kind: 'wall' },
        { name: 'СКЛАД-Ю-В', x: cx + 260, y: cy + 310, w: 312, h: 32, ext: 22, kind: 'wall' },

        { name: 'СКЛАД-З-С', x: cx - 400, y: cy - 200, w: 32, h: 220, ext: 22, kind: 'wall' },
        { name: 'СКЛАД-З-Ю', x: cx - 400, y: cy + 200, w: 32, h: 220, ext: 22, kind: 'wall' },

        { name: 'СКЛАД-В-С', x: cx + 400, y: cy - 190, w: 32, h: 220, ext: 22, kind: 'wall' },
        { name: 'СКЛАД-ОКНО-В', x: cx + 400, y: cy, w: 20, h: 160, ext: 10, kind: 'window', label: 'ОКНО' },
        { name: 'СКЛАД-В-Ю', x: cx + 400, y: cy + 190, w: 32, h: 220, ext: 22, kind: 'wall' },

        { name: 'СТЕЛЛАЖ-01', x: cx - 210, y: cy - 170, w: 150, h: 46, ext: 20, kind: 'container', fill: '#1b272c', topFill: '#27383f', stroke: '#5cb8db', label: 'СТЕЛЛАЖ-01' },
        { name: 'СТЕЛЛАЖ-02', x: cx + 210, y: cy - 170, w: 150, h: 46, ext: 20, kind: 'container', fill: '#1b272c', topFill: '#27383f', stroke: '#5cb8db', label: 'СТЕЛЛАЖ-02' },
        { name: 'СТЕЛЛАЖ-03', x: cx + 210, y: cy + 160, w: 150, h: 46, ext: 20, kind: 'container', fill: '#1b272c', topFill: '#27383f', stroke: '#5cb8db', label: 'СТЕЛЛАЖ-03' },
      );

      barrels.push(
        { id: 'fuel_barrel_01', label: 'ТОПЛИВО-01', x: cx - 120, y: cy - 30 },
        { id: 'fuel_barrel_02', label: 'ТОПЛИВО-02', x: cx + 110, y: cy - 40 },
        { id: 'fuel_barrel_03', label: 'ТОПЛИВО-03', x: cx - 90, y: cy + 110 },
        { id: 'fuel_barrel_04', label: 'ТОПЛИВО-04', x: cx + 130, y: cy + 95 },
      );

      destructibles.push({
        id: 'dest_warehouse_crate',
        name: 'ДЕРЕВЯННЫЙ ЯЩИК',
        kind: 'wooden_crate',
        x: cx,
        y: cy - 170,
        width: 44,
        height: 44,
        hp: 35,
        maxHp: 35,
        destroyed: false,
        dropsBonus: true,
      });

      doors.push(
        {
          id: 'door_ice_west',
          name: 'Ворота Склада (Запад)',
          x: cx - 400,
          y: cy,
          width: 24,
          height: 176,
          isOpen: false,
        },
        {
          id: 'door_ice_south',
          name: 'Ворота Склада (Юг)',
          x: cx,
          y: cy + 310,
          width: 204,
          height: 24,
          isOpen: false,
        },
      );

      lights.push(
        {
          id: 'light_ice_1',
          name: 'СВЕТ СКЛАД-1',
          x: cx - 160,
          y: cy,
          radius: 350,
          color: 'rgba(143, 224, 255, 0.22)',
          intensity: 0.9,
          enabled: false,
        },
        {
          id: 'light_ice_2',
          name: 'СВЕТ СКЛАД-2',
          x: cx + 160,
          y: cy,
          radius: 350,
          color: 'rgba(143, 224, 255, 0.22)',
          intensity: 0.9,
          enabled: false,
        },
      );

      cameras.push({
        id: 'cam_ice',
        name: 'Камера Склада',
        x: cx + 350,
        y: cy - 260,
        baseAngle: 2.35,
        sweepAmplitude: 0.55,
        sweepSpeed: 0.95,
        range: 310,
        fovSpread: 0.55,
        zoneBreakerId: 'switch_ice',
        angle: 2.35,
        powered: false,
        destroyed: false,
        alertCooldown: 0,
        spotting: false,
      });

      lightSwitches.push({
        id: 'switch_ice',
        name: 'Щиток Склада',
        x: cx - 340,
        y: cy - 245,
        targetLightIds: ['light_ice_1', 'light_ice_2'],
        targetCameraIds: ['cam_ice'],
        isOn: false,
      });

      lootContainers.push({
        id: 'crate_ice_tech',
        name: 'Тех-ящик Склада',
        x: cx + 290,
        y: cy - 245,
        tier: 'tech',
        visualKind: 'crate',
      });

      decals.push({
        kind: 'crack',
        x: cx - 60,
        y: cy + 20,
        width: 100,
        height: 24,
        rotation: 0.7,
        alpha: 0.65,
      });

      enemySpawns.push(
        {
          id: 'enemy_ice_south',
          name: 'Штурмовик склада',
          role: 'raider',
          patrol: [
            { x: cx - 220, y: cy + 60 },
            { x: cx + 180, y: cy + 210 },
          ],
        },
        {
          id: 'enemy_ice_north',
          name: 'Дозорный льда',
          role: 'scav',
          patrol: [
            { x: cx + 180, y: cy - 90 },
            { x: cx - 180, y: cy - 90 },
          ],
        },
      );

      tunnelAnchors.push({ key: qk, x: cx - 448, y: cy - 350, zoneName: 'Ледяной склад' });
    } else {
      // Checkpoint + Abandoned Vehicle Yard + Watchtower + Proximity Mines
      zones.push({
        id: `zone_${qk}_checkpoint`,
        name: 'Блокпост и Автостоянка',
        shortName: 'Блокпост',
        minX: q.minX,
        minY: q.minY,
        maxX: q.maxX,
        maxY: q.maxY,
        color: '#5ea87b',
      });
      tilePaints.push({
        minX: cx - 420,
        minY: cy - 330,
        maxX: cx + 420,
        maxY: cy + 330,
        kind: 'asphalt',
      });

      obstacles.push(
        // Checkpoint guardhouse with window & barricades
        { name: 'БЛОКПОСТ-СТЕНА', x: cx - 260, y: cy - 210, w: 180, h: 28, ext: 18, kind: 'wall', label: 'КПП' },
        { name: 'БОЙНИЦА КПП', x: cx - 260, y: cy - 90, w: 140, h: 20, ext: 10, kind: 'window', label: 'БОЙНИЦА' },
        { name: 'БАРРИКАДА-1', x: cx + 20, y: cy - 220, w: 130, h: 32, ext: 14, kind: 'barricade', label: 'МЕШКИ С ПЕСКОМ' },
        { name: 'БАРРИКАДА-2', x: cx + 220, y: cy + 190, w: 140, h: 32, ext: 14, kind: 'barricade', label: 'ЗАГРАЖДЕНИЕ' },

        // Abandoned Vehicles
        {
          id: 'veh_pickup_01',
          name: 'БРОШЕННЫЙ ПИКАП',
          x: cx + 170,
          y: cy - 95,
          w: 112,
          h: 54,
          ext: 18,
          kind: 'vehicle',
          fill: '#233229',
          topFill: '#33483c',
          stroke: '#8ce0ad',
          label: 'ПИКАП [БАГАЖНИК]',
        },
        {
          id: 'veh_sedan_02',
          name: 'РАЗБИТЫЙ СЕДАН',
          x: cx - 140,
          y: cy + 175,
          w: 106,
          h: 50,
          ext: 16,
          kind: 'vehicle',
          fill: '#2c2520',
          topFill: '#453930',
          stroke: '#ebb03c',
          label: 'СЕДАН [БАГАЖНИК]',
        },

        // Watchtower pedestal
        {
          id: 'watchtower_pillar_01',
          name: 'СНАЙПЕРСКАЯ ВЫШКА',
          x: cx + 290,
          y: cy - 230,
          w: 44,
          h: 44,
          radius: 24,
          kind: 'tree',
          fill: '#262119',
          topFill: '#403627',
          stroke: '#ebb03c',
          label: 'ВЫШКА ПРОЖЕКТ.',
        },

        // Trees/rocks on edge
        { name: 'СОСНА-КПП-1', x: cx - 350, y: cy + 250, w: 60, h: 60, radius: 30, kind: 'tree', fill: '#132018', topFill: '#1a2d21', stroke: '#3f694e' },
        { name: 'СОСНА-КПП-2', x: cx + 350, y: cy + 250, w: 60, h: 60, radius: 28, kind: 'tree', fill: '#132018', topFill: '#1a2d21', stroke: '#3f694e' },
      );

      // Watchtower sweeping spotlight
      watchtowers.push({
        id: 'watchtower_01',
        name: 'Вышка Блокпоста',
        x: cx + 290,
        y: cy - 230,
        baseAngle: 2.35,
        sweepAmplitude: 0.72,
        sweepSpeed: 0.72,
        range: 460,
        spread: 0.5,
        zoneBreakerId: 'switch_kpp',
        angle: 2.35,
        powered: true,
        alertCooldown: 0,
        spotting: false,
      });

      lights.push({
        id: 'light_kpp_overhead',
        name: 'МАЧТА КПП',
        x: cx - 150,
        y: cy - 150,
        radius: 300,
        color: 'rgba(94, 168, 123, 0.22)',
        intensity: 0.88,
        enabled: true,
      });

      lightSwitches.push({
        id: 'switch_kpp',
        name: 'Рубильник Вышки и КПП',
        x: cx - 340,
        y: cy - 170,
        targetLightIds: ['light_kpp_overhead'],
        targetWatchtowerIds: ['watchtower_01'],
        isOn: true,
      });

      // Proximity Mines guarding road approaches (placed cleanly away from car trunks and spawns)
      mines.push(
        { id: 'mine_kpp_1', x: cx - 20, y: cy - 285, triggerRadius: 26, detonated: false },
        { id: 'mine_kpp_2', x: cx + 250, y: cy + 60, triggerRadius: 26, detonated: false },
        { id: 'mine_kpp_3', x: cx - 270, y: cy + 65, triggerRadius: 26, detonated: false },
      );

      destructibles.push({
        id: 'dest_kpp_crate',
        name: 'СНАБЖЕНИЕ КПП',
        kind: 'wooden_crate',
        x: cx - 30,
        y: cy + 20,
        width: 42,
        height: 42,
        hp: 34,
        maxHp: 34,
        destroyed: false,
        dropsBonus: true,
      });

      // Searchable Vehicle Trunks + KPP crate
      lootContainers.push(
        {
          id: 'car_trunk_pickup',
          name: 'Багажник пикапа',
          x: cx + 245,
          y: cy - 95,
          tier: 'military',
          visualKind: 'trunk',
        },
        {
          id: 'car_trunk_sedan',
          name: 'Багажник седана',
          x: cx - 212,
          y: cy + 175,
          tier: 'medical',
          visualKind: 'trunk',
        },
        {
          id: 'crate_kpp_supply',
          name: 'Ящик блокпоста',
          x: cx - 220,
          y: cy - 150,
          tier: 'standard',
          visualKind: 'crate',
        },
      );

      surfaceZones.push({
        id: 'zone_mud_kpp',
        name: 'Грязь_Блокпоста',
        x: cx + 30,
        y: cy + 140,
        halfWidth: 120,
        halfHeight: 75,
        materialKey: 'mud',
        label: 'ТРЕНИЕ: МАЗУТ И ГРЯЗЬ (0.85)',
        tint: 'rgba(138, 98, 56, 0.17)',
        borderColor: 'rgba(186, 138, 86, 0.45)',
      });

      decals.push(
        { kind: 'oil_stain', x: cx + 170, y: cy - 70, width: 88, height: 64, rotation: 0.3, alpha: 0.55 },
        { kind: 'foliage', x: cx - 310, y: cy + 220, width: 70, height: 52, rotation: 0.2, alpha: 0.78 },
      );

      enemySpawns.push(
        {
          id: 'enemy_kpp_patrol',
          name: 'Часовой Блокпоста',
          role: 'scav',
          patrol: [
            { x: cx - 60, y: cy - 140 },
            { x: cx + 90, y: cy + 20 },
          ],
        },
        {
          id: 'enemy_kpp_sniper',
          name: 'Стрелок вышки',
          role: 'raider',
          patrol: [
            { x: cx + 190, y: cy - 190 },
            { x: cx + 340, y: cy - 80 },
          ],
        },
      );

      tunnelAnchors.push({ key: qk, x: cx + 448, y: cy - 350, zoneName: 'Блокпост' });
    }
  }

  // Central Bunker (always near center, entrance randomly faces South or North)
  const bunkerSouthDoor = rng() < 0.5;
  zones.push({
    id: 'zone_central_bunker',
    name: 'Центральный бункер',
    shortName: 'Бункер',
    minX: -360,
    minY: -360,
    maxX: 360,
    maxY: 160,
    color: '#e06354',
  });
  tilePaints.push({ minX: -360, minY: -360, maxX: 360, maxY: 160, kind: 'concrete' });
  indoorRects.push({ minX: -360, minY: -360, maxX: 360, maxY: 160 });

  // Bunker walls (east/west full, entrance side split with embrasure windows + locked red keycard door)
  obstacles.push(
    { name: 'БУНКЕР-ЗАПАД', x: -360, y: -100, w: 36, h: 520, ext: 26, kind: 'wall' },
    { name: 'БУНКЕР-ВОСТОК', x: 360, y: -100, w: 36, h: 520, ext: 26, kind: 'wall' },
  );

  const bunkerDoorY = bunkerSouthDoor ? 160 : -360;
  const bunkerBackY = bunkerSouthDoor ? -360 : 160;
  tilePaints.push({
    minX: -128,
    minY: bunkerDoorY - 64,
    maxX: 128,
    maxY: bunkerDoorY + 64,
    kind: 'hazard',
  });

  obstacles.push(
    { name: 'БУНКЕР-ТЫЛ', x: 0, y: bunkerBackY, w: 720, h: 36, ext: 26, kind: 'wall' },
    { name: 'БУНКЕР-ФАСАД-З', x: -275, y: bunkerDoorY, w: 170, h: 36, ext: 26, kind: 'wall' },
    { name: 'БОЙНИЦА-БУНК-З', x: -135, y: bunkerDoorY, w: 110, h: 20, ext: 12, kind: 'window', label: 'БОЙНИЦА' },
    { name: 'БОЙНИЦА-БУНК-В', x: 135, y: bunkerDoorY, w: 110, h: 20, ext: 12, kind: 'window', label: 'БОЙНИЦА' },
    { name: 'БУНКЕР-ФАСАД-В', x: 275, y: bunkerDoorY, w: 170, h: 36, ext: 26, kind: 'wall' },
  );

  const bunkerTurretY = bunkerSouthDoor ? -250 : 50;
  const bunkerStashY = bunkerSouthDoor ? -155 : -45;
  const bunkerCrateY = bunkerSouthDoor ? -25 : -175;

  lootContainers.push({
    id: 'crate_bunker_spec',
    name: 'Спец-ящик Бункера',
    x: 0,
    y: bunkerCrateY,
    tier: 'military',
    visualKind: 'crate',
  });

  cameras.push({
    id: 'cam_bunker_gate',
    name: 'Камера Бункера',
    x: 0,
    y: bunkerSouthDoor ? 225 : -425,
    baseAngle: bunkerSouthDoor ? Math.PI * 0.5 : -Math.PI * 0.5,
    sweepAmplitude: 0.7,
    sweepSpeed: 0.95,
    range: 300,
    fovSpread: 0.6,
    angle: bunkerSouthDoor ? Math.PI * 0.5 : -Math.PI * 0.5,
    powered: true,
    destroyed: false,
    alertCooldown: 0,
    spotting: false,
  });

  enemySpawns.push({
    id: 'enemy_bunker_guard',
    name: 'Страж Бункера',
    role: 'raider',
    patrol: [
      { x: -170, y: -90 },
      { x: 170, y: -90 },
    ],
  });

  // Connect Underground Tunnel Hatches in 2 diagonal pairs!
  const anchorNW = tunnelAnchors.find((t) => t.key === 'NW')!;
  const anchorSE = tunnelAnchors.find((t) => t.key === 'SE')!;
  const anchorNE = tunnelAnchors.find((t) => t.key === 'NE')!;
  const anchorSW = tunnelAnchors.find((t) => t.key === 'SW')!;

  tunnels.push(
    {
      id: 'tunnel_nw',
      name: `Коллектор (${anchorNW.zoneName})`,
      x: anchorNW.x,
      y: anchorNW.y,
      targetId: 'tunnel_se',
      targetName: anchorSE.zoneName,
      targetX: anchorSE.x,
      targetY: anchorSE.y,
      zoneLabel: anchorNW.zoneName,
    },
    {
      id: 'tunnel_se',
      name: `Коллектор (${anchorSE.zoneName})`,
      x: anchorSE.x,
      y: anchorSE.y,
      targetId: 'tunnel_nw',
      targetName: anchorNW.zoneName,
      targetX: anchorNW.x,
      targetY: anchorNW.y,
      zoneLabel: anchorSE.zoneName,
    },
    {
      id: 'tunnel_ne',
      name: `Подземный ход (${anchorNE.zoneName})`,
      x: anchorNE.x,
      y: anchorNE.y,
      targetId: 'tunnel_sw',
      targetName: anchorSW.zoneName,
      targetX: anchorSW.x,
      targetY: anchorSW.y,
      zoneLabel: anchorNE.zoneName,
    },
    {
      id: 'tunnel_sw',
      name: `Подземный ход (${anchorSW.zoneName})`,
      x: anchorSW.x,
      y: anchorSW.y,
      targetId: 'tunnel_ne',
      targetName: anchorNE.zoneName,
      targetX: anchorNE.x,
      targetY: anchorNE.y,
      zoneLabel: anchorSW.zoneName,
    },
  );

  // Randomize Yard Generator position (either North Plaza or South Plaza)
  const generatorCandidates = [
    { x: 0, y: -620 },
    { x: -210, y: -680 },
    { x: 210, y: -680 },
    { x: 0, y: 520 },
  ];
  const generatorPos = generatorCandidates[Math.floor(rng() * generatorCandidates.length)];

  // Randomize Player Spawn on open perimeter approaches, ensuring distance from mines/obstacles/enemies
  const spawnCandidates = [
    { x: -1530, y: 240 },
    { x: 1530, y: 240 },
    { x: -436, y: 1140 },
    { x: 436, y: 1140 },
    { x: -436, y: -1140 },
    { x: 436, y: -1140 },
  ];
  const spawnIndex = Math.floor(rng() * spawnCandidates.length);
  const playerSpawn = spawnCandidates[spawnIndex];

  // Pick 3 dynamic Extraction Points from outer perimeter slots far from playerSpawn
  const extractionSlots = shuffleWithRng(
    [
      { x: 0, y: -1125, hw: 92, hh: 52 },
      { x: 0, y: 1125, hw: 92, hh: 52 },
      { x: -1525, y: -480, hw: 54, hh: 88 },
      { x: 1525, y: -480, hw: 54, hh: 88 },
      { x: -1525, y: 640, hw: 54, hh: 88 },
      { x: 1525, y: 640, hw: 54, hh: 88 },
    ].filter((s) => Math.hypot(s.x - playerSpawn.x, s.y - playerSpawn.y) > 780),
    rng,
  );

  const openSlot = extractionSlots[0] ?? { x: 0, y: 1125, hw: 92, hh: 52 };
  const powerSlot = extractionSlots[1] ?? { x: 0, y: -1125, hw: 92, hh: 52 };
  const paidSlot = extractionSlots[2] ?? { x: 1525, y: 640, hw: 54, hh: 88 };

  const openIsBoat = rng() < 0.5;
  const extractions: ExtractionPointState[] = [
    {
      id: 'extract_south_open',
      name: openIsBoat ? 'Катер у причала' : 'Зелёный дым',
      x: openSlot.x,
      y: openSlot.y,
      halfWidth: openSlot.hw,
      halfHeight: openSlot.hh,
      kind: 'always',
      visualKind: openIsBoat ? 'boat' : 'smoke',
      cost: 0,
      status: 'open',
    },
    {
      id: 'extract_north_power',
      name: 'Вертолётная площадка',
      x: powerSlot.x,
      y: powerSlot.y,
      halfWidth: powerSlot.hw,
      halfHeight: powerSlot.hh,
      kind: 'generator',
      visualKind: 'heli',
      cost: 0,
      status: 'locked_power',
    },
    {
      id: 'extract_east_paid',
      name: 'Контрабандный катер',
      x: paidSlot.x,
      y: paidSlot.y,
      halfWidth: paidSlot.hw,
      halfHeight: paidSlot.hh,
      kind: 'paid',
      visualKind: 'boat',
      cost: 450,
      status: 'locked_paid',
    },
  ];

  for (const ext of extractions) {
    tilePaints.push({
      minX: ext.x - ext.halfWidth,
      minY: ext.y - ext.halfHeight,
      maxX: ext.x + ext.halfWidth,
      maxY: ext.y + ext.halfHeight,
      kind: 'hazard',
    });
  }

  const sectorIndex = (seed % 89) + 10;
  const sectorSubtitle = SECTOR_TITLES[seed % SECTOR_TITLES.length];

  return {
    seed,
    isProcedural: true,
    sectorTitle: `Сектор-${sectorIndex}: ${sectorSubtitle}`,
    zones,
    tilePaints,
    decals,
    surfaceZones,
    obstacles,
    lights,
    barrels,
    playerSpawn,
    safes,
    generatorPos,
    bunkerDoor: { x: 0, y: bunkerDoorY, w: 160, h: 30 },
    bunkerStashes: [
      {
        id: 'bunker_stash_left',
        name: 'СХРОН-01',
        x: -210,
        y: bunkerStashY,
        credits: 400,
        label: 'СХРОН-01 [E]',
      },
      {
        id: 'bunker_stash_right',
        name: 'СХРОН-02',
        x: 210,
        y: bunkerStashY,
        credits: 450,
        label: 'СХРОН-02 [E]',
      },
    ],
    bunkerTurretPos: { x: 0, y: bunkerTurretY },
    bunkerSirenRect: { x: -360, y: -360, width: 720, height: 520 },
    doors,
    lightSwitches,
    lootContainers,
    extractions,
    tunnels,
    mines,
    destructibles,
    cameras,
    watchtowers,
    enemySpawns,
    indoorRects,
  };
}
