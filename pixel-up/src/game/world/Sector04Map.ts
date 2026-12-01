import {
  AnimationComponent,
  ColliderComponent,
  Engine,
  LightSourceComponent,
  PhysicsBodyComponent,
  PhysicsMaterials,
  ShapeRenderComponent,
  SpriteComponent,
  SurfaceZoneComponent,
  TransformComponent,
  WorldMap,
} from '../../engine';
import {
  SECTOR_04_BOUNDS,
  SECTOR_POI_COORDS,
  Sector04State,
} from './Sector04State';
import type { SectorLayoutPlan } from './SectorTypes';

export interface ExplosiveBarrelDef {
  id: string;
  label: string;
  x: number;
  y: number;
}

export const EXPLOSIVE_BARRELS: readonly ExplosiveBarrelDef[] = [
  { id: 'fuel_barrel_01', label: 'ТОПЛИВО-01', x: 800, y: -560 },
  { id: 'fuel_barrel_02', label: 'ТОПЛИВО-02', x: 1080, y: -640 },
  { id: 'fuel_barrel_03', label: 'ТОПЛИВО-03', x: 760, y: -340 },
  { id: 'fuel_barrel_04', label: 'ТОПЛИВО-04', x: 1180, y: -520 },
];

export function createSector04WorldMap(sectorState?: Sector04State): WorldMap {
  const map = new WorldMap(
    SECTOR_04_BOUNDS.cols,
    SECTOR_04_BOUNDS.rows,
    SECTOR_04_BOUNDS.tileSize,
  );

  const plan = sectorState?.layout;
  if (plan) {
    for (const paint of plan.tilePaints) {
      map.paintWorldRect(paint.minX, paint.minY, paint.maxX, paint.maxY, paint.kind);
    }
    for (const decal of plan.decals) {
      map.addDecal(decal);
    }
    return map;
  }

  // Classic static Sector-04 fallback
  map.paintWorldRect(-1536, 192, -640, 1152, 'forest');
  map.paintWorldRect(-1088, 320, -768, 576, 'concrete');
  map.paintWorldRect(-1280, 576, 1472, 832, 'asphalt');
  map.paintWorldRect(-640, 256, 1472, 1152, 'asphalt');
  map.paintWorldRect(-192, -1088, 192, 320, 'asphalt');
  map.paintWorldRect(-512, -704, 512, -448, 'asphalt');
  map.paintWorldRect(-1472, -1088, -512, -128, 'concrete');
  map.paintWorldRect(512, -1088, 1472, -128, 'metal');
  map.paintWorldRect(576, -980, 1408, -220, 'ice');
  map.paintWorldRect(-384, -384, 384, 192, 'concrete');
  map.paintWorldRect(-128, 128, 128, 256, 'hazard');
  map.paintWorldRect(-896, 1024, -640, 1152, 'hazard');
  map.paintWorldRect(-128, -1152, 128, -1024, 'hazard');
  map.paintWorldRect(1344, 576, 1536, 768, 'hazard');

  for (let x = -1180; x <= 1360; x += 260) {
    map.addDecal({
      kind: 'tire_track',
      x,
      y: 704,
      width: 180,
      height: 28,
      rotation: x % 520 === 0 ? 0.03 : -0.02,
      alpha: 0.42,
    });
  }
  return map;
}

export function populateSector04Entities(
  engine: Engine,
  sectorState: Sector04State,
): void {
  ensureSectorAssets(engine);
  const plan = sectorState.layout;
  if (plan) {
    populateFromProceduralPlan(engine, sectorState, plan);
    return;
  }

  // Classic static layout population
  spawnSurfaceZones(engine);
  spawnZone1ForestAndKpp(engine);
  spawnZone2CargoYard(engine);
  spawnZone3AdminBuilding(engine);
  spawnZone4IceWarehouse(engine);
  spawnZone5CentralBunker(engine, sectorState);
  spawnGeneratorAndExtractions(engine, sectorState);
  spawnDoorsSwitchesAndCrates(engine, sectorState);
}

