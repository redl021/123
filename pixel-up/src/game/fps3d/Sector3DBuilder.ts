import * as THREE from 'three';
import { WorldMap } from '../../engine/world/WorldMap';
import { Sector04State } from '../world/Sector04State';
import { SectorLayoutPlan } from '../world/SectorTypes';

export const FPS_WORLD_SCALE = 1 / 32; // 64px tile = 2.0m in 3D
export const FPS_WALL_HEIGHT = 3.2;
export const FPS_EYE_HEIGHT = 1.65;

export function to3DCoord(v: number): number {
  return v * FPS_WORLD_SCALE;
}

export function to2DCoord(v: number): number {
  return v / FPS_WORLD_SCALE;
}

interface DynamicDoorMesh {
  id: string;
  mesh: THREE.Mesh;
  closedX: number;
  closedZ: number;
  slideX: number;
  slideZ: number;
}

interface DynamicPropMesh {
  id: string;
  mesh: THREE.Mesh;
}

interface DynamicLightEntry {
  id: string;
  light: THREE.PointLight;
  bulbMesh: THREE.Mesh;
  baseIntensity: number;
}

interface DynamicCameraMesh {
  id: string;
  headGroup: THREE.Group;
  coneMesh: THREE.Mesh;
  spotLight?: THREE.SpotLight;
}

interface DynamicWatchtowerMesh {
  id: string;
  headGroup: THREE.Group;
  coneMesh: THREE.Mesh;
}

export interface Sector3DHandle {
  root: THREE.Group;
  syncState: (state: Sector04State, timeSec: number) => void;
  dispose: () => void;
}

function makePixelTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function buildSector3D(
  layout: SectorLayoutPlan,
  worldMap: WorldMap,
  isSoftwareGl: boolean,
): Sector3DHandle {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Procedural pixel-art PBR textures
  const concreteTex = track(
    makePixelTexture(
      64,
      (ctx, s) => {
        ctx.fillStyle = '#333b37';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 4) {
          for (let x = 0; x < s; x += 4) {
            const n = ((x * 73 + y * 139) % 19) - 9;
            const v = 52 + n;
            ctx.fillStyle = `rgb(${v},${v + 6},${v + 2})`;
            ctx.fillRect(x, y, 4, 4);
          }
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.strokeRect(0, 0, s, s);
      },
      24,
      18,
    ),
  );

  const wallTex = track(
    makePixelTexture(
      64,
      (ctx, s) => {
        ctx.fillStyle = '#404a45';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 8) {
          ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)';
          ctx.fillRect(0, y, s, 2);
        }
        for (let x = 0; x < s; x += 16) {
          ctx.fillStyle = 'rgba(0,0,0,0.15)';
          ctx.fillRect(x, 0, 2, s);
        }
      },
      2,
      1,
    ),
  );

  const crateTex = track(
    makePixelTexture(32, (ctx, s) => {
      ctx.fillStyle = '#7c5a37';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#4a341e';
      ctx.lineWidth = 3;
      ctx.strokeRect(1, 1, s - 2, s - 2);
      ctx.beginPath();
      ctx.moveTo(2, 2);
      ctx.lineTo(s - 2, s - 2);
      ctx.moveTo(s - 2, 2);
      ctx.lineTo(2, s - 2);
      ctx.stroke();
    }),
  );

  const containerTex = track(
    makePixelTexture(
      64,
      (ctx, s) => {
        ctx.fillStyle = '#3d5866';
        ctx.fillRect(0, 0, s, s);
        for (let x = 0; x < s; x += 8) {
          ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.22)';
          ctx.fillRect(x, 0, 4, s);
        }
      },
      2,
      1,
    ),
  );

  // 1. Base ground plane
  const bounds = worldMap.getWorldBounds();
  const groundW = to3DCoord(bounds.maxX - bounds.minX);
  const groundD = to3DCoord(bounds.maxY - bounds.minY);
  const groundGeo = track(new THREE.PlaneGeometry(groundW, groundD));
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.92,
      metalness: 0.05,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.set(
    to3DCoord((bounds.minX + bounds.maxX) * 0.5),
    0,
    to3DCoord((bounds.minY + bounds.maxY) * 0.5),
  );
  groundMesh.receiveShadow = !isSoftwareGl;
  root.add(groundMesh);

  // 2. Painted terrain zones (forest, asphalt, snow, ice, concrete, metal, hazard)
  const tileColorMap: Record<string, { color: number; rough: number; metal: number }> = {
    forest: { color: 0x223326, rough: 0.96, metal: 0.02 },
    asphalt: { color: 0x262b2d, rough: 0.88, metal: 0.06 },
    concrete: { color: 0x3b423f, rough: 0.9, metal: 0.05 },
    snow: { color: 0x9fb5c2, rough: 0.94, metal: 0.02 },
    ice: { color: 0x6ea6bf, rough: 0.22, metal: 0.15 },
    metal: { color: 0x4b565c, rough: 0.45, metal: 0.65 },
    hazard: { color: 0x5c4620, rough: 0.8, metal: 0.15 },
    floor: { color: 0x303834, rough: 0.9, metal: 0.05 },
  };

  for (let i = 0; i < layout.tilePaints.length; i++) {
    const tp = layout.tilePaints[i];
    const w = to3DCoord(tp.maxX - tp.minX);
    const d = to3DCoord(tp.maxY - tp.minY);
    if (w <= 0 || d <= 0) continue;
    const spec = tileColorMap[tp.kind] ?? tileColorMap.floor;
    const geo = track(new THREE.PlaneGeometry(w, d));
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: spec.rough,
        metalness: spec.metal,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(
      to3DCoord((tp.minX + tp.maxX) * 0.5),
      0.01 + i * 0.0005,
      to3DCoord((tp.minY + tp.maxY) * 0.5),
    );
    mesh.receiveShadow = !isSoftwareGl;
    root.add(mesh);
  }

  // 3. Surface zones (puddles / ice / mud patches)
  for (const sz of layout.surfaceZones) {
    const w = to3DCoord(sz.halfWidth * 2);
    const d = to3DCoord(sz.halfHeight * 2);
    const geo = track(new THREE.PlaneGeometry(w, d));
    const isIce = sz.materialKey === 'ice' || sz.materialKey === 'puddle';
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: sz.materialKey === 'ice' ? 0x7fd2f0 : sz.materialKey === 'puddle' ? 0x2b4b5c : 0x453b2d,
        roughness: isIce ? 0.14 : 0.95,
        metalness: isIce ? 0.25 : 0.02,
        transparent: true,
        opacity: 0.78,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(to3DCoord(sz.x), 0.025, to3DCoord(sz.y));
    root.add(mesh);
  }

  // 4. Indoor roofs (ceiling slabs at y = FPS_WALL_HEIGHT)
  const roofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x212724,
      roughness: 0.88,
      metalness: 0.12,
    }),
  );
  for (const r of layout.indoorRects) {
    const w = to3DCoord(r.maxX - r.minX);
    const d = to3DCoord(r.maxY - r.minY);
    if (w <= 0 || d <= 0) continue;
    const geo = track(new THREE.BoxGeometry(w, 0.24, d));
    const roof = new THREE.Mesh(geo, roofMat);
    roof.position.set(
      to3DCoord((r.minX + r.maxX) * 0.5),
      FPS_WALL_HEIGHT + 0.12,
      to3DCoord((r.minY + r.maxY) * 0.5),
    );
    root.add(roof);
  }

  // 5. Static obstacles (walls, windows, barricades, containers, trees, vehicles)
  const wallMat = track(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );
  const windowGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x79b8cf,
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.32,
    }),
  );
  const barricadeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c5346,
      roughness: 0.9,
      metalness: 0.15,
    }),
  );
  const containerMat = track(
    new THREE.MeshStandardMaterial({
      map: containerTex,
      roughness: 0.62,
      metalness: 0.45,
    }),
  );
  const trunkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x453122,
      roughness: 0.95,
    }),
  );
  const foliageMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x24422a,
      roughness: 0.9,
    }),
  );
  const vehicleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4540,
      roughness: 0.52,
      metalness: 0.55,
    }),
  );

  for (const obs of layout.obstacles) {
    const cx = to3DCoord(obs.x);
    const cz = to3DCoord(obs.y);
    const w = Math.max(0.25, to3DCoord(obs.w));
    const d = Math.max(0.25, to3DCoord(obs.h));

    if (obs.kind === 'tree') {
      const r = Math.max(0.28, to3DCoord(obs.radius ?? 18));
      const trunk = new THREE.Mesh(
        track(new THREE.CylinderGeometry(r * 0.35, r * 0.48, 2.2, 7)),
        trunkMat,
      );
      trunk.position.set(cx, 1.1, cz);
      trunk.castShadow = !isSoftwareGl;
      root.add(trunk);

      const crown = new THREE.Mesh(
        track(new THREE.ConeGeometry(r * 2.1, 3.4, 7)),
        foliageMat,
      );
      crown.position.set(cx, 3.1, cz);
      crown.castShadow = !isSoftwareGl;
      root.add(crown);
      continue;
    }

    if (obs.kind === 'window') {
      // Lower sill (0..1.0m) + Upper lintel (2.35..3.2m) + translucent glass pane
      const sill = new THREE.Mesh(track(new THREE.BoxGeometry(w, 1.0, d)), wallMat);
      sill.position.set(cx, 0.5, cz);
      sill.castShadow = !isSoftwareGl;
      sill.receiveShadow = !isSoftwareGl;
      root.add(sill);

      const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.85, d)), wallMat);
      lintel.position.set(cx, 2.775, cz);
      root.add(lintel);

      const glass = new THREE.Mesh(
        track(new THREE.BoxGeometry(Math.max(0.06, w * 0.9), 1.35, Math.max(0.06, d * 0.9))),
        windowGlassMat,
      );
      glass.position.set(cx, 1.675, cz);
      root.add(glass);
      continue;
    }

    if (obs.kind === 'vehicle') {
      const hull = new THREE.Mesh(track(new THREE.BoxGeometry(w, 1.15, d)), vehicleMat);
      hull.position.set(cx, 0.7, cz);
      hull.castShadow = !isSoftwareGl;
      hull.receiveShadow = !isSoftwareGl;
      root.add(hull);

      const cabin = new THREE.Mesh(
        track(new THREE.BoxGeometry(w * 0.6, 0.72, d * 0.78)),
        vehicleMat,
      );
      cabin.position.set(cx, 1.55, cz);
      root.add(cabin);
      continue;
    }

    const height =
      obs.kind === 'barricade'
        ? 1.28
        : obs.kind === 'container'
          ? 2.65
          : FPS_WALL_HEIGHT;
    const mat =
      obs.kind === 'barricade'
        ? barricadeMat
        : obs.kind === 'container'
          ? containerMat
          : wallMat;

    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, height, d)), mat);
    mesh.position.set(cx, height * 0.5, cz);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    root.add(mesh);
  }

  // 6. Doors (animated slide when opened)
  const dynamicDoors: DynamicDoorMesh[] = [];
  for (const door of layout.doors) {
    const w = Math.max(0.25, to3DCoord(door.width));
    const d = Math.max(0.25, to3DCoord(door.height));
    const color =
      door.requiredKeycard === 'red'
        ? 0x7c2d2a
        : door.requiredKeycard === 'blue'
          ? 0x2b5575
          : 0x4c5a52;
    const mat = track(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.45,
        metalness: 0.6,
      }),
    );
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, 2.6, d)), mat);
    const cx = to3DCoord(door.x);
    const cz = to3DCoord(door.y);
    mesh.position.set(cx, 1.3, cz);
    mesh.castShadow = !isSoftwareGl;
    root.add(mesh);

    const slideHoriz = w >= d;
    dynamicDoors.push({
      id: door.id,
      mesh,
      closedX: cx,
      closedZ: cz,
      slideX: slideHoriz ? w * 0.95 : 0,
      slideZ: slideHoriz ? 0 : d * 0.95,
    });
  }

  // Bunker Blast Door
  const bunkerDoorMesh = new THREE.Mesh(
    track(
      new THREE.BoxGeometry(
        Math.max(0.4, to3DCoord(layout.bunkerDoor.w)),
        2.9,
        Math.max(0.4, to3DCoord(layout.bunkerDoor.h)),
      ),
    ),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x6e2420,
        roughness: 0.4,
        metalness: 0.78,
      }),
    ),
  );
  const bunkerClosedX = to3DCoord(layout.bunkerDoor.x);
  const bunkerClosedZ = to3DCoord(layout.bunkerDoor.y);
  bunkerDoorMesh.position.set(bunkerClosedX, 1.45, bunkerClosedZ);
  root.add(bunkerDoorMesh);

  // 7. Destructible wooden crates / partitions
  const dynamicProps: DynamicPropMesh[] = [];
  const crateMat = track(
    new THREE.MeshStandardMaterial({
      map: crateTex,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );
  for (const prop of layout.destructibles) {
    const w = Math.max(0.4, to3DCoord(prop.width));
    const d = Math.max(0.4, to3DCoord(prop.height));
    const h = prop.kind === 'partition' ? 2.2 : 1.15;
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), crateMat);
    mesh.position.set(to3DCoord(prop.x), h * 0.5, to3DCoord(prop.y));
    mesh.castShadow = !isSoftwareGl;
    root.add(mesh);
    dynamicProps.push({ id: prop.id, mesh });
  }

  // 8. Interactables: Safes, Loot Containers, Generator, Light Switches, Tunnels, Barrels, Mines
  const safeMat = track(new THREE.MeshStandardMaterial({ color: 0x3b484f, metalness: 0.8, roughness: 0.35 }));
  for (const s of layout.safes) {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 1.35, 1.1)), safeMat);
    m.position.set(to3DCoord(s.x), 0.675, to3DCoord(s.y));
    root.add(m);
  }

  const lootCrateMat = track(new THREE.MeshStandardMaterial({ color: 0x3f5742, roughness: 0.72, metalness: 0.28 }));
  for (const lc of layout.lootContainers) {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 0.75, 0.85)), lootCrateMat);
    m.position.set(to3DCoord(lc.x), 0.375, to3DCoord(lc.y));
    root.add(m);
  }

  const genMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.8, 1.3, 1.2)),
    track(new THREE.MeshStandardMaterial({ color: 0x2d5e73, metalness: 0.65, roughness: 0.4 })),
  );
  genMesh.position.set(to3DCoord(layout.generatorPos.x), 0.65, to3DCoord(layout.generatorPos.y));
  root.add(genMesh);

  const switchMat = track(new THREE.MeshStandardMaterial({ color: 0xd99b26, emissive: 0x5c3e08, roughness: 0.4 }));
  for (const sw of layout.lightSwitches) {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.7, 0.45)), switchMat);
    m.position.set(to3DCoord(sw.x), 1.25, to3DCoord(sw.y));
    root.add(m);
  }

  const hatchMat = track(new THREE.MeshStandardMaterial({ color: 0x4d5659, metalness: 0.7, roughness: 0.4 }));
  for (const t of layout.tunnels) {
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(0.85, 0.92, 0.25, 10)), hatchMat);
    m.position.set(to3DCoord(t.x), 0.125, to3DCoord(t.y));
    root.add(m);
  }

  const barrelMat = track(new THREE.MeshStandardMaterial({ color: 0xb8382c, metalness: 0.4, roughness: 0.5 }));
  const barrelMeshes = new Map<string, THREE.Mesh>();
  for (const b of layout.barrels) {
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.46, 1.1, 10)), barrelMat);
    m.position.set(to3DCoord(b.x), 0.55, to3DCoord(b.y));
    root.add(m);
    barrelMeshes.set(b.id, m);
  }

  const mineMeshes = new Map<string, THREE.Mesh>();
  const mineMat = track(new THREE.MeshStandardMaterial({ color: 0x2b302c, emissive: 0xb02820, emissiveIntensity: 0.8 }));
  for (const mine of layout.mines) {
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.25, 0.1, 8)), mineMat);
    m.position.set(to3DCoord(mine.x), 0.05, to3DCoord(mine.y));
    root.add(m);
    mineMeshes.set(mine.id, m);
  }

  // 9. Extraction zones (glowing beacon pillars & pad)
  const extractionBeacons = new Map<string, THREE.Mesh>();
  for (const ext of layout.extractions) {
    const w = to3DCoord(ext.halfWidth * 2);
    const d = to3DCoord(ext.halfHeight * 2);
    const color = ext.status === 'open' ? 0x5ea87b : ext.kind === 'generator' ? 0x5cb8db : 0xebb03c;
    const pad = new THREE.Mesh(
      track(new THREE.PlaneGeometry(w, d)),
      track(
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
        }),
      ),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(to3DCoord(ext.x), 0.04, to3DCoord(ext.y));
    root.add(pad);

    const beacon = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.18, 0.38, 9, 8, 1, true)),
      track(
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
        }),
      ),
    );
    beacon.position.set(to3DCoord(ext.x), 4.5, to3DCoord(ext.y));
    root.add(beacon);
    extractionBeacons.set(ext.id, beacon);
  }

  // 10. Dynamic Lights
  const dynamicLights: DynamicLightEntry[] = [];
  for (const l of layout.lights) {
    const pt = new THREE.PointLight(
      new THREE.Color(l.color.startsWith('rgba') ? '#ffcf7a' : l.color),
      l.intensity * 2.4,
      to3DCoord(l.radius) * 1.4,
      1.6,
    );
    pt.position.set(to3DCoord(l.x), 2.85, to3DCoord(l.y));
    root.add(pt);

    const bulb = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.14, 6, 6)),
      track(new THREE.MeshBasicMaterial({ color: 0xffe4a8 })),
    );
    bulb.position.copy(pt.position);
    root.add(bulb);

    dynamicLights.push({
      id: l.id,
      light: pt,
      bulbMesh: bulb,
      baseIntensity: l.intensity * 2.4,
    });
  }

  // 11. Security Cameras & Watchtowers
  const camMeshes: DynamicCameraMesh[] = [];
  const camMat = track(new THREE.MeshStandardMaterial({ color: 0x26302d, metalness: 0.7 }));
  const coneGeo = track(new THREE.ConeGeometry(1.6, 5.5, 10, 1, true));
  coneGeo.translate(0, -2.75, 0);
  coneGeo.rotateX(Math.PI / 2);
  const camConeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x5cb8db,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  for (const cam of layout.cameras) {
    const head = new THREE.Group();
    head.position.set(to3DCoord(cam.x), 2.7, to3DCoord(cam.y));
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.22, 0.42)), camMat);
    head.add(body);
    const cone = new THREE.Mesh(coneGeo, camConeMat);
    head.add(cone);
    root.add(head);
    camMeshes.push({ id: cam.id, headGroup: head, coneMesh: cone });
  }

  const towerMeshes: DynamicWatchtowerMesh[] = [];
  const towerConeGeo = track(new THREE.ConeGeometry(3.2, 11, 12, 1, true));
  towerConeGeo.translate(0, -5.5, 0);
  towerConeGeo.rotateX(Math.PI / 2);
  const towerConeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  for (const wt of layout.watchtowers) {
    const towerBase = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.6, 4.8, 1.6)),
      barricadeMat,
    );
    towerBase.position.set(to3DCoord(wt.x), 2.4, to3DCoord(wt.y));
    root.add(towerBase);

    const head = new THREE.Group();
    head.position.set(to3DCoord(wt.x), 4.9, to3DCoord(wt.y));
    const cone = new THREE.Mesh(towerConeGeo, towerConeMat);
    head.add(cone);
    root.add(head);
    towerMeshes.push({ id: wt.id, headGroup: head, coneMesh: cone });
  }

  // Bunker Siren red light
  const sirenLight = new THREE.PointLight(0xe04238, 0, 18, 1.5);
  sirenLight.position.set(to3DCoord(layout.bunkerTurretPos.x), 2.9, to3DCoord(layout.bunkerTurretPos.y));
  root.add(sirenLight);

  return {
    root,
    syncState: (state: Sector04State, timeSec: number) => {
      // Doors
      for (const dm of dynamicDoors) {
        const ds = state.doors.find((d) => d.id === dm.id);
        const targetX = ds?.isOpen ? dm.closedX + dm.slideX : dm.closedX;
        const targetZ = ds?.isOpen ? dm.closedZ + dm.slideZ : dm.closedZ;
        dm.mesh.position.x += (targetX - dm.mesh.position.x) * 0.2;
        dm.mesh.position.z += (targetZ - dm.mesh.position.z) * 0.2;
      }

      // Bunker Door
      const bunkerTargetX = state.bunkerUnlocked
        ? bunkerClosedX + to3DCoord(layout.bunkerDoor.w) * 0.95
        : bunkerClosedX;
      bunkerDoorMesh.position.x += (bunkerTargetX - bunkerDoorMesh.position.x) * 0.15;

      // Destructibles
      for (const pm of dynamicProps) {
        const ps = state.destructibles.find((p) => p.id === pm.id);
        pm.mesh.visible = !ps?.destroyed;
      }

      // Mines
      for (const mine of state.mines) {
        const mm = mineMeshes.get(mine.id);
        if (mm) mm.visible = !mine.detonated;
      }

      // Lights powered by switches
      for (const dl of dynamicLights) {
        const enabled = !state.disabledLightIds.has(dl.id);
        dl.light.intensity = enabled ? dl.baseIntensity : 0;
        dl.bulbMesh.visible = enabled;
      }

      // Security Cameras
      for (const cm of camMeshes) {
        const cs = state.cameras.find((c) => c.id === cm.id);
        if (!cs || cs.destroyed) {
          cm.headGroup.visible = false;
          continue;
        }
        cm.headGroup.visible = true;
        cm.headGroup.rotation.y = -cs.angle + Math.PI * 0.5;
        cm.coneMesh.visible = cs.powered;
      }

      // Watchtowers
      for (const tm of towerMeshes) {
        const ws = state.watchtowers.find((w) => w.id === tm.id);
        if (!ws) continue;
        tm.headGroup.rotation.y = -ws.angle + Math.PI * 0.5;
        tm.coneMesh.visible = ws.powered;
      }

      // Extractions
      for (const ext of state.extractions) {
        const bm = extractionBeacons.get(ext.id);
        if (bm && bm.material instanceof THREE.MeshBasicMaterial) {
          bm.material.color.setHex(
            ext.status === 'open' ? 0x5ea87b : ext.kind === 'generator' ? 0x5cb8db : 0xebb03c,
          );
        }
      }

      // Bunker Siren pulse
      sirenLight.intensity = state.sirenActive ? 3.5 + Math.sin(timeSec * 8) * 3.0 : 0;
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
