import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type HideoutStationId =
  | 'overview'
  | 'gunsmith'
  | 'traders'
  | 'stash'
  | 'workbench'
  | 'shooting_range'
  | 'departure';

export interface StationHotspotScreen {
  id: HideoutStationId;
  label: string;
  subLabel: string;
  icon: string;
  screenX: number;
  screenY: number;
  visible: boolean;
}

interface Hideout3DSceneProps {
  activeStation: HideoutStationId;
  onSelectStation: (station: HideoutStationId) => void;
  onHotspotsUpdate?: (hotspots: StationHotspotScreen[]) => void;
}

interface StationTarget {
  id: HideoutStationId;
  label: string;
  subLabel: string;
  icon: string;
  camPos: THREE.Vector3;
  lookTarget: THREE.Vector3;
  hotspotPos: THREE.Vector3;
}

const STATION_TARGETS: Record<HideoutStationId, StationTarget> = {
  overview: {
    id: 'overview',
    label: 'Свободный обзор',
    subLabel: 'Убежище ЧВК',
    icon: '👁',
    camPos: new THREE.Vector3(0, 1.62, 2.7),
    lookTarget: new THREE.Vector3(0, 1.45, -1.8),
    hotspotPos: new THREE.Vector3(0, 0, 0),
  },
  gunsmith: {
    id: 'gunsmith',
    label: 'Оружейная модификационная',
    subLabel: 'Сборка и обвесы стволов',
    icon: '🔧',
    camPos: new THREE.Vector3(-1.5, 1.42, -0.8),
    lookTarget: new THREE.Vector3(-2.7, 1.25, -1.3),
    hotspotPos: new THREE.Vector3(-2.7, 1.95, -1.3),
  },
  traders: {
    id: 'traders',
    label: 'Лавка торговца',
    subLabel: 'Радиостанция и рынок снабжения',
    icon: '🛒',
    camPos: new THREE.Vector3(1.5, 1.42, -0.8),
    lookTarget: new THREE.Vector3(2.7, 1.25, -1.3),
    hotspotPos: new THREE.Vector3(2.7, 1.95, -1.3),
  },
  stash: {
    id: 'stash',
    label: 'Склад и Схрон',
    subLabel: 'Арсенал и шкафы снаряжения',
    icon: '🎒',
    camPos: new THREE.Vector3(2.0, 1.48, 0.7),
    lookTarget: new THREE.Vector3(3.3, 1.35, 0.75),
    hotspotPos: new THREE.Vector3(3.2, 1.95, 0.75),
  },
  workbench: {
    id: 'workbench',
    label: 'Верстак крафта',
    subLabel: 'Модули базы и энергоблок',
    icon: '🔨',
    camPos: new THREE.Vector3(-2.0, 1.48, 0.7),
    lookTarget: new THREE.Vector3(-3.3, 1.35, 0.75),
    hotspotPos: new THREE.Vector3(-3.2, 1.95, 0.75),
  },
  shooting_range: {
    id: 'shooting_range',
    label: 'Стрелковый полигон',
    subLabel: 'Тестовая дистанция и замер DPS',
    icon: '🎯',
    camPos: new THREE.Vector3(0, 1.55, -1.5),
    lookTarget: new THREE.Vector3(0, 1.45, -8.5),
    hotspotPos: new THREE.Vector3(0, 2.05, -4.8),
  },
  departure: {
    id: 'departure',
    label: 'Выход в рейд',
    subLabel: 'Гермошлюз десантирования',
    icon: '🚪',
    camPos: new THREE.Vector3(0, 1.6, 1.8),
    lookTarget: new THREE.Vector3(0, 1.5, 4.4),
    hotspotPos: new THREE.Vector3(0, 2.15, 4.2),
  },
};

