import { AssetManager } from '../assets/AssetManager';
import { AudioManager } from '../audio/AudioManager';
import { Camera } from '../camera/Camera';
import { DebugSystem, DebugTelemetry } from '../debug/DebugSystem';
import { EntityManager } from '../ecs/EntityManager';
import { AnimationSystem } from '../graphics/AnimationSystem';
import { FogOfWarSystem } from '../graphics/FogOfWarSystem';
import { LightingSystem } from '../graphics/LightingSystem';
import { ParticleSystem } from '../graphics/ParticleSystem';
import { QualityManager } from '../graphics/QualityManager';
import { WeatherSystem } from '../graphics/WeatherSystem';
import { InputManager } from '../input/InputManager';
import { PhysicsEngine } from '../physics/PhysicsEngine';
import { Renderer } from '../renderer/Renderer';
import { SceneManager } from '../scene/SceneManager';
import { EventSystem, EngineEventMap } from './EventSystem';
import { GameLoop } from './GameLoop';
import { Time, TimeConfig } from './Time';

export interface EngineSystemPlugin {
  readonly name: string;
  onFixedUpdate?(engine: Engine, fixedDt: number): void;
  onUpdate?(engine: Engine, dt: number): void;
  onRender?(engine: Engine, alpha: number): void;
  onDestroy?(engine: Engine): void;
}

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  timeConfig?: TimeConfig;
  onTelemetry?: (telemetry: DebugTelemetry) => void;
  telemetryIntervalSeconds?: number;
}

export class Engine {
  public readonly events: EventSystem<EngineEventMap>;
  public readonly time: Time;
  public readonly loop: GameLoop;
  public readonly input: InputManager;
  public readonly camera: Camera;
  public readonly renderer: Renderer;
  public readonly entities: EntityManager;
  public readonly scenes: SceneManager;
  public readonly assets: AssetManager;
  public readonly audio: AudioManager;
  public readonly physics: PhysicsEngine;
  public readonly particles: ParticleSystem;
  public readonly lighting: LightingSystem;
  public readonly weather: WeatherSystem;
  public readonly fogOfWar: FogOfWarSystem;
  public readonly quality: QualityManager;
  public readonly animations: AnimationSystem;
  public readonly debug: DebugSystem;

  private readonly plugins: EngineSystemPlugin[] = [];
  private readonly onTelemetry?: (telemetry: DebugTelemetry) => void;
  private readonly telemetryIntervalSeconds: number;
  private telemetryTimer = 0;
  private renderDirty = true;
  private resizeObserver: ResizeObserver | null = null;
  private windowResizeHandler: (() => void) | null = null;
  private destroyed = false;

  constructor(options: EngineOptions) {
    this.events = new EventSystem<EngineEventMap>();
    this.time = new Time(options.timeConfig);
    this.camera = new Camera();
    this.renderer = new Renderer(options.canvas);
    this.input = new InputManager();
    this.entities = new EntityManager(this.events);
    this.scenes = new SceneManager(this.events);
    this.assets = new AssetManager();
    this.audio = new AudioManager();
    this.physics = new PhysicsEngine(this.events);
    this.particles = new ParticleSystem(512);
    this.lighting = new LightingSystem();
    this.weather = new WeatherSystem(130);
    this.fogOfWar = new FogOfWarSystem();
    this.quality = new QualityManager();
    this.animations = new AnimationSystem();
    this.debug = new DebugSystem(this.events);

    this.weather.onThunderStrike = () => {
      this.audio.playThunder();
    };

    this.onTelemetry = options.onTelemetry;
    this.telemetryIntervalSeconds = options.telemetryIntervalSeconds ?? 0.15;

    this.loop = new GameLoop(this.time, {
      onFixedUpdate: this.handleFixedUpdate,
      onUpdate: this.handleUpdate,
      onRender: this.handleRender,
    });

    this.input.attach(options.canvas, this.camera);
    this.observeCanvasResize(options.canvas);
  }

  public registerSystem(plugin: EngineSystemPlugin): void {
    this.plugins.push(plugin);
  }

  public start(initialSceneId?: string): void {
    if (this.destroyed) return;
    if (initialSceneId) {
      this.scenes.switchTo(initialSceneId, this);
    }
    this.loop.start();
    this.events.emit('engine:started');
    this.emitTelemetryNow();
  }

  public stop(): void {
    this.loop.stop();
    this.events.emit('engine:stopped');
  }

  public pause(): void {
    if (this.time.paused) return;
    this.loop.pause();
    this.input.clearAll();
    this.renderDirty = true;
    this.handleRender(this.time.alpha);
    this.events.emit('engine:paused');
    this.emitTelemetryNow();
  }