function populateFromProceduralPlan(
  engine: Engine,
  sectorState: Sector04State,
  plan: SectorLayoutPlan,
): void {
  // 1. Surface Zones (including weather-driven puddles & road icing)
  for (const sz of plan.surfaceZones) {
    const mat =
      sz.materialKey === 'ice'
        ? PhysicsMaterials.ICE
        : sz.materialKey === 'puddle'
          ? PhysicsMaterials.PUDDLE
          : sz.materialKey === 'snow'
            ? PhysicsMaterials.SNOW
            : PhysicsMaterials.MUD;

    const initialEnabled =
      sz.weatherTrigger === 'wet'
        ? sectorState.weatherDirector.puddlesActive
        : sz.weatherTrigger === 'freeze'
          ? sectorState.weatherDirector.icingActive
          : true;

    const ent = engine.entities.createEntity(sz.name, sz.id);
    if (sz.weatherTrigger === 'wet') ent.addTag('weather-wet');
    if (sz.weatherTrigger === 'freeze') ent.addTag('weather-freeze');
    ent
      .addComponent(new TransformComponent(sz.x, sz.y))
      .addComponent(
        new SurfaceZoneComponent({
          halfWidth: sz.halfWidth,
          halfHeight: sz.halfHeight,
          material: mat,
          label: sz.label,
          tint: sz.tint,
          borderColor: sz.borderColor,
          enabled: initialEnabled,
        }),
      );
  }

  // 2. Obstacles: walls, shoot-through windows, barricades, containers, trees, vehicles
  for (const obs of plan.obstacles) {
    if (obs.kind === 'tree') {
      addStaticPillar(engine, {
        id: obs.id,
        name: obs.name,
        x: obs.x,
        y: obs.y,
        radius: obs.radius ?? 28,
        fill: obs.fill ?? '#132018',
        topFill: obs.topFill ?? '#1a2d21',
        stroke: obs.stroke ?? '#3f694e',
        label: obs.label,
        lightColor: obs.lightColor,
        lightRadius: obs.lightRadius,
      });
      continue;
    }

    const isWindow = obs.kind === 'window';
    const isVehicle = obs.kind === 'vehicle';
    const isBarricade = obs.kind === 'barricade';

    const fill = isWindow
      ? '#163038'
      : isBarricade
        ? '#332b1e'
        : obs.fill ?? '#19221d';
    const topFill = isWindow
      ? '#2b5d6c'
      : isBarricade
        ? '#4c402c'
        : obs.topFill ?? '#25322b';
    const stroke = isWindow
      ? '#8fe0ff'
      : isBarricade
        ? '#c7a458'
        : obs.stroke ?? '#52665a';

    const ent = addStaticBlock(engine, {
      id: obs.id,
      name: obs.name,
      x: obs.x,
      y: obs.y,
      w: obs.w,
      h: obs.h,
      ext: obs.ext ?? (isWindow ? 10 : 20),
      fill,
      topFill,
      stroke,
      label: obs.label,
      tag: isWindow ? 'window' : isVehicle ? 'abandoned-vehicle' : undefined,
    });
    if (isWindow) {
      ent.addTag('window');
    }
  }

  // 3. Static LightSources
  for (const l of plan.lights) {
    engine.entities
      .createEntity(l.name, l.id)
      .addComponent(new TransformComponent(l.x, l.y))
      .addComponent(
        new LightSourceComponent({
          radius: l.radius,
          color: l.color,
          intensity: l.intensity,
          enabled: l.enabled,
        }),
      );
  }

  // 4. Explosive Fuel Barrels
  for (const b of plan.barrels) {
    engine.entities
      .createEntity(b.label, b.id)
      .addTag('explosive-barrel')
      .addTag('static-obstacle')
      .addComponent(new TransformComponent(b.x, b.y))
      .addComponent(new PhysicsBodyComponent({ isStatic: true }))
      .addComponent(new ColliderComponent({ kind: 'circle', radius: 18 }))
      .addComponent(
        new ShapeRenderComponent({
          shape: 'circle',
          radius: 18,
          fill: '#5a1e18',
          topFill: '#8c2d23',
          stroke: '#ebb03c',
          layer: 2,
          label: `${b.label} [!]`,
        }),
      )
      .addComponent(
        new LightSourceComponent({
          radius: 130,
          color: 'rgba(224, 99, 84, 0.16)',
          intensity: 0.65,
        }),
      );
  }

  // 5. Safes (Admin + Armory)
  for (const safe of sectorState.safes) {
    const isRed = safe.grantsKeycard === 'red';
    engine.entities
      .createEntity(safe.name, safe.id)
      .addTag('interactable')
      .addTag('static-obstacle')
      .addComponent(new TransformComponent(safe.x, safe.y))
      .addComponent(new PhysicsBodyComponent({ isStatic: true }))
      .addComponent(new ColliderComponent({ kind: 'aabb', halfWidth: 24, halfHeight: 24 }))
      .addComponent(
        new ShapeRenderComponent({
          shape: 'rect',
          width: 48,
          height: 48,
          heightExtrusion: 18,
          fill: isRed ? '#2e1b1d' : '#192a32',
          topFill: isRed ? '#49292c' : '#243c47',
          stroke: isRed ? '#e06354' : '#5cb8db',
          layer: 2,
          label: 'СЕЙФ [E]',
        }),
      )
      .addComponent(
        new LightSourceComponent({
          radius: 170,
          color: isRed ? 'rgba(224, 99, 84, 0.2)' : 'rgba(92, 184, 219, 0.2)',
          intensity: 0.85,
        }),
      );
  }

  // 6. Central Bunker Door, Stashes, Turret
  if (!sectorState.bunkerUnlocked) {
    addStaticBlock(engine, {
      id: 'bunker_door',
      name: 'ГЕРМОДВЕРЬ',
      x: plan.bunkerDoor.x,
      y: plan.bunkerDoor.y,
      w: plan.bunkerDoor.w,
      h: plan.bunkerDoor.h,
      ext: 24,
      fill: '#47211d',
      topFill: '#6b312b',
      stroke: '#e06354',
      label: 'ГЕРМОДВЕРЬ [КРАСНАЯ КАРТА]',
      tag: 'bunker-door',
    });
  }

  for (const st of plan.bunkerStashes) {
    engine.entities
      .createEntity(st.name, st.id)
      .addTag('interactable')
      .addTag('static-obstacle')
      .addComponent(new TransformComponent(st.x, st.y))
      .addComponent(new PhysicsBodyComponent({ isStatic: true }))
      .addComponent(new ColliderComponent({ kind: 'aabb', halfWidth: 24, halfHeight: 18 }))
      .addComponent(
        new ShapeRenderComponent({
          shape: 'rect',
          width: 48,
          height: 36,
          heightExtrusion: 14,
          fill: '#3c2d15',
          topFill: '#5c461f',
          stroke: '#ebb03c',
          layer: 2,
          label: st.label,
        }),
      );
  }

  engine.entities
    .createEntity('ТУРЕЛЬ-01', 'bunker_turret')
    .addTag('bunker-turret')
    .addTag('static-obstacle')
    .addComponent(new TransformComponent(plan.bunkerTurretPos.x, plan.bunkerTurretPos.y))
    .addComponent(new PhysicsBodyComponent({ isStatic: true }))
    .addComponent(new ColliderComponent({ kind: 'circle', radius: 22 }))
    .addComponent(
      new ShapeRenderComponent({
        shape: 'circle',
        radius: 22,
        fill: '#2c1717',
        topFill: '#472222',
        stroke: '#e06354',
        layer: 2,
        label: 'ТУРЕЛЬ-01',
      }),
    )
    .addComponent(
      new LightSourceComponent({
        radius: 260,
        color: 'rgba(224, 99, 84, 0.22)',
        intensity: 0.85,
        flickerAmplitude: 6,
      }),
    );

  // 7. Destructible Wooden Crates & Partitions
  for (const dest of sectorState.destructibles) {
    const isCrate = dest.kind === 'wooden_crate';
    engine.entities
      .createEntity(dest.name, dest.id)
      .addTag('destructible')
      .addTag('static-obstacle')
      .addComponent(new TransformComponent(dest.x, dest.y))
      .addComponent(new PhysicsBodyComponent({ isStatic: true }))
      .addComponent(
        new ColliderComponent({
          kind: 'aabb',
          halfWidth: dest.width * 0.5,
          halfHeight: dest.height * 0.5,
        }),
      )
      .addComponent(
        new ShapeRenderComponent({
          shape: 'rect',
          width: dest.width,
          height: dest.height,
          heightExtrusion: isCrate ? 13 : 18,
          fill: isCrate ? '#4b361f' : '#3a342c',
          topFill: isCrate ? '#705230' : '#584e42',
          stroke: isCrate ? '#d99b26' : '#a89680',
          layer: 2,
          label: isCrate ? 'ЯЩИК [ЛОМАЕТСЯ]' : undefined,
        }),
      );
  }

  // 8. Underground Tunnel Hatches
  for (const tunnel of sectorState.tunnels) {
    engine.entities
      .createEntity(tunnel.name, tunnel.id)
      .addTag('tunnel-hatch')
      .addTag('interactable')
      .addComponent(new TransformComponent(tunnel.x, tunnel.y))
      .addComponent(
        new ShapeRenderComponent({
          shape: 'circle',
          radius: 20,
          fill: '#141e21',
          topFill: '#203136',
          stroke: '#5cb8db',
          layer: 1,
          label: `ЛЮК [E]`,
        }),
      )
      .addComponent(
        new LightSourceComponent({
          radius: 110,
          color: 'rgba(92, 184, 219, 0.16)',
          intensity: 0.65,
        }),
      );
  }

  // 9. Security Cameras (shootable!)
  for (const cam of sectorState.cameras) {
    engine.entities
      .createEntity(cam.name, cam.id)
      .addTag('security-camera')
      .addComponent(new TransformComponent(cam.x, cam.y, cam.angle))
      .addComponent(new PhysicsBodyComponent({ isStatic: true }))
      .addComponent(new ColliderComponent({ kind: 'circle', radius: 13 }))
      .addComponent(
        new ShapeRenderComponent({
          shape: 'diamond',
          width: 20,
          height: 20,
          fill: '#1c2422',
          topFill: cam.powered ? '#e06354' : '#4a5a52',
          stroke: '#d99b26',
          layer: 3,
          label: 'КАМЕРА',
        }),
      );
  }

  // 10. Generator, Extractions, Doors, Switches, Loot Containers & Car Trunks
  spawnGeneratorAndExtractions(engine, sectorState);
  spawnDoorsSwitchesAndCrates(engine, sectorState);
}