export function Hideout3DScene({ activeStation, onSelectStation, onHotspotsUpdate }: Hideout3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const activeStationRef = useRef<HideoutStationId>(activeStation);
  activeStationRef.current = activeStation;
  const onHotspotsUpdateRef = useRef(onHotspotsUpdate);
  onHotspotsUpdateRef.current = onHotspotsUpdate;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Detect Software WebGL
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Setup Three.js scene, camera, renderer
    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0e0c);
    scene.fog = new THREE.FogExp2(0x0b100d, 0.045);

    const camera = new THREE.PerspectiveCamera(65, width / height, 0.1, 100);
    camera.position.copy(STATION_TARGETS[activeStationRef.current].camPos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    // 3. Environment Map (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 4. Lighting Rig (Atmospheric bunker lights)
    const ambientLight = new THREE.HemisphereLight(0x2a3d34, 0x0f1512, 0.85);
    scene.add(ambientLight);

    // Warm key light on Gunsmith workbench (amber tungsten)
    const gunsmithLight = new THREE.PointLight(0xffb54a, 2.4, 7);
    gunsmithLight.position.set(-2.8, 2.3, -1.3);
    gunsmithLight.castShadow = !isSoftwareGl;
    gunsmithLight.shadow.bias = -0.001;
    scene.add(gunsmithLight);

    // Cool cyan strip on Workbench / Tech area
    const techLight = new THREE.PointLight(0x40d5ff, 2.0, 7);
    techLight.position.set(-3.2, 2.3, 0.75);
    scene.add(techLight);

    // Trader radio stall lamp (warm yellow)
    const traderLight = new THREE.PointLight(0xffaa3b, 2.2, 7);
    traderLight.position.set(2.8, 2.3, -1.3);
    scene.add(traderLight);

    // Stash locker spotlight (neutral white-cyan)
    const stashLight = new THREE.PointLight(0x90e0d0, 1.8, 7);
    stashLight.position.set(3.2, 2.3, 0.75);
    scene.add(stashLight);

    // Exit blast door beacon (green)
    const departureLight = new THREE.PointLight(0x5ea87b, 2.4, 6);
    departureLight.position.set(0, 2.5, 4.0);
    scene.add(departureLight);

    // Shooting range corridor depth light
    const rangeDepthLight = new THREE.PointLight(0xd99b26, 1.6, 12);
    rangeDepthLight.position.set(0, 1.8, -7.5);
    scene.add(rangeDepthLight);

    // 5. Procedural Textures & Materials
    function createNoiseCanvas(w: number, h: number, baseHex: string, grainAlpha: number): THREE.CanvasTexture {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);

      // Grain speckles
      for (let i = 0; i < w * h * 0.15; i++) {
        const x = Math.floor(Math.random() * w);
        const y = Math.floor(Math.random() * h);
        const val = Math.random() > 0.5 ? 255 : 0;
        ctx.fillStyle = `rgba(${val},${val},${val},${grainAlpha})`;
        ctx.fillRect(x, y, 1, 1);
      }

      // Concrete seams / panel lines
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, w, h);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return tex;
    }

    const concreteTex = createNoiseCanvas(256, 256, '#18201b', 0.08);
    concreteTex.repeat.set(8, 8);

    const wallTex = createNoiseCanvas(256, 256, '#141a17', 0.06);
    wallTex.repeat.set(4, 3);

    const metalPlateTex = createNoiseCanvas(128, 128, '#222c26', 0.12);
    metalPlateTex.repeat.set(4, 4);

    const floorMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.85,
      metalness: 0.15,
    });

    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.9,
      metalness: 0.1,
    });

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x28342d,
      roughness: 0.4,
      metalness: 0.8,
    });

    const woodDeskMat = new THREE.MeshStandardMaterial({
      color: 0x3e2c1c,
      roughness: 0.7,
      metalness: 0.05,
    });

    const amberLightMat = new THREE.MeshBasicMaterial({ color: 0xffaa33 });
    const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x5ea87b });
    const cyanLightMat = new THREE.MeshBasicMaterial({ color: 0x40d5ff });

    // 6. Bunker Room Architecture
    // Floor
    const floorGeo = new THREE.PlaneGeometry(10, 10);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI * 0.5;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    // Ceiling with steel beams
    const ceilingMesh = new THREE.Mesh(floorGeo, wallMat);
    ceilingMesh.position.y = 3.2;
    ceilingMesh.rotation.x = Math.PI * 0.5;
    scene.add(ceilingMesh);

    for (let z = -4; z <= 4; z += 2) {
      const beamGeo = new THREE.BoxGeometry(10, 0.25, 0.25);
      const beam = new THREE.Mesh(beamGeo, steelMat);
      beam.position.set(0, 3.1, z);
      scene.add(beam);
    }

    // Walls
    const wallGeoBack = new THREE.PlaneGeometry(10, 3.2);
    const backWall = new THREE.Mesh(wallGeoBack, wallMat);
    backWall.position.set(0, 1.6, -5);
    scene.add(backWall);

    const frontWall = new THREE.Mesh(wallGeoBack, wallMat);
    frontWall.position.set(0, 1.6, 5);
    frontWall.rotation.y = Math.PI;
    scene.add(frontWall);

    const sideWallGeo = new THREE.PlaneGeometry(10, 3.2);
    const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
    leftWall.position.set(-5, 1.6, 0);
    leftWall.rotation.y = Math.PI * 0.5;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
    rightWall.position.set(5, 1.6, 0);
    rightWall.rotation.y = -Math.PI * 0.5;
    scene.add(rightWall);

    // Ventilation ducts along ceiling
    const ductGeo = new THREE.CylinderGeometry(0.2, 0.2, 9.6, 8);
    const duct = new THREE.Mesh(ductGeo, steelMat);
    duct.rotation.x = Math.PI * 0.5;
    duct.position.set(-3.8, 2.9, 0);
    scene.add(duct);

    // 7. Interactive Station 3D Meshes & Hotspot Objects
    const interactiveObjects: Array<{ object: THREE.Object3D; stationId: HideoutStationId }> = [];

    // Helper: Add clickable station group
    function registerStation(stationId: HideoutStationId, group: THREE.Group) {
      scene.add(group);
      group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.userData.stationId = stationId;
          interactiveObjects.push({ object: child, stationId });
        }
      });
    }

    // ==========================================
    // STATION 1: Gunsmith Workbench (Left-Front)
    // ==========================================
    const gunsmithGroup = new THREE.Group();
    gunsmithGroup.position.set(-2.8, 0, -1.3);
    gunsmithGroup.rotation.y = 0.35;

    // Wooden sturdy work table
    const gsTableTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.1), woodDeskMat);
    gsTableTop.position.set(0, 0.9, 0);
    gsTableTop.castShadow = !isSoftwareGl;
    gunsmithGroup.add(gsTableTop);

    // Steel legs
    const legGeo = new THREE.BoxGeometry(0.1, 0.9, 0.1);
    for (const [lx, lz] of [
      [-1.1, -0.45],
      [1.1, -0.45],
      [-1.1, 0.45],
      [1.1, 0.45],
    ]) {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(lx, 0.45, lz);
      gunsmithGroup.add(leg);
    }

    // Steel pegboard back rack
    const pegboard = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.1, 0.06),
      new THREE.MeshStandardMaterial({ map: metalPlateTex, roughness: 0.6, metalness: 0.7 })
    );
    pegboard.position.set(0, 1.55, -0.5);
    gunsmithGroup.add(pegboard);

    // Modular rifle model mounted on pegboard
    const rifleHull = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.08), steelMat);
    rifleHull.position.set(0, 1.7, -0.44);
    const rifleBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a221e, metalness: 0.9, roughness: 0.3 })
    );
    rifleBarrel.rotation.z = Math.PI * 0.5;
    rifleBarrel.position.set(0.7, 1.7, -0.44);
    const rifleOptic = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.1, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x0f1512, metalness: 0.8, roughness: 0.2 })
    );
    rifleOptic.position.set(0, 1.83, -0.44);
    gunsmithGroup.add(rifleHull, rifleBarrel, rifleOptic);

    // Workbench vise & toolbox
    const vise = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), steelMat);
    vise.position.set(-0.9, 1.05, 0.2);
    const toolbox = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.25, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x8c2d23, roughness: 0.5, metalness: 0.5 })
    );
    toolbox.position.set(0.7, 1.05, -0.15);
    gunsmithGroup.add(vise, toolbox);

    // Over-desk work lamp
    const lampFixture = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.15), steelMat);
    lampFixture.position.set(0, 2.2, -0.4);
    const lampBulb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.02, 0.1), amberLightMat);
    lampBulb.position.set(0, 2.16, -0.4);
    gunsmithGroup.add(lampFixture, lampBulb);

    registerStation('gunsmith', gunsmithGroup);

    // ==========================================
    // STATION 2: Traders Stall (Right-Front)
    // ==========================================
    const tradersGroup = new THREE.Group();
    tradersGroup.position.set(2.8, 0, -1.3);
    tradersGroup.rotation.y = -0.35;

    // Supply counter
    const traderCounter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 1.1), steelMat);
    traderCounter.position.set(0, 0.475, 0);
    tradersGroup.add(traderCounter);

    // Military radio transceiver & CRT monitor
    const radioBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.35, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x26372d, metalness: 0.6, roughness: 0.5 })
    );
    radioBase.position.set(-0.6, 1.15, -0.1);
    const radioAntenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 6), steelMat);
    radioAntenna.position.set(-0.85, 1.8, -0.2);

    const crtMonitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.42, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x1f2622, roughness: 0.5 })
    );
    crtMonitor.position.set(0.3, 1.18, -0.1);
    const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.32), amberLightMat);
    crtScreen.position.set(0.3, 1.18, 0.08);

    // Ammo cans on desk
    const ammoCan = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.22, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x3d4a2d, roughness: 0.6, metalness: 0.4 })
    );
    ammoCan.position.set(0.85, 1.07, 0.2);
    tradersGroup.add(radioBase, radioAntenna, crtMonitor, crtScreen, ammoCan);

    registerStation('traders', tradersGroup);

    // ==========================================
    // STATION 3: Stash & Vault (Right-Back)
    // ==========================================
    const stashGroup = new THREE.Group();
    stashGroup.position.set(3.4, 0, 0.75);
    stashGroup.rotation.y = -0.55;

    // Heavy steel military double lockers
    const lockerGeo = new THREE.BoxGeometry(0.9, 2.4, 0.65);
    const locker1 = new THREE.Mesh(lockerGeo, steelMat);
    locker1.position.set(0, 1.2, -0.6);
    const locker2 = new THREE.Mesh(lockerGeo, steelMat);
    locker2.position.set(0, 1.2, 0.6);
    stashGroup.add(locker1, locker2);

    // Stacked weapons cases
    const caseGeo = new THREE.BoxGeometry(1.2, 0.22, 0.55);
    const case1 = new THREE.Mesh(
      caseGeo,
      new THREE.MeshStandardMaterial({ color: 0x1a211d, metalness: 0.5, roughness: 0.5 })
    );
    case1.position.set(-0.7, 0.11, 0);
    const case2 = new THREE.Mesh(
      caseGeo,
      new THREE.MeshStandardMaterial({ color: 0x2b3830, metalness: 0.5, roughness: 0.5 })
    );
    case2.position.set(-0.7, 0.33, 0.05);
    case2.rotation.y = 0.08;
    stashGroup.add(case1, case2);

    registerStation('stash', stashGroup);

    // ==========================================
    // STATION 4: Workbench & Modules (Left-Back)
    // ==========================================
    const wbGroup = new THREE.Group();
    wbGroup.position.set(-3.4, 0, 0.75);
    wbGroup.rotation.y = 0.55;

    // Heavy industrial welding/generator bench
    const wbTable = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 2.2), steelMat);
    wbTable.position.set(0, 0.475, 0);
    wbGroup.add(wbTable);

    // Generator with cyan LED indicator
    const generatorBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.55, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x3d433f, metalness: 0.7, roughness: 0.4 })
    );
    generatorBox.position.set(0.1, 1.25, -0.5);

    const cyanLed = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cyanLightMat);
    cyanLed.position.set(0.46, 1.35, -0.5);

    // Car batteries & crafting parts
    const battery = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.28, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x181c19, metalness: 0.2, roughness: 0.6 })
    );
    battery.position.set(0, 1.1, 0.45);
    wbGroup.add(generatorBox, cyanLed, battery);

    registerStation('workbench', wbGroup);

    // ==========================================
    // STATION 5: Shooting Range Tunnel (Center-Back)
    // ==========================================
    const rangeGroup = new THREE.Group();
    rangeGroup.position.set(0, 0, -4.8);

    // Recessed shooting lane tunnel opening
    const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 0.4), steelMat);
    frameLeft.position.set(-1.4, 1.6, 0);
    const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 0.4), steelMat);
    frameRight.position.set(1.4, 1.6, 0);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.4, 0.4), steelMat);
    frameTop.position.set(0, 3.0, 0);

    // Tunnel floor & ceiling recessed
    const tunnelFloor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 10), floorMat);
    tunnelFloor.position.set(0, -0.05, -5);

    // Target silhouettes at 10m & 25m
    const target1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 1.4, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.7 })
    );
    target1.position.set(0, 1.5, -4.5);

    const target2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 1.4, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x8a7245, roughness: 0.8 })
    );
    target2.position.set(0.3, 1.5, -8.5);

    rangeGroup.add(frameLeft, frameRight, frameTop, tunnelFloor, target1, target2);
    registerStation('shooting_range', rangeGroup);

    // ==========================================
    // STATION 6: Departure Blast Door (Center-Front)
    // ==========================================
    const departureGroup = new THREE.Group();
    departureGroup.position.set(0, 0, 4.4);

    const blastDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.6, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x2b3830, metalness: 0.8, roughness: 0.4 })
    );
    blastDoor.position.set(0, 1.3, -0.1);

    // Hydraulic circular wheel lock
    const wheelLock = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.06, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.9, roughness: 0.3 })
    );
    wheelLock.position.set(0, 1.3, -0.25);

    const greenBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), greenLightMat);
    greenBeacon.position.set(0, 2.75, -0.1);

    departureGroup.add(blastDoor, wheelLock, greenBeacon);
    registerStation('departure', departureGroup);

    // 8. First-person interactive controls (Raycasting & Mouse drag/look)
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    let isDragging = false;
    let prevMouseX = 0;
    let prevMouseY = 0;
    let yaw = 0;
    let pitch = 0;

    const handlePointerDown = (e: MouseEvent) => {
      isDragging = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    };

    const handlePointerMove = (e: MouseEvent) => {
      if (isDragging) {
        const deltaX = e.clientX - prevMouseX;
        const deltaY = e.clientY - prevMouseY;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;

        yaw -= deltaX * 0.0035;
        pitch = Math.max(-0.65, Math.min(0.65, pitch - deltaY * 0.0035));
      }

      // Raycast on hover
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(
        interactiveObjects.map((o) => o.object),
        false
      );

      if (hits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
      } else {
        renderer.domElement.style.cursor = isDragging ? 'grabbing' : 'crosshair';
      }
    };

    const handlePointerUp = (e: MouseEvent) => {
      isDragging = false;
      renderer.domElement.style.cursor = 'crosshair';

      // Click raycast check
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(
        interactiveObjects.map((o) => o.object),
        false
      );

      if (hits.length > 0) {
        const stationId = hits[0].object.userData.stationId as HideoutStationId;
        if (stationId) {
          onSelectStation(stationId);
        }
      }
    };

    renderer.domElement.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerUp);

    // 9. Animation loop with smooth camera damping
    let frameId = 0;
    const clock = new THREE.Clock();
    const currentLook = new THREE.Vector3().copy(STATION_TARGETS[activeStationRef.current].lookTarget);
    const hotspotProjVec = new THREE.Vector3();
    let lastHotspotSig = '';

    function animate() {
      const delta = Math.min(0.1, clock.getDelta());
      const targetConfig = STATION_TARGETS[activeStationRef.current];

      // Smooth camera position damping towards station target
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetConfig.camPos.x, 4.5, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetConfig.camPos.y, 4.5, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetConfig.camPos.z, 4.5, delta);

      // Smooth look target damping
      if (activeStationRef.current === 'overview') {
        const lookDirX = Math.sin(yaw) * Math.cos(pitch);
        const lookDirY = Math.sin(pitch);
        const lookDirZ = -Math.cos(yaw) * Math.cos(pitch);
        currentLook.set(
          camera.position.x + lookDirX * 3,
          camera.position.y + lookDirY * 3,
          camera.position.z + lookDirZ * 3
        );
      } else {
        currentLook.x = THREE.MathUtils.damp(currentLook.x, targetConfig.lookTarget.x, 5.0, delta);
        currentLook.y = THREE.MathUtils.damp(currentLook.y, targetConfig.lookTarget.y, 5.0, delta);
        currentLook.z = THREE.MathUtils.damp(currentLook.z, targetConfig.lookTarget.z, 5.0, delta);
      }
      camera.lookAt(currentLook);

      // Subtle breathing on exit light
      departureLight.intensity = 2.0 + Math.sin(clock.getElapsedTime() * 3) * 0.4;

      // Project 3D station hotspots to 2D screen positions for interactive labels
      if (onHotspotsUpdateRef.current && activeStationRef.current === 'overview') {
        const w = container.clientWidth || 1280;
        const h = container.clientHeight || 720;
        const list: StationHotspotScreen[] = [];
        let sig = '';
        for (const t of Object.values(STATION_TARGETS)) {
          if (t.id === 'overview') continue;
          hotspotProjVec.copy(t.hotspotPos);
          hotspotProjVec.project(camera);
          const inFront = hotspotProjVec.z < 1.0;
          const sx = (hotspotProjVec.x * 0.5 + 0.5) * w;
          const sy = (-(hotspotProjVec.y * 0.5) + 0.5) * h;
          const visible = inFront && sx >= 30 && sx <= w - 30 && sy >= 30 && sy <= h - 30;
          sig += `${Math.round(sx)},${Math.round(sy)},${visible ? 1 : 0};`;
          list.push({
            id: t.id,
            label: t.label,
            subLabel: t.subLabel,
            icon: t.icon,
            screenX: sx,
            screenY: sy,
            visible,
          });
        }
        if (sig !== lastHotspotSig) {
          lastHotspotSig = sig;
          onHotspotsUpdateRef.current(list);
        }
      }

      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    }
    animate();

    // Resize handler
    const handleResize = () => {
      const nw = container.clientWidth || 1280;
      const nh = container.clientHeight || 720;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseup', handlePointerUp);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            for (const val of Object.values(mat)) {
              if (val && typeof val === 'object' && 'isTexture' in val) {
                (val as THREE.Texture).dispose();
              }
            }
            mat.dispose();
          }
        }
      });
      scene.environment?.dispose();
      renderer.dispose();
      concreteTex.dispose();
      wallTex.dispose();
      metalPlateTex.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onSelectStation]);

  return (
    <div
      ref={mountRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        cursor: 'crosshair',
      }}
    />
  );
}