  public resume(): void {
    if (!this.time.paused) return;
    this.input.clearAll();
    this.loop.resume();
    this.renderDirty = true;
    this.events.emit('engine:resumed');
    this.emitTelemetryNow();
  }

  public resetActiveScene(): void {
    this.particles.clear();
    this.debug.resetCounters();
    this.scenes.resetActiveScene(this);
    this.renderDirty = true;
    if (this.time.paused) {
      this.handleRender(this.time.alpha);
    }
    this.emitTelemetryNow();
  }

  public getTelemetry(): DebugTelemetry {
    return this.debug.collectTelemetry({
      time: this.time.getSnapshot(),
      entities: this.entities,
      physics: this.physics,
      particles: this.particles,
      camera: this.camera,
      mouseWorld: this.input.getMouseWorldPosition(),
      muted: this.audio.isMuted(),
    });
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
    this.input.detach();

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.windowResizeHandler && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.windowResizeHandler);
      this.windowResizeHandler = null;
    }

    for (const plugin of this.plugins) {
      plugin.onDestroy?.(this);
    }
    this.plugins.length = 0;
    this.particles.clear();
    this.entities.clear();
    this.assets.clear();
    this.audio.dispose();
    this.events.clear();
  }

  private observeCanvasResize(canvas: HTMLCanvasElement): void {
    const syncSize = () => {
      const parent = canvas.parentElement;
      const width = parent ? parent.clientWidth : canvas.clientWidth || window.innerWidth;
      const height = parent ? parent.clientHeight : canvas.clientHeight || window.innerHeight;
      this.renderer.resize(width, height);
      this.camera.setViewportSize(width, height);
      this.renderDirty = true;
      if (this.time.paused) {
        this.handleRender(this.time.alpha);
      }
    };

    syncSize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => syncSize());
      if (canvas.parentElement) {
        this.resizeObserver.observe(canvas.parentElement);
      }
      this.resizeObserver.observe(canvas);
    }
    if (typeof window !== 'undefined') {
      this.windowResizeHandler = syncSize;
      window.addEventListener('resize', syncSize);
    }
  }

  private handleFixedUpdate = (fixedDt: number): void => {
    const scene = this.scenes.getActiveScene();
    scene?.onFixedUpdate?.(this, fixedDt);

    for (let i = 0; i < this.plugins.length; i++) {
      this.plugins[i].onFixedUpdate?.(this, fixedDt);
    }

    this.physics.step(this.entities, fixedDt);
  };

  private handleUpdate = (dt: number): void => {
    if (this.input.isKeyJustPressed('F3')) {
      this.debug.toggle();
      this.emitTelemetryNow();
    }

    // Sync Engine visual flags from DebugSystem
    this.lighting.enabled = this.debug.flags.enableLighting;
    this.weather.enabled = this.debug.flags.enableWeather;
    this.camera.setTiltY(this.debug.flags.enableTilt25D ? 0.84 : 1);

    const scene = this.scenes.getActiveScene();
    scene?.onUpdate(this, dt);

    for (let i = 0; i < this.plugins.length; i++) {
      this.plugins[i].onUpdate?.(this, dt);
    }

    this.animations.update(this.entities, dt);
    this.particles.update(dt);
    this.weather.update(dt, this.camera);
    this.lighting.lightningFlash = this.weather.lightningFlash;
    this.lighting.update(dt);
    this.camera.update(dt);

    // Adaptive FPS quality control
    const q = this.quality.update(this.time.unscaledDeltaTime || dt);
    this.lighting.setLightmapScale(q.lightmapScale);
    this.weather.densityMultiplier = q.weatherDensityMultiplier;
    this.particles.setMaxActiveCap(q.maxParticles);
    this.fogOfWar.rayCount = q.fogRayCount;

    if (this.onTelemetry) {
      this.telemetryTimer += this.time.unscaledDeltaTime;
      if (this.telemetryTimer >= this.telemetryIntervalSeconds) {
        this.telemetryTimer = 0;
        this.emitTelemetryNow();
      }
    }

    this.input.endFrame();
  };

  private handleRender = (alpha: number): void => {
    if (this.time.paused && !this.renderDirty) {
      return;
    }
    this.renderDirty = false;

    this.renderer.clear('#0f1311');

    const scene = this.scenes.getActiveScene();
    scene?.onRender(this, alpha);

    for (let i = 0; i < this.plugins.length; i++) {
      this.plugins[i].onRender?.(this, alpha);
    }
  };

  private emitTelemetryNow(): void {
    if (this.onTelemetry) {
      this.onTelemetry(this.getTelemetry());
    }
  }
}