function addStaticBlock(
  engine: Engine,
  opts: {
    id?: string;
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    ext?: number;
    fill?: string;
    topFill?: string;
    stroke?: string;
    label?: string;
    tag?: string;
  },
) {
  const ent = engine.entities.createEntity(opts.name, opts.id);
  ent
    .addTag('static-obstacle')
    .addComponent(new TransformComponent(opts.x, opts.y))
    .addComponent(
      new PhysicsBodyComponent({
        isStatic: true,
        material: PhysicsMaterials.STANDARD,
      }),
    )
    .addComponent(
      new ColliderComponent({
        kind: 'aabb',
        halfWidth: opts.w * 0.5,
        halfHeight: opts.h * 0.5,
      }),
    )
    .addComponent(
      new ShapeRenderComponent({
        shape: 'rect',
        width: opts.w,
        height: opts.h,
        heightExtrusion: opts.ext ?? 18,
        fill: opts.fill ?? '#19221d',
        topFill: opts.topFill ?? '#25322b',
        stroke: opts.stroke ?? '#52665a',
        layer: 1,
        label: opts.label,
      }),
    );

  if (opts.tag) ent.addTag(opts.tag);
  return ent;
}

function addStaticPillar(
  engine: Engine,
  opts: {
    id?: string;
    name: string;
    x: number;
    y: number;
    radius: number;
    fill: string;
    topFill: string;
    stroke: string;
    label?: string;
    lightColor?: string;
    lightRadius?: number;
    tag?: string;
  },
) {
  const ent = engine.entities.createEntity(opts.name, opts.id);
  ent
    .addTag('static-obstacle')
    .addComponent(new TransformComponent(opts.x, opts.y))
    .addComponent(
      new PhysicsBodyComponent({
        isStatic: true,
        material: PhysicsMaterials.STANDARD,
      }),
    )
    .addComponent(
      new ColliderComponent({
        kind: 'circle',
        radius: opts.radius,
      }),
    )
    .addComponent(
      new ShapeRenderComponent({
        shape: 'circle',
        radius: opts.radius,
        fill: opts.fill,
        topFill: opts.topFill,
        stroke: opts.stroke,
        layer: 1,
        label: opts.label,
      }),
    );

  if (opts.lightColor) {
    ent.addComponent(
      new LightSourceComponent({
        radius: opts.lightRadius ?? 210,
        color: opts.lightColor,
        intensity: 0.78,
        flickerAmplitude: 4,
      }),
    );
  }
  if (opts.tag) ent.addTag(opts.tag);
  return ent;
}

