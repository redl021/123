import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { PixelExtractionController } from '../createPixelExtractionEngine';
import { ACTIVE_ATMOSPHERE_PRESETS, ActiveAtmosphere } from '../world/SectorTypes';
import { Enemy3DRenderer } from './Enemy3DRenderer';
import {
  buildSector3D,
  FPS_EYE_HEIGHT,
  FPS_WORLD_SCALE,
  Sector3DHandle,
  to3DCoord,
} from './Sector3DBuilder';
import { Weapon3DViewmodel } from './Weapon3DViewmodel';

interface Fps3DViewportProps {
  controller: PixelExtractionController;
  paused: boolean;
  modalOpen: boolean;
  onSyncHud: () => void;
}

export function Fps3DViewport({
  controller,
  paused,
  modalOpen,
  onSyncHud,
}: Fps3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;
  const onSyncHudRef = useRef(onSyncHud);
  onSyncHudRef.current = onSyncHud;

  const [pointerLocked, setPointerLocked] = useState(false);
  const [hitmarkerActive, setHitmarkerActive] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b100e);
    const fog = new THREE.FogExp2(0x0b100e, 0.028);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.05, 160);
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Global Ambient & Directional Moon/Sun Light
    const hemiLight = new THREE.HemisphereLight(0x6c8a80, 0x151b18, 0.65);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xbcd6e6, 0.75);
    dirLight.position.set(22, 36, -18);
    scene.add(dirLight);

    // Player tactical flashlight attached to camera
    const flashlight = new THREE.SpotLight(0xfff1d6, 4.2, 26, Math.PI / 5, 0.45, 1.3);
    flashlight.position.set(0.14, -0.08, -0.1);
    const flashTarget = new THREE.Object3D();
    flashTarget.position.set(0, -0.05, -10);
    camera.add(flashlight);
    camera.add(flashTarget);
    flashlight.target = flashTarget;

    // 3D Weapon Viewmodel attached to camera
    const viewmodel = new Weapon3DViewmodel();
    camera.add(viewmodel.root);

    // 3D Enemy Renderer
    const enemy3D = new Enemy3DRenderer(isSoftwareGl);
    scene.add(enemy3D.root);

    // 3D Weather particle cloud around camera
    const weatherCount = 420;
    const weatherGeo = new THREE.BufferGeometry();
    const weatherPositions = new Float32Array(weatherCount * 3);
    for (let i = 0; i < weatherCount; i++) {
      weatherPositions[i * 3] = (Math.random() - 0.5) * 26;
      weatherPositions[i * 3 + 1] = Math.random() * 10;
      weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    weatherGeo.setAttribute('position', new THREE.BufferAttribute(weatherPositions, 3));
    const weatherMat = new THREE.PointsMaterial({
      color: 0xb8d4e0,
      size: 0.08,
      transparent: true,
      opacity: 0.5,
    });
    const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
    scene.add(weatherPoints);

    // Build initial 3D sector
    let builtSeed = -1;
    let sector3D: Sector3DHandle | null = null;

    const ensureSectorBuilt = () => {
      const { sectorState, worldMap } = controller.sandboxScene.getFpsRuntimeState();
      if (sector3D && builtSeed === sectorState.seed) return;
      if (sector3D) {
        scene.remove(sector3D.root);
        sector3D.dispose();
        sector3D = null;
      }
      if (sectorState.layout) {
        sector3D = buildSector3D(sectorState.layout, worldMap, isSoftwareGl);
        scene.add(sector3D.root);
        builtSeed = sectorState.seed;
      }
    };
    ensureSectorBuilt();

    // Player FPS State (synced with 2D coordinates)
    const rt0 = controller.sandboxScene.getFpsRuntimeState();
    let px = rt0.sectorState.playerSpawn.x;
    let py = rt0.sectorState.playerSpawn.y;
    let yaw = 0;
    let pitch = 0;
    let lastShotsHit = rt0.operatorState.shotsHit;
    let hitmarkerTimer = 0;
    let lightningFlash = 0;
    let lightningCooldown = 9;
    let hudSyncTimer = 0;

    // Input tracking
    const keysDown = new Set<string>();
    let lmbDown = false;
    let lmbJustPressed = false;
    let rmbDown = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current || modalOpenRef.current) return;
      const code = e.code;
      if (!keysDown.has(code)) {
        keysDown.add(code);
        const eng = controller.engine;
        const sc = controller.sandboxScene;
        if (code === 'Digit1') sc.selectWeapon(eng, 'smg');
        else if (code === 'Digit2') sc.selectWeapon(eng, 'carbine');
        else if (code === 'Digit3') sc.selectWeapon(eng, 'shotgun');
        else if (code === 'Digit4') sc.selectWeapon(eng, 'pistol');
        else if (code === 'Digit5') sc.selectWeapon(eng, 'sniper');
        else if (code === 'KeyB') sc.toggleFireMode(eng);
        else if (code === 'KeyT') sc.cycleAmmoType(eng);
        else if (code === 'KeyR') sc.reloadActiveWeapon(eng);
        else if (code === 'KeyJ') sc.unjamActiveWeapon(eng);
        else if (code === 'KeyL') sc.toggleFlashlight(eng);
        else if (code === 'KeyH' || code === 'KeyX') sc.triggerMedkit(eng);
        else if (code === 'KeyE') sc.triggerInteraction(eng);
        else if (code === 'KeyQ') {
          const { operatorState } = sc.getFpsRuntimeState();
          const dx = Math.cos(yaw);
          const dy = Math.sin(yaw);
          if (operatorState.tryDash(dx, dy)) {
            eng.audio.playTone({ frequency: 310, endFrequency: 140, duration: 0.14, type: 'triangle', gain: 0.16 });
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      if (pausedRef.current || modalOpenRef.current) return;
      const sens = rmbDown ? 0.0014 : 0.0022;
      yaw += e.movementX * sens;
      pitch = Math.max(-1.35, Math.min(1.35, pitch - e.movementY * sens));
    };

    const onMouseDown = (e: MouseEvent) => {
      if (pausedRef.current || modalOpenRef.current) return;
      if (document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock?.();
        return;
      }
      if (e.button === 0) {
        lmbDown = true;
        lmbJustPressed = true;
      } else if (e.button === 2) {
        rmbDown = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) lmbDown = false;
      else if (e.button === 2) rmbDown = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (pausedRef.current || modalOpenRef.current) return;
      if (e.deltaY > 20) controller.sandboxScene.cycleWeapon(controller.engine, 1);
      else if (e.deltaY < -20) controller.sandboxScene.cycleWeapon(controller.engine, -1);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === renderer.domElement;
      setPointerLocked(locked);
      if (!locked) {
        lmbDown = false;
        rmbDown = false;
        keysDown.clear();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const handleResize = () => {
      const nw = container.clientWidth || 1280;
      const nh = container.clientHeight || 720;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      if ((pausedRef.current || modalOpenRef.current) && document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }

      ensureSectorBuilt();
      const rt = controller.sandboxScene.getFpsRuntimeState();
      const { sectorState, operatorState, enemySystem, worldMap, cachedOccluders } = rt;

      // Keep local position synced if sector reset or tunnel teleported player
      const entT = rt.controllableEntity?.getComponent<{ position: { x: number; y: number } }>('Transform');
      if (entT) {
        const jumpDist = Math.hypot(entT.position.x - px, entT.position.y - py);
        if (jumpDist > 120) {
          px = entT.position.x;
          py = entT.position.y;
        }
      }

      if (!pausedRef.current && !modalOpenRef.current) {
        // Movement input relative to yaw
        let fwd = 0;
        let strafe = 0;
        if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) fwd += 1;
        if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) fwd -= 1;
        if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) strafe += 1;
        if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) strafe -= 1;

        const isMoving = fwd !== 0 || strafe !== 0;
        const wantsSprint = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
        operatorState.cargoWeightKg = rt.inventory.getTotalWeightKg();
        operatorState.setAimingDownSights(rmbDown);
        operatorState.update(dt, wantsSprint, isMoving);

        let vx = 0;
        let vy = 0;
        if (!operatorState.isDead && !sectorState.extracted) {
          if (isMoving) {
            const len = Math.hypot(fwd, strafe);
            const nf = fwd / len;
            const ns = strafe / len;
            const cosY = Math.cos(yaw);
            const sinY = Math.sin(yaw);
            const dirX = cosY * nf - sinY * ns;
            const dirY = sinY * nf + cosY * ns;
            const speed = operatorState.getMoveSpeed();
            vx = dirX * speed;
            vy = dirY * speed;
          }

          if (operatorState.dashTimer > 0) {
            vx += operatorState.dashDirX * operatorState.dashSpeed;
            vy += operatorState.dashDirY * operatorState.dashSpeed;
          }

          px += vx * dt;
          py += vy * dt;

          // Circle-vs-AABB collision against walls & closed doors
          const playerR = 16;
          for (let i = 0; i < cachedOccluders.length; i++) {
            const o = cachedOccluders[i];
            const cx = Math.max(o.minX, Math.min(px, o.maxX));
            const cy = Math.max(o.minY, Math.min(py, o.maxY));
            const dx = px - cx;
            const dy = py - cy;
            const distSq = dx * dx + dy * dy;
            if (distSq < playerR * playerR && distSq > 1e-6) {
              const dist = Math.sqrt(distSq);
              const push = playerR - dist;
              px += (dx / dist) * push;
              py += (dy / dist) * push;
            }
          }

          const wb = worldMap.getWorldBounds();
          px = Math.max(wb.minX + 24, Math.min(wb.maxX - 24, px));
          py = Math.max(wb.minY + 24, Math.min(wb.maxY - 24, py));

          // Firing
          const activeInst = operatorState.weaponSystem.getActiveInstance();
          const isAuto = activeInst.currentFireMode === 'auto';
          const wantsFire = isAuto ? lmbDown || keysDown.has('KeyF') : lmbJustPressed;
          if (wantsFire) {
            const fired = controller.sandboxScene.fireFromFps(controller.engine, yaw);
            if (fired) {
              const stats = operatorState.weaponSystem.getEffectiveStats();
              viewmodel.triggerShot(stats.isSuppressed);
              pitch = Math.min(1.35, pitch + (stats.isSuppressed ? 0.012 : 0.022));
            }
          }
          lmbJustPressed = false;
        }

        controller.sandboxScene.stepFpsWorld(controller.engine, dt, px, py, yaw, vx, vy);

        // Hitmarker check
        if (operatorState.shotsHit > lastShotsHit) {
          lastShotsHit = operatorState.shotsHit;
          hitmarkerTimer = 0.14;
          setHitmarkerActive(true);
        }
        if (hitmarkerTimer > 0) {
          hitmarkerTimer -= dt;
          if (hitmarkerTimer <= 0) setHitmarkerActive(false);
        }

        // Spawn 3D tracers from any shots fired this frame
        const newTracers = controller.sandboxScene.consumeNewTracers();
        for (const tr of newTracers) {
          enemy3D.spawnTracer(tr.fromX, tr.fromY, 1.38, tr.toX, tr.toY, 1.25, tr.color);
        }

        // Update 3D enemy rigs
        enemy3D.sync(enemySystem.enemies, dt);
        sector3D?.syncState(sectorState, elapsed);

        // Update Camera transform & ADS FOV
        const activeStats = operatorState.weaponSystem.getEffectiveStats();
        const targetFov = rmbDown ? Math.max(42, 75 / Math.max(1.05, activeStats.adsZoom)) : 75;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 14, dt);
          camera.updateProjectionMatrix();
        }

        const wx = to3DCoord(px);
        const wz = to3DCoord(py);
        camera.position.set(wx, FPS_EYE_HEIGHT, wz);
        const lookX = wx + Math.cos(yaw) * Math.cos(pitch);
        const lookY = FPS_EYE_HEIGHT + Math.sin(pitch);
        const lookZ = wz + Math.sin(yaw) * Math.cos(pitch);
        camera.lookAt(lookX, lookY, lookZ);

        // Flashlight toggle
        flashlight.intensity =
          operatorState.weaponSystem.isFlashlightActive() && !operatorState.isDead ? 4.4 : 0;

        // Viewmodel update
        const ws = operatorState.weaponSystem;
        viewmodel.update({
          dt,
          weapon: ws.getActiveInstance(),
          adsAlpha: ws.adsAlpha,
          isMoving: isMoving && !operatorState.isDead,
          isSprinting: operatorState.isSprinting,
          isReloading: ws.isReloading,
          reloadProgress: ws.isReloading ? 1 - ws.reloadTimer / Math.max(0.1, ws.reloadTotalDuration) : 0,
          isUnjamming: ws.isUnjamming,
          hasLaser: activeStats.hasLaser,
        });

        // Atmosphere & 3D Weather
        const atmo = sectorState.atmosphere as ActiveAtmosphere;
        const preset = ACTIVE_ATMOSPHERE_PRESETS[atmo];
        if (atmo === 'storm') {
          lightningCooldown -= dt;
          if (lightningCooldown <= 0) {
            lightningCooldown = 8 + Math.random() * 11;
            lightningFlash = 1.0;
            controller.engine.audio.playThunder();
          }
        }
        lightningFlash = Math.max(0, lightningFlash - dt * 3.0);

        const skyHex =
          atmo === 'frost'
            ? 0x1a262e
            : atmo === 'fog'
              ? 0x242e2a
              : atmo === 'day'
                ? 0x2b393e
                : 0x090e0c;
        (scene.background as THREE.Color).setHex(skyHex);
        fog.color.setHex(skyHex);
        fog.density = atmo === 'fog' ? 0.052 : atmo === 'storm' || atmo === 'frost' ? 0.032 : 0.018;
        hemiLight.intensity = (1 - preset.ambientDarkness * 0.72) + lightningFlash * 1.4;
        dirLight.intensity = (1 - preset.ambientDarkness * 0.8) + lightningFlash * 2.2;

        // 3D Rain / Snow particles around player
        const showWeather = preset.weatherMode === 'rain' || preset.weatherMode === 'storm' || preset.weatherMode === 'snow';
        weatherPoints.visible = showWeather;
        if (showWeather) {
          weatherPoints.position.set(wx, 0, wz);
          const fallSpeed = preset.weatherMode === 'snow' ? 2.4 : 15.0;
          const posAttr = weatherGeo.getAttribute('position') as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          const wxDrift = sectorState.weatherDirector.windX * FPS_WORLD_SCALE * 0.4;
          const wzDrift = sectorState.weatherDirector.windY * FPS_WORLD_SCALE * 0.4;
          for (let i = 0; i < weatherCount; i++) {
            const idx = i * 3;
            arr[idx] += wxDrift * dt;
            arr[idx + 1] -= fallSpeed * dt;
            arr[idx + 2] += wzDrift * dt;
            if (arr[idx + 1] < 0) {
              arr[idx] = (Math.random() - 0.5) * 26;
              arr[idx + 1] = 8 + Math.random() * 2;
              arr[idx + 2] = (Math.random() - 0.5) * 26;
            }
          }
          posAttr.needsUpdate = true;
          weatherMat.color.setHex(preset.weatherMode === 'snow' ? 0xdceef7 : 0x9ec4d4);
          weatherMat.size = preset.weatherMode === 'snow' ? 0.11 : 0.07;
        }

        hudSyncTimer += dt;
        if (hudSyncTimer >= 0.1) {
          hudSyncTimer = 0;
          onSyncHudRef.current();
        }
      }

      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);

      sector3D?.dispose();
      viewmodel.dispose();
      enemy3D.dispose();
      weatherGeo.dispose();
      weatherMat.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [controller]);

  return (
    <div
      ref={mountRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        zIndex: 1,
      }}
    >
      {/* Center FPS Crosshair */}
      {!paused && !modalOpen && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            zIndex: 5,
          }}
        >
          <div
            style={{
              width: hitmarkerActive ? 18 : 10,
              height: hitmarkerActive ? 18 : 10,
              borderRadius: '50%',
              border: `2px solid ${hitmarkerActive ? '#e06354' : 'rgba(235, 176, 60, 0.85)'}`,
              boxShadow: '0 0 6px rgba(0,0,0,0.65)',
              transition: 'width 60ms ease, height 60ms ease',
            }}
          />
        </div>
      )}

      {/* Pointer Lock Prompt */}
      {!pointerLocked && !paused && !modalOpen && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '58%',
            transform: 'translate(-50%, -50%)',
            padding: '8px 16px',
            borderRadius: 8,
            background: 'rgba(13, 18, 16, 0.85)',
            border: '1px solid rgba(217, 155, 38, 0.6)',
            color: '#eef2ee',
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: 12,
            pointerEvents: 'none',
            zIndex: 6,
          }}
        >
          Нажмите на экран для прицеливания от 1-го лица (ESC — освободить курсор)
        </div>
      )}
    </div>
  );
}
