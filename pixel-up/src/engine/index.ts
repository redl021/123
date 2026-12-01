export { Vector2 } from './math/Vector2';
export type { Vector2Like } from './math/Vector2';

export { EventSystem } from './core/EventSystem';
export type { EngineEventMap, EventHandler } from './core/EventSystem';

export { Time } from './core/Time';
export type { TimeConfig, TimeSnapshot } from './core/Time';

export { GameLoop } from './core/GameLoop';
export type { GameLoopCallbacks } from './core/GameLoop';

export { Engine } from './core/Engine';
export type { EngineOptions, EngineSystemPlugin } from './core/Engine';

export { InputManager } from './input/InputManager';
export type { MouseButton, TouchPoint } from './input/InputManager';

export { Camera } from './camera/Camera';
export type { CameraBounds, CameraViewportBounds } from './camera/Camera';

export { Renderer } from './renderer/Renderer';
export type {
  DrawRectOptions,
  DrawExtrudedRectOptions,
  DrawCircleOptions,
  DrawLineOptions,
  DrawTextOptions,
  DrawSpriteOptions,
  RenderCommand,
} from './renderer/Renderer';

export {
  TransformComponent,
  PhysicsBodyComponent,
  PhysicsMaterials,
  ColliderComponent,
  SurfaceZoneComponent,
  ShapeRenderComponent,
  SpriteComponent,
  AnimationComponent,
  LightSourceComponent,
  PlayerControlComponent,
} from './ecs/Component';
export type {
  Component,
  PhysicsMaterial,
  ColliderKind,
  PrimitiveShape,
  AnimationClip,
  HealthComponent,
  InventoryComponent,
  WeaponComponent,
  AIComponent,
} from './ecs/Component';

export { Entity } from './ecs/Entity';
export { EntityManager } from './ecs/EntityManager';

export { SceneManager } from './scene/SceneManager';
export type { Scene } from './scene/Scene';

export { AssetManager } from './assets/AssetManager';
export type { TextureSource, AssetManifestEntry } from './assets/AssetManager';

export { AudioManager } from './audio/AudioManager';
export type { SurfaceAudioKind } from './audio/AudioManager';

export { PhysicsEngine } from './physics/PhysicsEngine';
export type {
  WorldBounds,
  CollisionManifold,
  CustomColliderResolver,
  RaycastHit,
  RaycastOptions,
} from './physics/PhysicsEngine';
export { SpatialHashGrid } from './physics/SpatialHashGrid';
export type { AABB } from './physics/SpatialHashGrid';

export { WorldMap } from './world/WorldMap';
export type { TileKind, TileCell, WorldDecal } from './world/WorldMap';

export { ParticleSystem } from './graphics/ParticleSystem';
export type { ParticleSpawnOptions } from './graphics/ParticleSystem';

export { LightingSystem } from './graphics/LightingSystem';
export type { DynamicConeLight } from './graphics/LightingSystem';
export { FogOfWarSystem } from './graphics/FogOfWarSystem';
export type { OccluderRect } from './graphics/FogOfWarSystem';
export { QualityManager } from './graphics/QualityManager';
export type { QualityTier, QualitySettings } from './graphics/QualityManager';
export { ProceduralTextures } from './graphics/ProceduralTextures';
export { AnimationSystem } from './graphics/AnimationSystem';
export { WeatherSystem } from './graphics/WeatherSystem';
export type { WeatherMode } from './graphics/WeatherSystem';

export { DebugSystem } from './debug/DebugSystem';
export type { DebugFlags, DebugTelemetry } from './debug/DebugSystem';