function addDynamicCrate(
  engine: Engine,
  id: string,
  name: string,
  x: number,
  y: number,
  size = 42,
) {
  return engine.entities
    .createEntity(name, id)
    .addTag('dynamic-prop')
    .addComponent(new TransformComponent(x, y))
    .addComponent(
      new PhysicsBodyComponent({
        mass: 2.0,
        maxSpeed: 330,
        linearDrag: 8.5,
        material: PhysicsMaterials.CRATE,
      }),
    )
    .addComponent(
      new ColliderComponent({
        kind: 'aabb',
        halfWidth: size * 0.5,
        halfHeight: size * 0.5,
      }),
    )
    .addComponent(
      new ShapeRenderComponent({
        shape: 'rect',
        width: size,
        height: size,
        heightExtrusion: 12,
        fill: '#3c311f',
        topFill: '#56462b',
        stroke: '#d99b26',
        layer: 2,
        label: name,
      }),
    );
}

function spawnSurfaceZones(engine: Engine): void {
  engine.entities
    .createEntity('Зона_Лёд_Склад', 'zone_ice_warehouse_floor')
    .addComponent(new TransformComponent(992, -600))
    .addComponent(
      new SurfaceZoneComponent({
        halfWidth: 400,
        halfHeight: 360,
        material: PhysicsMaterials.ICE,
        label: 'ТРЕНИЕ: ЛЁД (0.04)',
        tint: 'rgba(92, 184, 219, 0.11)',
        borderColor: 'rgba(130, 212, 240, 0.44)',
      }),
    );

  engine.entities
    .createEntity('Зона_Грязь_Двор_1', 'zone_mud_yard_1')
    .addComponent(new TransformComponent(-40, 690))
    .addComponent(
      new SurfaceZoneComponent({
        halfWidth: 160,
        halfHeight: 92,
        material: PhysicsMaterials.MUD,
        label: 'ТРЕНИЕ: МАЗУТ И ГРЯЗЬ (0.85)',
        tint: 'rgba(138, 98, 56, 0.18)',
        borderColor: 'rgba(186, 138, 86, 0.48)',
      }),
    );
}

