import type { Engine } from '../core/Engine';

export interface Scene {
  readonly id: string;
  readonly name: string;
  onEnter(engine: Engine): void;
  onExit(engine: Engine): void;
  onFixedUpdate?(engine: Engine, fixedDt: number): void;
  onUpdate(engine: Engine, dt: number): void;
  onRender(engine: Engine, alpha: number): void;
  onReset?(engine: Engine): void;
}
