import type { Engine } from '../core/Engine';
import { EventSystem, EngineEventMap } from '../core/EventSystem';
import { Scene } from './Scene';

export class SceneManager {
  private readonly scenes = new Map<string, Scene>();
  private readonly events: EventSystem<EngineEventMap>;
  private activeScene: Scene | null = null;

  constructor(events: EventSystem<EngineEventMap>) {
    this.events = events;
  }

  public register(scene: Scene): void {
    this.scenes.set(scene.id, scene);
  }

  public getActiveScene(): Scene | null {
    return this.activeScene;
  }

  public switchTo(sceneId: string, engine: Engine): void {
    const next = this.scenes.get(sceneId);
    if (!next) {
      throw new Error(`Scene "${sceneId}" is not registered`);
    }

    const previousId = this.activeScene?.id ?? null;
    if (this.activeScene) {
      this.activeScene.onExit(engine);
    }

    this.activeScene = next;
    this.activeScene.onEnter(engine);
    this.events.emit('scene:changed', { from: previousId, to: sceneId });
  }

  public resetActiveScene(engine: Engine): void {
    if (!this.activeScene) return;
    if (this.activeScene.onReset) {
      this.activeScene.onReset(engine);
    } else {
      const id = this.activeScene.id;
      this.activeScene.onExit(engine);
      this.activeScene.onEnter(engine);
      this.events.emit('scene:changed', { from: id, to: id });
    }
  }
}