function spawnZone1ForestAndKpp(engine: Engine): void {
  addStaticBlock(engine, {
    name: 'КПП-СЕВЕР',
    x: -960,
    y: 350,
    w: 220,
    h: 32,
    ext: 20,
    label: 'КПП-04',
  });
  addStaticBlock(engine, {
    name: 'КПП-ЗАПАД',
    x: -1054,
    y: 440,
    w: 32,
    h: 150,
    ext: 20,
  });

  addStaticPillar(engine, {
    id: 'light_kpp_overhead',
    name: 'МАЧТА КПП',
    x: -1120,
    y: 540,
    radius: 18,
    fill: '#1b2420',
    topFill: '#24322b',
    stroke: '#5ea87b',
    label: 'КПП СВЕТ',
    lightColor: 'rgba(94, 168, 123, 0.22)',
    lightRadius: 310,
  });

  addDynamicCrate(engine, 'kpp_crate_2', 'ЯЩИК КПП-02', -800, 620, 42);
}

function spawnZone2CargoYard(engine: Engine): void {
  addStaticBlock(engine, {
    name: 'КОНТЕЙНЕР-А',
    x: -260,
    y: 470,
    w: 210,
    h: 64,
    ext: 26,
    fill: '#1e2922',
    topFill: '#2c3d32',
    stroke: '#5ea87b',
    label: 'КОНТЕЙНЕР-А',
  });
  addStaticBlock(engine, {
    name: 'КОНТЕЙНЕР-Б',
    x: 280,
    y: 460,
    w: 210,
    h: 64,
    ext: 26,
    fill: '#332517',
    topFill: '#4a3520',
    stroke: '#d99b26',
    label: 'КОНТЕЙНЕР-Б',
  });
  addDynamicCrate(engine, 'yard_crate_1', 'ПАЛЛЕТ-01', -140, 560, 44);
}

