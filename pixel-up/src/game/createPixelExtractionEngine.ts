import { DebugTelemetry, Engine } from '../engine';
import { EnemyHudSnapshot } from './ai/EnemySystem';
import { OperatorHudSnapshot } from './operator/OperatorState';
import { InventorySnapshot, TestSandboxScene } from './scenes/TestSandboxScene';
import { RaidAtmosphere, SectorHudSnapshot } from './world/Sector04State';

export interface PixelExtractionController {
  engine: Engine;
  sandboxScene: TestSandboxScene;
  enterPlayMode: (atmosphere?: RaidAtmosphere) => void;
  enterTitleMode: () => void;
  getSectorSnapshot: () => SectorHudSnapshot;
  getOperatorSnapshot: () => OperatorHudSnapshot;
  getEnemySnapshot: () => EnemyHudSnapshot;
  getInventorySnapshot: () => InventorySnapshot;
}

export function createPixelExtractionEngine(params: {
  canvas: HTMLCanvasElement;
  initialTitleMode: boolean;
  initialAtmosphere?: RaidAtmosphere;
  onTelemetry: (telemetry: DebugTelemetry) => void;
  onOpenLoot?: () => void;
  onRaidPersisted?: () => void;
}): PixelExtractionController {
  const engine = new Engine({
    canvas: params.canvas,
    timeConfig: {
      fixedDeltaTime: 1 / 60,
      maxDeltaTime: 0.05,
    },
    onTelemetry: params.onTelemetry,
    telemetryIntervalSeconds: 0.15,
  });

  engine.debug.setEnabled(false);

  const sandboxScene = new TestSandboxScene();
  sandboxScene.setTitleMode(params.initialTitleMode);
  sandboxScene.setCallbacks({
    onOpenLoot: params.onOpenLoot,
    onRaidPersisted: params.onRaidPersisted,
  });
  engine.scenes.register(sandboxScene);
  if (params.initialAtmosphere) {
    sandboxScene.setAtmosphere(engine, params.initialAtmosphere);
  }
  engine.start(sandboxScene.id);

  return {
    engine,
    sandboxScene,
    enterPlayMode: (atmosphere?: RaidAtmosphere) => {
      if (atmosphere) {
        sandboxScene.setAtmosphere(engine, atmosphere);
      }
      sandboxScene.setTitleMode(false);
      engine.resume();
      engine.resetActiveScene();
      engine.input.clearAll();
    },
    enterTitleMode: () => {
      sandboxScene.setTitleMode(true);
      engine.camera.setFollowTarget(null);
      engine.resume();
      engine.resetActiveScene();
    },
    getSectorSnapshot: () => sandboxScene.getSectorSnapshot(),
    getOperatorSnapshot: () => sandboxScene.getOperatorSnapshot(),
    getEnemySnapshot: () => sandboxScene.getEnemySnapshot(),
    getInventorySnapshot: () => sandboxScene.getInventorySnapshot(),
  };
}
