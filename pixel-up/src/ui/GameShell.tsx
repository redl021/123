import { useCallback, useEffect, useRef, useState } from 'react';
import { DebugFlags, DebugTelemetry } from '../engine';
import { EnemyHudSnapshot } from '../game/ai/EnemySystem';
import {
  createPixelExtractionEngine,
  PixelExtractionController,
} from '../game/createPixelExtractionEngine';
import { OperatorHudSnapshot, WeaponId } from '../game/operator/OperatorState';
import { InventorySnapshot } from '../game/scenes/TestSandboxScene';
import { WeaponAttachmentSlots } from '../game/weapons/WeaponTypes';
import { RaidAtmosphere, SectorHudSnapshot } from '../game/world/Sector04State';
import { DebugPanel } from './DebugPanel';
import styles from './GameShell.module.css';
import { GunsmithModal } from './GunsmithModal';
import { HudOverlay } from './HudOverlay';
import { InventoryModal } from './InventoryModal';
import { PauseModal } from './PauseModal';
import { SectorMapModal } from './SectorMapModal';
import { HideoutHubModal } from './HideoutHubModal';
import { Fps3DViewport } from '../game/fps3d/Fps3DViewport';
import { TitleOverlay } from './TitleOverlay';

type ShellState = 'title' | 'playing' | 'paused' | 'gameover';

function readInitialAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export function GameShell() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<PixelExtractionController | null>(null);
  const shellStateRef = useRef<ShellState>(readInitialAutostart() ? 'playing' : 'title');

  const [shellState, setShellState] = useState<ShellState>(shellStateRef.current);
  const [viewMode, setViewMode] = useState<'fps3d' | 'topdown25d'>('fps3d');
  const [atmosphere, setAtmosphere] = useState<RaidAtmosphere>('random');
  const [telemetry, setTelemetry] = useState<DebugTelemetry | null>(null);
  const [sector, setSector] = useState<SectorHudSnapshot | null>(null);
  const [operator, setOperator] = useState<OperatorHudSnapshot | null>(null);
  const [enemies, setEnemies] = useState<EnemyHudSnapshot | null>(null);
  const [inventorySnap, setInventorySnap] = useState<InventorySnapshot | null>(null);

  const [mapOpen, setMapOpen] = useState(false);
  const [gunsmithOpen, setGunsmithOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [stashOpen, setStashOpen] = useState(false);

  const syncBodyState = useCallback((next: ShellState) => {
    shellStateRef.current = next;
    setShellState(next);
    document.body.dataset.state = next;
  }, []);

  useEffect(() => {
    document.body.dataset.state = shellStateRef.current;
  }, []);

  const refreshSnapshots = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    setTelemetry(controller.engine.getTelemetry());
    setSector(controller.getSectorSnapshot());
    setOperator(controller.getOperatorSnapshot());
    setEnemies(controller.getEnemySnapshot());
    setInventorySnap(controller.getInventorySnapshot());
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = createPixelExtractionEngine({
      canvas,
      initialTitleMode: shellStateRef.current === 'title',
      initialAtmosphere: atmosphere,
      onTelemetry: (snapshot) => {
        setTelemetry(snapshot);
        if (controllerRef.current) {
          const sec = controllerRef.current.getSectorSnapshot();
          const op = controllerRef.current.getOperatorSnapshot();
          setSector(sec);
          setOperator(op);
          setEnemies(controllerRef.current.getEnemySnapshot());
          if (shellStateRef.current === 'playing' && (sec.extracted || op.isDead)) {
            setMapOpen(false);
            setGunsmithOpen(false);
            setInventoryOpen(false);
            syncBodyState('gameover');
          }
        }
      },
      onOpenLoot: () => {
        if (controllerRef.current) {
          setInventorySnap(controllerRef.current.getInventorySnapshot());
          setInventoryOpen(true);
        }
      },
      onRaidPersisted: () => {
        refreshSnapshots();
      },
    });
    controllerRef.current = controller;
    setTelemetry(controller.engine.getTelemetry());
    setSector(controller.getSectorSnapshot());
    setOperator(controller.getOperatorSnapshot());
    setEnemies(controller.getEnemySnapshot());
    setInventorySnap(controller.getInventorySnapshot());

    if (shellStateRef.current === 'playing') {
      canvas.focus();
    }

    return () => {
      controller.engine.destroy();
      controllerRef.current = null;
    };
  }, [syncBodyState, refreshSnapshots]);

  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller || shellState !== 'playing') return;
    if (viewMode === 'fps3d') {
      controller.engine.pause();
      return;
    }
    if (mapOpen || gunsmithOpen || inventoryOpen) {
      controller.engine.pause();
    } else {
      controller.engine.resume();
      canvasRef.current?.focus();
    }
  }, [shellState, viewMode, mapOpen, gunsmithOpen, inventoryOpen]);

  const handleChangeAtmosphere = useCallback((mode: RaidAtmosphere) => {
    setAtmosphere(mode);
    const controller = controllerRef.current;
    if (controller) {
      controller.sandboxScene.setAtmosphere(controller.engine, mode);
      refreshSnapshots();
    }
  }, [refreshSnapshots]);

  const handleStart = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setMapOpen(false);
    setGunsmithOpen(false);
    setInventoryOpen(false);
    setStashOpen(false);
    syncBodyState('playing');
    controller.enterPlayMode('random');
    canvasRef.current?.focus();
    refreshSnapshots();
  }, [refreshSnapshots, syncBodyState]);

  const handlePause = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'playing') return;
    setMapOpen(false);
    setGunsmithOpen(false);
    setInventoryOpen(false);
    controller.engine.pause();
    syncBodyState('paused');
    refreshSnapshots();
  }, [refreshSnapshots, syncBodyState]);

  const handleResume = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'paused') return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    controller.engine.resume();
    syncBodyState('playing');
    canvasRef.current?.focus();
    refreshSnapshots();
  }, [refreshSnapshots, syncBodyState]);

  const handleResetScene = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    setMapOpen(false);
    setGunsmithOpen(false);
    setInventoryOpen(false);
    controller.sandboxScene.setAtmosphere(controller.engine, atmosphere);
    controller.engine.resetActiveScene();
    controller.engine.resume();
    syncBodyState('playing');
    canvasRef.current?.focus();
    refreshSnapshots();
  }, [atmosphere, refreshSnapshots, syncBodyState]);

  const handleReturnToTitle = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    setMapOpen(false);
    setGunsmithOpen(false);
    setInventoryOpen(false);
    controller.enterTitleMode();
    syncBodyState('title');
    refreshSnapshots();
  }, [refreshSnapshots, syncBodyState]);

  const handleToggleDebug = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.engine.debug.toggle();
    refreshSnapshots();
  }, [refreshSnapshots]);

  const handleToggleDebugFlag = useCallback(
    <K extends keyof DebugFlags>(flag: K, value: boolean) => {
      const controller = controllerRef.current;
      if (!controller) return;
      controller.engine.debug.setFlag(flag, value);
      refreshSnapshots();
    },
    [refreshSnapshots],
  );

  const handleToggleMute = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.engine.audio.toggleMute();
    refreshSnapshots();
    canvasRef.current?.focus();
  }, [refreshSnapshots]);

  const handleToggleMap = useCallback(() => {
    if (shellStateRef.current !== 'playing') return;
    setInventoryOpen(false);
    setGunsmithOpen(false);
    setMapOpen((prev) => !prev);
  }, []);

  const handleToggleInventory = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'playing') return;
    setMapOpen(false);
    setGunsmithOpen(false);
    setInventoryOpen((prev) => {
      const next = !prev;
      if (!next) {
        controller.sandboxScene.closeLootContainer();
      } else {
        setInventorySnap(controller.getInventorySnapshot());
      }
      return next;
    });
  }, []);

  const handleSelectWeapon = useCallback(
    (weaponId: WeaponId) => {
      const controller = controllerRef.current;
      if (!controller || shellStateRef.current !== 'playing') return;
      controller.sandboxScene.selectWeapon(controller.engine, weaponId);
      refreshSnapshots();
      canvasRef.current?.focus();
    },
    [refreshSnapshots],
  );

  const handleReload = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'playing') return;
    controller.sandboxScene.reloadActiveWeapon(controller.engine);
    refreshSnapshots();
    canvasRef.current?.focus();
  }, [refreshSnapshots]);

  const handleUnjam = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'playing') return;
    controller.sandboxScene.unjamActiveWeapon(controller.engine);
    refreshSnapshots();
    canvasRef.current?.focus();
  }, [refreshSnapshots]);

  const handleToggleFlashlight = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'playing') return;
    controller.sandboxScene.toggleFlashlight(controller.engine);
    refreshSnapshots();
    canvasRef.current?.focus();
  }, [refreshSnapshots]);

  const handleUseMedkit = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'playing') return;
    controller.sandboxScene.triggerMedkit(controller.engine);
    refreshSnapshots();
    canvasRef.current?.focus();
  }, [refreshSnapshots]);

  const handleToggleFireMode = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'playing') return;
    controller.sandboxScene.toggleFireMode(controller.engine);
    refreshSnapshots();
    canvasRef.current?.focus();
  }, [refreshSnapshots]);

  const handleCycleAmmoType = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || shellStateRef.current !== 'playing') return;
    controller.sandboxScene.cycleAmmoType(controller.engine);
    refreshSnapshots();
    canvasRef.current?.focus();
  }, [refreshSnapshots]);

  const handleSetAttachment = useCallback(
    (weaponId: string, slot: keyof WeaponAttachmentSlots, attachmentId: string) => {
      const controller = controllerRef.current;
      if (!controller) return;
      controller.sandboxScene.setWeaponAttachment(controller.engine, weaponId, slot, attachmentId);
      refreshSnapshots();
    },
    [refreshSnapshots],
  );

  const handleResetAttachments = useCallback(
    (weaponId: string, preset: 'bare' | 'stock' | 'max') => {
      const controller = controllerRef.current;
      if (!controller) return;
      controller.sandboxScene.resetWeaponAttachments(controller.engine, weaponId, preset);
      refreshSnapshots();
    },
    [refreshSnapshots],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = shellStateRef.current;

      if (state === 'title') {
        if (stashOpen && event.code === 'Escape') {
          event.preventDefault();
          setStashOpen(false);
          return;
        }
        if (!stashOpen && (event.code === 'Enter' || event.code === 'Space')) {
          event.preventDefault();
          handleStart();
        }
        return;
      }

      if (state === 'playing' && event.code === 'Tab') {
        event.preventDefault();
        handleToggleMap();
        return;
      }

      if (state === 'playing' && event.code === 'KeyC') {
        event.preventDefault();
        setMapOpen(false);
        setInventoryOpen(false);
        setGunsmithOpen((prev) => !prev);
        return;
      }

      if (state === 'playing' && event.code === 'KeyI') {
        event.preventDefault();
        handleToggleInventory();
        return;
      }

      if (event.code === 'Escape' || event.code === 'KeyP') {
        event.preventDefault();
        if (stashOpen) {
          setStashOpen(false);
          return;
        }
        if (mapOpen) {
          setMapOpen(false);
          canvasRef.current?.focus();
          return;
        }
        if (gunsmithOpen) {
          setGunsmithOpen(false);
          canvasRef.current?.focus();
          return;
        }
        if (inventoryOpen) {
          setInventoryOpen(false);
          controllerRef.current?.sandboxScene.closeLootContainer();
          canvasRef.current?.focus();
          return;
        }
        if (state === 'playing') {
          handlePause();
        } else if (state === 'paused') {
          handleResume();
        }
        return;
      }

      if (state === 'playing' && event.code === 'KeyM') {
        event.preventDefault();
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handlePause,
    handleResume,
    handleStart,
    handleToggleInventory,
    handleToggleMap,
    handleToggleMute,
    mapOpen,
    gunsmithOpen,
    inventoryOpen,
    stashOpen,
  ]);

  return (
    <main className={styles.shellRoot}>
      <div className={styles.canvasMount}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          data-testid="engine-canvas"
          aria-label="Игровое поле Pixel Extraction"
          className={styles.canvasElement}
        />
        {viewMode === 'fps3d' &&
          (shellState === 'playing' || shellState === 'paused' || shellState === 'gameover') &&
          controllerRef.current && (
            <Fps3DViewport
              controller={controllerRef.current}
              paused={shellState !== 'playing'}
              modalOpen={mapOpen || gunsmithOpen || inventoryOpen || stashOpen}
              onSyncHud={() => {
                const ctrl = controllerRef.current;
                if (!ctrl) return;
                const sec = ctrl.getSectorSnapshot();
                const op = ctrl.getOperatorSnapshot();
                setSector(sec);
                setOperator(op);
                setEnemies(ctrl.getEnemySnapshot());
                if (shellStateRef.current === 'playing' && (sec.extracted || op.isDead)) {
                  setMapOpen(false);
                  setGunsmithOpen(false);
                  setInventoryOpen(false);
                  syncBodyState('gameover');
                }
              }}
            />
          )}
      </div>

      <div className={styles.overlayLayer}>
        {shellState === 'title' && (
          <TitleOverlay
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            onOpenStash={() => setStashOpen(true)}
            onStart={handleStart}
          />
        )}

        {(shellState === 'playing' || shellState === 'gameover') && telemetry && (
          <>
            <HudOverlay
              telemetry={telemetry}
              sector={sector}
              operator={operator}
              enemies={enemies}
              onToggleMap={handleToggleMap}
              onToggleGunsmith={() => {
                setMapOpen(false);
                setInventoryOpen(false);
                setGunsmithOpen(true);
              }}
              onToggleInventory={handleToggleInventory}
              onToggleFlashlight={handleToggleFlashlight}
              onUnjamWeapon={handleUnjam}
              onToggleDebug={handleToggleDebug}
              onToggleMute={handleToggleMute}
              onResetScene={handleResetScene}
              onPause={handlePause}
              onSelectWeapon={handleSelectWeapon}
              onReload={handleReload}
              onUseMedkit={handleUseMedkit}
              onToggleFireMode={handleToggleFireMode}
              onCycleAmmoType={handleCycleAmmoType}
            />
            <DebugPanel
              telemetry={telemetry}
              onToggleFlag={handleToggleDebugFlag}
              onClose={handleToggleDebug}
            />
          </>
        )}

        {shellState === 'playing' && gunsmithOpen && operator && (
          <GunsmithModal
            activeWeaponId={operator.activeWeaponId}
            onSelectWeapon={(wid) => handleSelectWeapon(wid as WeaponId)}
            getAttachments={(wid) => controllerRef.current?.sandboxScene.getWeaponAttachments(wid) ?? {}}
            getStats={(wid) => controllerRef.current?.sandboxScene.getWeaponEffectiveStats(wid) ?? operator.stats}
            onSetAttachment={handleSetAttachment}
            onResetAttachments={handleResetAttachments}
            onClose={() => {
              setGunsmithOpen(false);
              canvasRef.current?.focus();
            }}
          />
        )}

        {shellState === 'playing' && inventoryOpen && operator && inventorySnap && (
          <InventoryModal
            inventory={inventorySnap}
            operator={operator}
            onUseItem={(cid, iid) => {
              const ctrl = controllerRef.current;
              if (!ctrl) return;
              ctrl.sandboxScene.useInventoryItem(ctrl.engine, cid, iid);
              refreshSnapshots();
            }}
            onRotateItem={(cid, iid) => {
              const ctrl = controllerRef.current;
              if (!ctrl) return;
              ctrl.sandboxScene.rotateInventoryItem(cid, iid);
              refreshSnapshots();
            }}
            onTransferItem={(fromId, toId, iid) => {
              const ctrl = controllerRef.current;
              if (!ctrl) return;
              ctrl.sandboxScene.transferInventoryItem(fromId, toId, iid);
              refreshSnapshots();
            }}
            onMoveItem={(fromId, toId, iid, x, y, rot) => {
              const ctrl = controllerRef.current;
              if (!ctrl) return;
              ctrl.sandboxScene.moveInventoryItem(fromId, toId, iid, x, y, rot);
              refreshSnapshots();
            }}
            onTakeAllLoot={() => {
              const ctrl = controllerRef.current;
              if (!ctrl) return;
              ctrl.sandboxScene.takeAllFromLoot(ctrl.engine);
              refreshSnapshots();
            }}
            onClose={() => {
              setInventoryOpen(false);
              controllerRef.current?.sandboxScene.closeLootContainer();
              canvasRef.current?.focus();
            }}
          />
        )}

        {shellState === 'playing' && mapOpen && sector && (
          <SectorMapModal
            sector={sector}
            onClose={() => {
              setMapOpen(false);
              canvasRef.current?.focus();
            }}
          />
        )}

        {stashOpen && (
          <HideoutHubModal
            atmosphere={atmosphere}
            onChangeAtmosphere={handleChangeAtmosphere}
            onStartRaid={handleStart}
            onClose={() => setStashOpen(false)}
          />
        )}

        {shellState === 'gameover' && sector?.extracted && (
          <div className={styles.modalScrim} role="dialog" aria-modal="true" aria-label="Эвакуация успешна">
            <div className={styles.modalCard}>
              <h2 className={styles.modalTitle}>Эвакуация завершена</h2>
              <div className={styles.modalStats}>
                <div className={styles.metricBlock}>
                  <span className={styles.metricKicker}>Вынесено кредитов</span>
                  <span className={`${styles.metricValue} ${styles.metricAccent}`}>
                    {sector.credits} ₵
                  </span>
                </div>
                <div className={styles.metricBlock}>
                  <span className={styles.metricKicker}>Лут в рюкзаке</span>
                  <span className={styles.metricValue}>
                    {inventorySnap?.totalLootValue ?? 0} ₵
                  </span>
                </div>
                <div className={styles.metricBlock}>
                  <span className={styles.metricKicker}>Устранено врагов</span>
                  <span className={styles.metricValue}>{enemies?.kills ?? 0}</span>
                </div>
                <div className={styles.metricBlock}>
                  <span className={styles.metricKicker}>Урон получен</span>
                  <span className={styles.metricValue}>{operator?.damageTaken ?? 0}</span>
                </div>
              </div>
              <div className={styles.modalActions}>
                <button type="button" data-start="true" className={styles.primaryButton} onClick={handleResetScene}>
                  Новый рейд
                </button>
                <button type="button" className={styles.secondaryButton} onClick={() => setStashOpen(true)}>
                  Открыть схрон убежища
                </button>
                <button type="button" className={styles.secondaryButton} onClick={handleReturnToTitle}>
                  В главное меню
                </button>
              </div>
            </div>
          </div>
        )}

        {shellState === 'gameover' && operator?.isDead && !sector?.extracted && (
          <div className={styles.modalScrim} role="dialog" aria-modal="true" aria-label="Рейд провален">
            <div className={styles.modalCard}>
              <h2 className={styles.modalTitle}>Рейд провален</h2>
              <div className={styles.modalStats}>
                <div className={styles.metricBlock}>
                  <span className={styles.metricKicker}>Причина</span>
                  <span className={`${styles.metricValue} ${styles.metricValueCompact}`}>
                    {operator.deathCause ?? 'Критические ранения'}
                  </span>
                </div>
                <div className={styles.metricBlock}>
                  <span className={styles.metricKicker}>Попадания</span>
                  <span className={styles.metricValue}>
                    {operator.shotsHit} / {operator.shotsFired}
                  </span>
                </div>
              </div>
              <div className={styles.modalActions}>
                <button type="button" data-start="true" className={styles.primaryButton} onClick={handleResetScene}>
                  Повторить рейд
                </button>
                <button type="button" className={styles.secondaryButton} onClick={() => setStashOpen(true)}>
                  Открыть схрон убежища
                </button>
                <button type="button" className={styles.secondaryButton} onClick={handleReturnToTitle}>
                  В главное меню
                </button>
              </div>
            </div>
          </div>
        )}

        {shellState === 'paused' && (
          <PauseModal
            telemetry={telemetry}
            onResume={handleResume}
            onReset={handleResetScene}
            onReturnToTitle={handleReturnToTitle}
          />
        )}
      </div>
    </main>
  );
}