function spawnZone3AdminBuilding(engine: Engine): void {
  addStaticBlock(engine, { name: 'АДМ-СЕВЕР', x: -992, y: -1088, w: 960, h: 32, ext: 22 });
  addStaticBlock(engine, { name: 'АДМ-ЗАПАД', x: -1472, y: -608, w: 32, h: 960, ext: 22 });
  addStaticBlock(engine, { name: 'АДМ-ЮГ-З', x: -1240, y: -144, w: 464, h: 32, ext: 22 });
  addStaticBlock(engine, { name: 'АДМ-ЮГ-В', x: -680, y: -144, w: 336, h: 32, ext: 22 });
  addStaticBlock(engine, { name: 'АДМ-ВОСТ-С', x: -512, y: -880, w: 32, h: 416, ext: 22 });
  addStaticBlock(engine, { name: 'АДМ-ВОСТ-Ю', x: -512, y: -336, w: 32, h: 384, ext: 22 });

  const safe = engine.entities.createEntity('СЕЙФ ЭЛЕКТР.', 'safe_admin');
  safe
    .addTag('interactable')
    .addTag('static-obstacle')
    .addComponent(
      new TransformComponent(SECTOR_POI_COORDS.safeAdmin.x, SECTOR_POI_COORDS.safeAdmin.y),
    )
    .addComponent(new PhysicsBodyComponent({ isStatic: true }))
    .addComponent(new ColliderComponent({ kind: 'aabb', halfWidth: 24, halfHeight: 24 }))
    .addComponent(
      new ShapeRenderComponent({
        shape: 'rect',
        width: 48,
        height: 48,
        heightExtrusion: 18,
        fill: '#192a32',
        topFill: '#243c47',
        stroke: '#5cb8db',
        layer: 2,
        label: 'СЕЙФ [E]',
      }),
    );
}

function spawnZone4IceWarehouse(engine: Engine): void {
  addStaticBlock(engine, { name: 'СКЛАД-СЕВЕР', x: 992, y: -1088, w: 960, h: 32, ext: 22 });
  addStaticBlock(engine, { name: 'СКЛАД-ВОСТ', x: 1472, y: -608, w: 32, h: 960, ext: 22 });
  addStaticBlock(engine, { name: 'СКЛАД-ЗАП-С', x: 512, y: -896, w: 32, h: 384, ext: 22 });
  addStaticBlock(engine, { name: 'СКЛАД-ЗАП-Ю', x: 512, y: -320, w: 32, h: 384, ext: 22 });
  addStaticBlock(engine, { name: 'СКЛАД-ЮГ-З', x: 696, y: -128, w: 368, h: 32, ext: 22 });
  addStaticBlock(engine, { name: 'СКЛАД-ЮГ-В', x: 1288, y: -128, w: 368, h: 32, ext: 22 });

  for (const b of EXPLOSIVE_BARRELS) {
    engine.entities
      .createEntity(b.label, b.id)
      .addTag('explosive-barrel')
      .addTag('static-obstacle')
      .addComponent(new TransformComponent(b.x, b.y))
      .addComponent(new PhysicsBodyComponent({ isStatic: true }))
      .addComponent(new ColliderComponent({ kind: 'circle', radius: 18 }))
      .addComponent(
        new ShapeRenderComponent({
          shape: 'circle',
          radius: 18,
          fill: '#5a1e18',
          topFill: '#8c2d23',
          stroke: '#ebb03c',
          layer: 2,
          label: `${b.label} [!]`,
        }),
      );
  }
}

function spawnZone5CentralBunker(
  engine: Engine,
  sectorState: Sector04State,
): void {
  addStaticBlock(engine, { name: 'БУНКЕР-СЕВЕР', x: 0, y: -384, w: 768, h: 36, ext: 26 });
  addStaticBlock(engine, { name: 'БУНКЕР-ЗАПАД', x: -384, y: -96, w: 36, h: 576, ext: 26 });
  addStaticBlock(engine, { name: 'БУНКЕР-ВОСТОК', x: 384, y: -96, w: 36, h: 576, ext: 26 });
  addStaticBlock(engine, { name: 'БУНКЕР-ЮГ-З', x: -232, y: 192, w: 304, h: 36, ext: 26 });
  addStaticBlock(engine, { name: 'БУНКЕР-ЮГ-В', x: 232, y: 192, w: 304, h: 36, ext: 26 });

  if (!sectorState.bunkerUnlocked) {
    addStaticBlock(engine, {
      id: 'bunker_door',
      name: 'ГЕРМОДВЕРЬ',
      x: SECTOR_POI_COORDS.bunkerDoor.x,
      y: SECTOR_POI_COORDS.bunkerDoor.y,
      w: 160,
      h: 30,
      ext: 24,
      fill: '#47211d',
      topFill: '#6b312b',
      stroke: '#e06354',
      label: 'ГЕРМОДВЕРЬ [КЛЮЧ-КАРТА]',
      tag: 'bunker-door',
    });
  }

  engine.entities
    .createEntity('ТУРЕЛЬ-01', 'bunker_turret')
    .addTag('bunker-turret')
    .addTag('static-obstacle')
    .addComponent(
      new TransformComponent(SECTOR_POI_COORDS.bunkerTurret.x, SECTOR_POI_COORDS.bunkerTurret.y),
    )
    .addComponent(new PhysicsBodyComponent({ isStatic: true }))
    .addComponent(new ColliderComponent({ kind: 'circle', radius: 22 }))
    .addComponent(
      new ShapeRenderComponent({
        shape: 'circle',
        radius: 22,
        fill: '#2c1717',
        topFill: '#472222',
        stroke: '#e06354',
        layer: 2,
        label: 'ТУРЕЛЬ-01',
      }),
    );
}

function spawnGeneratorAndExtractions(
  engine: Engine,
  sectorState: Sector04State,
): void {
  const anim = new AnimationComponent().addClip({
    name: 'pulse',
    fps: 5,
    loop: true,
    frames: [
      { x: 0, y: 0, w: 32, h: 32 },
      { x: 32, y: 0, w: 32, h: 32 },
      { x: 64, y: 0, w: 32, h: 32 },
      { x: 96, y: 0, w: 32, h: 32 },
    ],
  });
  anim.play('pulse');

  engine.entities
    .createEntity('ГЕНЕРАТОР [E]', 'generator_yard')
    .addTag('interactable')
    .addTag('static-obstacle')
    .addComponent(
      new TransformComponent(
        sectorState.generatorPos.x,
        sectorState.generatorPos.y,
      ),
    )
    .addComponent(new PhysicsBodyComponent({ isStatic: true }))
    .addComponent(new ColliderComponent({ kind: 'circle', radius: 18 }))
    .addComponent(
      new SpriteComponent({
        assetKey: 'beacon_sheet',
        width: 34,
        height: 34,
        layer: 2,
      }),
    )
    .addComponent(anim)
    .addComponent(
      new LightSourceComponent({
        radius: 210,
        color: 'rgba(235, 176, 60, 0.2)',
        intensity: 0.82,
        flickerAmplitude: 4,
      }),
    );

  for (const ext of sectorState.extractions) {
    const color =
      ext.status === 'open'
        ? 'rgba(94, 168, 123, 0.22)'
        : ext.kind === 'generator'
          ? 'rgba(92, 184, 219, 0.18)'
          : 'rgba(235, 176, 60, 0.2)';

    engine.entities
      .createEntity(ext.name, ext.id)
      .addTag('extraction-zone')
      .addTag('trigger')
      .addComponent(new TransformComponent(ext.x, ext.y))
      .addComponent(
        new ColliderComponent({
          kind: 'aabb',
          halfWidth: ext.halfWidth,
          halfHeight: ext.halfHeight,
          isTrigger: true,
        }),
      )
      .addComponent(
        new LightSourceComponent({
          radius: 240,
          color,
          intensity: 0.85,
        }),
      );
  }
}

function spawnDoorsSwitchesAndCrates(engine: Engine, sectorState: Sector04State): void {
  for (const door of sectorState.doors) {
    const isCardDoor = Boolean(door.requiredKeycard && !door.unlocked);
    const ent = engine.entities.createEntity(door.name, door.id);
    ent
      .addTag('door')
      .addTag('interactable')
      .addComponent(new TransformComponent(door.x, door.y))
      .addComponent(new PhysicsBodyComponent({ isStatic: true }))
      .addComponent(
        new ColliderComponent({
          kind: 'aabb',
          halfWidth: door.width * 0.5,
          halfHeight: door.height * 0.5,
          isTrigger: door.isOpen,
        }),
      )
      .addComponent(
        new ShapeRenderComponent({
          shape: 'rect',
          width: door.width,
          height: door.height,
          heightExtrusion: door.isOpen ? 2 : 18,
          fill: door.isOpen ? '#203126' : isCardDoor ? '#192a36' : '#3a2b1d',
          topFill: door.isOpen ? '#2e4537' : isCardDoor ? '#274357' : '#5e452b',
          stroke: door.isOpen ? '#5ea87b' : isCardDoor ? '#5cb8db' : '#ebb03c',
          layer: 2,
          label: isCardDoor ? `${door.name} [СИНЯЯ КАРТА]` : `${door.name} [E]`,
        }),
      );
    if (!door.isOpen) {
      ent.addTag('closed-door');
    }
  }

  for (const sw of sectorState.lightSwitches) {
    engine.entities
      .createEntity(sw.name, sw.id)
      .addTag('light-switch')
      .addTag('interactable')
      .addComponent(new TransformComponent(sw.x, sw.y))
      .addComponent(
        new ShapeRenderComponent({
          shape: 'diamond',
          width: 22,
          height: 22,
          fill: '#1b2420',
          topFill: sw.isOn ? '#ebb03c' : '#37483e',
          stroke: sw.isOn ? '#ffffff' : '#8aa495',
          layer: 2,
          label: 'ЩИТОК [E]',
        }),
      );
  }

  for (const crate of sectorState.lootContainers) {
    const isTrunk = crate.visualKind === 'trunk';
    engine.entities
      .createEntity(crate.name, crate.id)
      .addTag('loot-crate')
      .addTag('interactable')
      .addTag(isTrunk ? 'car-trunk' : 'static-obstacle')
      .addComponent(new TransformComponent(crate.x, crate.y))
      .addComponent(new PhysicsBodyComponent({ isStatic: true }))
      .addComponent(
        new ColliderComponent({
          kind: 'aabb',
          halfWidth: isTrunk ? 16 : 21,
          halfHeight: isTrunk ? 16 : 21,
          isTrigger: isTrunk,
        }),
      )
      .addComponent(
        new ShapeRenderComponent({
          shape: 'rect',
          width: isTrunk ? 26 : 42,
          height: isTrunk ? 22 : 42,
          heightExtrusion: isTrunk ? 6 : 13,
          fill: isTrunk ? '#222b2f' : '#2b3322',
          topFill: isTrunk ? '#35444a' : '#455436',
          stroke: isTrunk ? '#5cb8db' : '#8ce0ad',
          layer: 2,
          label: isTrunk ? 'БАГАЖНИК [E]' : `${crate.name} [E]`,
        }),
      );
  }
}

function ensureSectorAssets(engine: Engine): void {
  engine.assets.createProceduralTexture('beacon_sheet', 128, 32, (ctx) => {
    const pulseColors = ['#355d47', '#4b8c67', '#5ea87b', '#ebb03c'];
    for (let f = 0; f < 4; f++) {
      const ox = f * 32;
      ctx.fillStyle = '#1b2420';
      ctx.fillRect(ox + 4, 4, 24, 24);
      ctx.strokeStyle = '#52665a';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + 5, 5, 22, 22);

      ctx.fillStyle = '#101512';
      ctx.fillRect(ox + 9, 9, 14, 14);

      ctx.fillStyle = pulseColors[f];
      const coreSize = f === 2 || f === 3 ? 8 : 6;
      const offset = 16 - coreSize / 2;
      ctx.fillRect(ox + offset, offset, coreSize, coreSize);

      ctx.fillStyle = f % 2 === 0 ? '#5cb8db' : '#ebb03c';
      ctx.fillRect(ox + 6, 6, 2, 2);
      ctx.fillRect(ox + 24, 6, 2, 2);
      ctx.fillRect(ox + 6, 24, 2, 2);
      ctx.fillRect(ox + 24, 24, 2, 2);
    }
  });
}
