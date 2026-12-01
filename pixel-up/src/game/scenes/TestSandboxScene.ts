import {
  ColliderComponent,
  DynamicConeLight,
  Engine,
  Entity,
  LightSourceComponent,
  OccluderRect,
  PhysicsBodyComponent,
  PhysicsMaterials,
  PlayerControlComponent,
  Renderer,
  Scene,
  ShapeRenderComponent,
  SpriteComponent,
  SurfaceZoneComponent,
  TransformComponent,
  Vector2,
  WorldMap,
} from '../../engine';
import { EnemyHudSnapshot, EnemySystem } from '../ai/EnemySystem';
import { OperatorSpriteRenderer } from '../graphics/OperatorSpriteRenderer';
import {
  GridContainer,
  ITEM_CATALOG,
  InventorySystem,
} from '../inventory/InventorySystem';
import { StashStorage } from '../inventory/StashStorage';
import {
  OperatorHudSnapshot,
  OperatorState,
  WeaponId,
} from '../operator/OperatorState';
import { WeaponAttachmentSlots } from '../weapons/WeaponTypes';
import {
  createSector04WorldMap,
  populateSector04Entities,
} from '../world/Sector04Map';
import {
  ACTIVE_ATMOSPHERE_PRESETS,
  ActiveAtmosphere,
  ATMOSPHERE_PRESETS,
  MineState,
  RaidAtmosphere,
  Sector04State,
  SectorHudSnapshot,
} from '../world/Sector04State';
import { FogOfWarSystem } from '../../engine/graphics/FogOfWarSystem';

interface TracerBeam {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  timer: number;
  maxTimer: number;
}

interface TrailDecal {
  x: number;
  y: number;
  angle: number;
  kind: 'footprint' | 'blood';
  side: number;
  life: number;
  maxLife: number;
}

export interface InventorySnapshot {
  rig: GridContainer;
  backpack: GridContainer;
  loot: GridContainer | null;
  totalWeightKg: number;
  totalLootValue: number;
  rigReloadBonusPct: number;
}

export class TestSandboxScene implements Scene {
  public readonly id = 'engine-sandbox';
  public readonly name = 'Pixel Extraction — Процедурный рейд';

  private worldMap: WorldMap = createSector04WorldMap();
  private sectorState: Sector04State = Sector04State.createProcedural('random');
  private operatorState: OperatorState = new OperatorState();
  private inventory: InventorySystem = new InventorySystem(true);
  private enemySystem: EnemySystem = new EnemySystem();
  private atmosphere: RaidAtmosphere = 'random';
  private activeLootContainer: GridContainer | null = null;
  private raidOutcomePersisted = false;

  private barrelHp = new Map<string, number>();
  private controllableEntity: Entity | null = null;
  private dynamicSpawnIndex = 1;
  private titleMode = true;
  private titleOrbitAngle = 0;
  private gaitPhase = 0;
  private footstepDustTimer = 0;
  private footstepAudioTimer = 0;
  private footstepTrailTimer = 0;
  private footstepLeftNext = true;
  private bloodTrailTimer = 0;
  private smokeEmitTimer = 0;
  private turretAngle = Math.PI * 0.5;
  private turretLockTimer = 0;
  private turretFireCooldown = 0;
  private sirenPulseTimer = 0;
  private readonly tracerBeams: TracerBeam[] = [];
  private readonly trailDecals: TrailDecal[] = [];
  private cachedOccluders: OccluderRect[] = [];

  private onOpenLootCallback: (() => void) | null = null;
  private onRaidPersistedCallback: (() => void) | null = null;
  private unsubscribeCallbacks: Array<() => void> = [];

  public setCallbacks(opts: {
    onOpenLoot?: () => void;
    onRaidPersisted?: () => void;
  }): void {
    this.onOpenLootCallback = opts.onOpenLoot ?? null;
    this.onRaidPersistedCallback = opts.onRaidPersisted ?? null;
  }

  public setTitleMode(enabled: boolean): void {
    this.titleMode = enabled;
  }

  public isTitleMode(): boolean {
    return this.titleMode;
  }

  public getAtmosphere(): RaidAtmosphere {
    return this.atmosphere;
  }

  public setAtmosphere(engine: Engine, atmosphere: RaidAtmosphere): void {
    this.atmosphere = atmosphere;
    this.sectorState.requestedAtmosphere = atmosphere;
    if (atmosphere !== 'random') {
      this.sectorState.atmosphere = atmosphere;
      const preset = ACTIVE_ATMOSPHERE_PRESETS[atmosphere];
      const wd = this.sectorState.weatherDirector;
      wd.requestedMode = atmosphere;
      wd.currentAtmosphere = atmosphere;
      wd.targetAtmosphere = atmosphere;
      wd.blend = 1;
      wd.ambientDarkness = preset.ambientDarkness;
      wd.fogShroudAlpha = preset.fogShroudAlpha;
      wd.fogRadius = preset.fogRadius;
      wd.puddlesActive = atmosphere === 'storm' || atmosphere === 'day';
      wd.icingActive = atmosphere === 'frost';
    }
    this.applyAtmosphereToEngine(engine);
  }

  private applyAtmosphereToEngine(engine: Engine): void {
    const wd = this.sectorState.weatherDirector;
    const preset = ACTIVE_ATMOSPHERE_PRESETS[this.sectorState.atmosphere];
    engine.lighting.ambientDarkness = wd.ambientDarkness;
    engine.weather.setMode(preset.weatherMode);
    engine.weather.setWind(wd.windX, wd.windY);
    engine.fogOfWar.shroudAlpha = wd.fogShroudAlpha;
    engine.fogOfWar.viewRadius = wd.fogRadius;
    this.syncWeatherSurfaceZones(engine);
  }

  private syncWeatherSurfaceZones(engine: Engine): void {
    const wd = this.sectorState.weatherDirector;
    for (const ent of engine.entities.queryByTag('weather-wet')) {
      const zone = ent.getComponent<SurfaceZoneComponent>('SurfaceZone');
      if (zone) zone.enabled = wd.puddlesActive;
    }
    for (const ent of engine.entities.queryByTag('weather-freeze')) {
      const zone = ent.getComponent<SurfaceZoneComponent>('SurfaceZone');
      if (zone) zone.enabled = wd.icingActive;
    }
  }

  public getSectorSnapshot(): SectorHudSnapshot {
    const t = this.controllableEntity?.getComponent<TransformComponent>('Transform');
    const px = t ? t.position.x : this.sectorState.playerSpawn.x;
    const py = t ? t.position.y : this.sectorState.playerSpawn.y;
    const snap = this.sectorState.toHudSnapshot(px, py);

    // Check if dead enemy corpse is closer than any sector interactable
    const corpse = this.enemySystem.getNearestDeadEnemy(px, py, 74);
    if (corpse && !snap.interactHint) {
      snap.interactHint = {
        id: corpse.id,
        label: corpse.name,
        actionText:
          corpse.lootContainer.items.length > 0
            ? `[E] Обыскать: ${corpse.name}`
            : `[E] Проверить: ${corpse.name} (пусто)`,
        canInteract: true,
      };
    }
    return snap;
  }

  public getOperatorSnapshot(): OperatorHudSnapshot {
    return this.operatorState.toHudSnapshot();
  }

  public getEnemySnapshot(): EnemyHudSnapshot {
    return this.enemySystem.getHudSnapshot();
  }

  public getInventorySnapshot(): InventorySnapshot {
    return {
      rig: {
        ...this.inventory.rig,
        items: this.inventory.rig.items.map((it) => ({ ...it })),
      },
      backpack: {
        ...this.inventory.backpack,
        items: this.inventory.backpack.items.map((it) => ({ ...it })),
      },
      loot: this.activeLootContainer
        ? {
            ...this.activeLootContainer,
            items: this.activeLootContainer.items.map((it) => ({ ...it })),
          }
        : null,
      totalWeightKg: this.inventory.getTotalWeightKg(),
      totalLootValue: this.inventory.getTotalLootValue(),
      rigReloadBonusPct: Math.round((this.inventory.getRigReloadSpeedMultiplier() - 1) * 100),
    };
  }

  public getFpsRuntimeState() {
    return {
      worldMap: this.worldMap,
      sectorState: this.sectorState,
      operatorState: this.operatorState,
      inventory: this.inventory,
      enemySystem: this.enemySystem,
      controllableEntity: this.controllableEntity,
      cachedOccluders: this.cachedOccluders,
    };
  }

  public consumeNewTracers(): TracerBeam[] {
    if (this.tracerBeams.length === 0) return [];
    const copy = this.tracerBeams.slice();
    this.tracerBeams.length = 0;
    return copy;
  }

  public fireFromFps(engine: Engine, yaw: number): boolean {
    if (!this.controllableEntity || this.sectorState.extracted || this.operatorState.isDead) {
      return false;
    }
    const t = this.controllableEntity.getComponent<TransformComponent>('Transform');
    if (!t) return false;
    t.rotation = yaw;
    const prevShots = this.operatorState.shotsFired;
    this.fireActiveWeapon(engine);
    return this.operatorState.shotsFired > prevShots;
  }

  public stepFpsWorld(
    engine: Engine,
    dt: number,
    px: number,
    py: number,
    yaw: number,
    vx: number,
    vy: number,
  ): void {
    // Update weather director
    this.sectorState.updateWeatherDirector(dt);
    const wd = this.sectorState.weatherDirector;
    engine.lighting.ambientDarkness = wd.ambientDarkness;
    engine.fogOfWar.shroudAlpha = wd.fogShroudAlpha;
    engine.fogOfWar.viewRadius = wd.fogRadius;
    engine.weather.setWind(wd.windX, wd.windY);

    if (this.sectorState.sirenActive) {
      this.sirenPulseTimer += dt * 5;
    }

    // Persist raid outcome once
    if ((this.sectorState.extracted || this.operatorState.isDead) && !this.raidOutcomePersisted) {
      this.raidOutcomePersisted = true;
      const attachments = this.operatorState.weaponSystem.exportAllAttachments();
      if (this.sectorState.extracted) {
        const res = StashStorage.depositExtractedLoot({
          raidCredits: this.sectorState.credits,
          kills: this.enemySystem.kills,
          inventory: this.inventory,
          attachments,
        });
        this.sectorState.setBanner(
          `Эвакуация! Сохранено предметов в схрон: ${res.savedCount}`,
          6,
        );
      } else {
        StashStorage.recordFailedRaid(this.enemySystem.kills, attachments);
      }
      this.onRaidPersistedCallback?.();
    }

    if (this.sectorState.extracted || this.operatorState.isDead) {
      this.operatorState.update(dt, false, false);
      return;
    }

    const t = this.controllableEntity?.getComponent<TransformComponent>('Transform');
    const body = this.controllableEntity?.getComponent<PhysicsBodyComponent>('PhysicsBody');
    if (t) {
      t.previousPosition.set(px, py);
      t.position.set(px, py);
      t.rotation = yaw;
    }
    if (body) {
      body.velocity.set(vx, vy);
    }

    const prevExtracted = this.sectorState.extracted;
    this.sectorState.update(dt, px, py);
    if (!prevExtracted && this.sectorState.extracted) {
      engine.audio.playTone({
        frequency: 440,
        endFrequency: 880,
        duration: 0.35,
        type: 'sine',
        gain: 0.24,
      });
    }

    const posVec = new Vector2(px, py);
    this.updateBunkerTurret(engine, dt, posVec);

    this.cachedOccluders = engine.fogOfWar.collectOccluders(
      engine.entities,
      px,
      py,
      1200,
    );

    this.updateCamerasAndWatchtowers(engine, dt, posVec);
    this.updateProximityMines(engine, posVec);

    const enemyShots = this.enemySystem.update({
      dt,
      playerX: px,
      playerY: py,
      playerAlive: !this.operatorState.isDead,
      playerFlashlightOn: this.operatorState.weaponSystem.isFlashlightActive(),
      atmosphere: this.sectorState.atmosphere as ActiveAtmosphere,
      occluders: this.cachedOccluders,
    });

    for (const shot of enemyShots) {
      this.handleEnemyShot(engine, shot, posVec);
    }

    // Footstep audio & sprint noise
    if (vx * vx + vy * vy > 1800) {
      this.footstepAudioTimer += dt;
      const stepInterval = this.operatorState.isSprinting ? 0.25 : 0.37;
      if (this.footstepAudioTimer >= stepInterval) {
        this.footstepAudioTimer = 0;
        const surface = this.worldMap.getSurfaceKindAtWorld(px, py);
        engine.audio.playFootstep(surface, this.operatorState.isSprinting);
        if (this.operatorState.isSprinting) {
          this.enemySystem.emitNoise(
            px,
            py,
            140,
            ACTIVE_ATMOSPHERE_PRESETS[this.sectorState.atmosphere].weatherMode,
          );
        }
      }
    }
  }

  public closeLootContainer(): void {
    this.activeLootContainer = null;
  }

  public rotateInventoryItem(containerId: string, instanceId: string): boolean {
    const c = this.resolveContainer(containerId);
    if (!c) return false;
    return this.inventory.rotateItem(c, instanceId);
  }

  public transferInventoryItem(fromId: string, toId: string, instanceId: string): boolean {
    const from = this.resolveContainer(fromId);
    const to = this.resolveContainer(toId);
    if (!from || !to) return false;
    const ok = this.inventory.transferAuto(from, to, instanceId);
    if (ok) {
      this.operatorState.cargoWeightKg = this.inventory.getTotalWeightKg();
    }
    return ok;
  }

  public moveInventoryItem(
    fromId: string,
    toId: string,
    instanceId: string,
    targetX: number,
    targetY: number,
    rotated?: boolean,
  ): boolean {
    const from = this.resolveContainer(fromId);
    const to = this.resolveContainer(toId);
    if (!from || !to) return false;
    const ok = this.inventory.moveItem(from, to, instanceId, targetX, targetY, rotated);
    if (ok) {
      this.operatorState.cargoWeightKg = this.inventory.getTotalWeightKg();
    }
    return ok;
  }

  public takeAllFromLoot(engine: Engine): number {
    if (!this.activeLootContainer) return 0;
    let moved = 0;
    const copy = [...this.activeLootContainer.items];
    for (const item of copy) {
      if (this.inventory.transferAuto(this.activeLootContainer, this.inventory.rig, item.instanceId)) {
        moved += 1;
      } else if (
        this.inventory.transferAuto(this.activeLootContainer, this.inventory.backpack, item.instanceId)
      ) {
        moved += 1;
      }
    }
    if (moved > 0) {
      this.operatorState.cargoWeightKg = this.inventory.getTotalWeightKg();
      engine.audio.playTriggerEnter();
    }
    return moved;
  }

  public useInventoryItem(engine: Engine, containerId: string, instanceId: string): boolean {
    const c = this.resolveContainer(containerId);
    if (!c) return false;
    const found = c.items.find((it) => it.instanceId === instanceId);
    if (!found) return false;
    const def = ITEM_CATALOG[found.itemId];
    if (!def || !def.usable) return false;

    if (def.id === 'ammo_pack') {
      this.operatorState.grantResupply({ ammoFraction: 0.35 });
      this.inventory.removeItem(c, instanceId);
      this.operatorState.cargoWeightKg = this.inventory.getTotalWeightKg();
      engine.audio.playSwitch();
      this.sectorState.setBanner('Боезапас пополнен (+35% резерва)', 2.4);
      return true;
    }

    const res = this.operatorState.applyMedicalItem(def.id);
    if (res.applied) {
      this.inventory.removeItem(c, instanceId);
      this.operatorState.cargoWeightKg = this.inventory.getTotalWeightKg();
      engine.audio.playTone({
        frequency: 420,
        endFrequency: 720,
        duration: 0.16,
        type: 'sine',
        gain: 0.16,
      });
      this.sectorState.setBanner(res.message, 2.8);
      return true;
    }

    this.sectorState.setBanner(res.message || 'Нельзя применить сейчас', 2.0);
    return false;
  }

  private resolveContainer(id: string): GridContainer | null {
    if (id === 'rig') return this.inventory.rig;
    if (id === 'backpack') return this.inventory.backpack;
    if (this.activeLootContainer && this.activeLootContainer.id === id) {
      return this.activeLootContainer;
    }
    return null;
  }

  public toggleFlashlight(engine: Engine): void {
    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) return;
    const on = this.operatorState.weaponSystem.toggleFlashlight();
    engine.audio.playSwitch();
    const hasLight = this.operatorState.weaponSystem.getWeaponEffectiveStats().hasFlashlight;
    if (!hasLight) {
      this.sectorState.setBanner('На этом оружии нет тактического фонаря (установите в Оружейной [C])', 2.5);
    } else {
      this.sectorState.setBanner(on ? 'Фонарь: ВКЛ [L]' : 'Фонарь: ВЫКЛ [L]', 1.6);
    }
  }

  public unjamActiveWeapon(engine: Engine): void {
    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) return;
    if (this.operatorState.clearJam()) {
      engine.audio.playSwitch();
      this.sectorState.setBanner('Устранение задержки/клина затвора...', 1.4);
    }
  }

  public selectWeapon(engine: Engine, weaponId: WeaponId): void {
    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) return;
    if (this.operatorState.switchWeapon(weaponId)) {
      engine.audio.playTone({
        frequency: 520,
        endFrequency: 660,
        duration: 0.06,
        type: 'triangle',
        gain: 0.12,
      });
      const def = this.operatorState.weaponSystem.getActiveDefinition();
      this.sectorState.setBanner(`Экипировано: ${def.name} (${def.caliber})`, 2.0);
    }
  }

  public cycleWeapon(engine: Engine, direction: 1 | -1): void {
    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) return;
    if (this.operatorState.cycleWeapon(direction)) {
      engine.audio.playTone({
        frequency: 480,
        endFrequency: 620,
        duration: 0.05,
        type: 'triangle',
        gain: 0.1,
      });
      const def = this.operatorState.weaponSystem.getActiveDefinition();
      this.sectorState.setBanner(`Экипировано: ${def.name} (${def.caliber})`, 1.8);
    }
  }

  public toggleFireMode(engine: Engine): void {
    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) return;
    const mode = this.operatorState.toggleFireMode();
    const modeName =
      mode === 'auto'
        ? 'АВТОМАТИЧЕСКИЙ'
        : mode === 'burst3'
          ? 'ОЧЕРЕДЬ (3 ВЫСТРЕЛА)'
          : 'ОДИНОЧНЫЙ';
    engine.audio.playSwitch();
    this.sectorState.setBanner(`Режим огня: ${modeName} [B]`, 1.8);
  }

  public cycleAmmoType(engine: Engine): void {
    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) return;
    this.operatorState.cycleAmmoType();
    const spec = this.operatorState.weaponSystem.getActiveAmmoSpec();
    engine.audio.playTone({
      frequency: 380,
      endFrequency: 520,
      duration: 0.06,
      type: 'triangle',
      gain: 0.11,
    });
    this.sectorState.setBanner(`Боеприпасы: ${spec.name} — ${spec.description} [T]`, 2.5);
  }

  public setWeaponAttachment(
    engine: Engine,
    weaponId: string,
    slot: keyof WeaponAttachmentSlots,
    attachmentId: string,
  ): void {
    this.operatorState.setWeaponAttachment(weaponId, slot, attachmentId);
    this.persistWeaponAttachmentsOnly();
    engine.audio.playSwitch();
  }

  public resetWeaponAttachments(
    engine: Engine,
    weaponId: string,
    preset: 'bare' | 'stock' | 'max',
  ): void {
    this.operatorState.resetWeaponAttachments(weaponId, preset);
    this.persistWeaponAttachmentsOnly();
    engine.audio.playTone({
      frequency: preset === 'bare' ? 240 : preset === 'max' ? 680 : 440,
      endFrequency: preset === 'bare' ? 180 : preset === 'max' ? 880 : 540,
      duration: 0.08,
      type: 'sine',
      gain: 0.12,
    });
    const label =
      preset === 'bare'
        ? 'Сняты все модули (Голый ствол)'
        : preset === 'max'
          ? 'Установлен максимальный тактический обвес'
          : 'Сброс до заводской конфигурации';
    this.sectorState.setBanner(label, 2.2);
  }

  private persistWeaponAttachmentsOnly(): void {
    const stash = StashStorage.load();
    stash.savedWeaponAttachments = this.operatorState.weaponSystem.exportAllAttachments();
    StashStorage.save(stash);
  }

  public getWeaponAttachments(weaponId: string): WeaponAttachmentSlots {
    return this.operatorState.weaponSystem.getAttachments(weaponId);
  }

  public getWeaponEffectiveStats(weaponId: string) {
    return this.operatorState.weaponSystem.getWeaponEffectiveStats(weaponId);
  }

  public reloadActiveWeapon(engine: Engine): void {
    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) return;
    if (this.operatorState.weaponSystem.getActiveInstance().isJammed) {
      this.unjamActiveWeapon(engine);
      return;
    }
    const rigBonus = this.inventory.getRigReloadSpeedMultiplier();
    if (this.operatorState.startReload(rigBonus)) {
      engine.audio.playTone({
        frequency: 260,
        endFrequency: 390,
        duration: 0.1,
        type: 'square',
        gain: 0.11,
      });
      const def = this.operatorState.weaponSystem.getActiveDefinition();
      const type = this.operatorState.weaponSystem.isTacticalReload
        ? 'Тактическая перезарядка'
        : 'Полная перезарядка';
      const bonusNote = rigBonus > 1 ? ' [Бонус разгрузки]' : '';
      this.sectorState.setBanner(
        `${type}: ${def.name} (${this.operatorState.weaponSystem.reloadTotalDuration.toFixed(1)} с)${bonusNote}`,
        1.8,
      );
    }
  }

  public triggerMedkit(engine: Engine): void {
    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) return;
    // Also prioritize stopping active bleeding from inventory bandages if medkits are empty
    let res = this.operatorState.useMedkit();
    if (!res.used && this.operatorState.bleeding !== 'none') {
      const bandage = this.inventory.findFirstItemById('bandage') ?? this.inventory.findFirstItemById('tourniquet');
      if (bandage) {
        this.useInventoryItem(engine, bandage.container.id, bandage.item.instanceId);
        return;
      }
    }
    if (!res.used) return;

    const t = this.controllableEntity?.getComponent<TransformComponent>('Transform');
    if (t) {
      engine.particles.emitBurst({
        x: t.position.x,
        y: t.position.y,
        count: 14,
        minSpeed: 30,
        maxSpeed: 100,
        minSize: 2,
        maxSize: 4.5,
        minLife: 0.3,
        maxLife: 0.65,
        color: '#5ea87b',
      });
    }
    engine.audio.playTone({
      frequency: 420,
      endFrequency: 720,
      duration: 0.18,
      type: 'sine',
      gain: 0.18,
    });
    this.sectorState.setBanner(`Стимулятор применён (+${res.healed} HP)`, 2.5);
  }

  public onEnter(engine: Engine): void {
    this.cleanupEvents();
    engine.entities.clear();
    engine.particles.clear();
    this.tracerBeams.length = 0;
    this.trailDecals.length = 0;
    this.dynamicSpawnIndex = 1;
    this.turretAngle = Math.PI * 0.5;
    this.turretLockTimer = 0;
    this.turretFireCooldown = 0;
    this.sirenPulseTimer = 0;
    this.gaitPhase = 0;
    this.footstepTrailTimer = 0;
    this.bloodTrailTimer = 0;
    this.smokeEmitTimer = 0;
    this.activeLootContainer = null;
    this.raidOutcomePersisted = false;

    this.sectorState = Sector04State.createProcedural(this.atmosphere);
    this.worldMap = createSector04WorldMap(this.sectorState);
    this.operatorState = new OperatorState();
    this.inventory = new InventorySystem(true);
    this.enemySystem = new EnemySystem(Math.random, this.sectorState.layout?.enemySpawns);
    this.barrelHp.clear();

    // Load saved weapon tuning from persistent stash
    const saved = StashStorage.load();
    if (saved.savedWeaponAttachments) {
      this.operatorState.weaponSystem.importAllAttachments(saved.savedWeaponAttachments);
    }
    this.operatorState.cargoWeightKg = this.inventory.getTotalWeightKg();

    this.applyAtmosphereToEngine(engine);

    const bounds = this.worldMap.getWorldBounds();
    engine.physics.setWorldBounds(bounds);
    engine.camera.setWorldBounds({
      minX: bounds.minX - 180,
      minY: bounds.minY - 160,
      maxX: bounds.maxX + 180,
      maxY: bounds.maxY + 160,
    });
    engine.camera.setZoom(1);

    populateSector04Entities(engine, this.sectorState);
    this.syncWeatherSurfaceZones(engine);
    for (const barrel of engine.entities.queryByTag('explosive-barrel')) {
      this.barrelHp.set(barrel.id, 40);
    }
    this.spawnControllableObject(engine);

    const unsubTriggerEnter = engine.events.on('physics:trigger-enter', ({ triggerId }) => {
      const ext = this.sectorState.extractions.find((e) => e.id === triggerId);
      if (ext) {
        engine.audio.playTriggerEnter();
        const pad = engine.entities.getEntity(triggerId);
        const t = pad?.getComponent<TransformComponent>('Transform');
        if (t) {
          engine.particles.emitBurst({
            x: t.position.x,
            y: t.position.y,
            count: 14,
            minSpeed: 50,
            maxSpeed: 130,
            minSize: 2,
            maxSize: 4,
            minLife: 0.25,
            maxLife: 0.55,
            color: ext.status === 'open' ? '#5ea87b' : '#ebb03c',
          });
        }
      }
    });

    const unsubCollision = engine.events.on('physics:collision', (evt) => {
      if (this.titleMode) return;
      const entA = engine.entities.getEntity(evt.entityA);
      const entB = engine.entities.getEntity(evt.entityB);
      const t = (entB ?? entA)?.getComponent<TransformComponent>('Transform');

      if (t && evt.impactSpeed > 130) {
        engine.audio.playImpact(evt.impactSpeed);
        engine.particles.emitBurst({
          x: t.position.x,
          y: t.position.y,
          count: 5,
          minSpeed: 30,
          maxSpeed: 90,
          minSize: 1.5,
          maxSize: 3,
          minLife: 0.15,
          maxLife: 0.32,
          color: '#ebb03c',
        });
        engine.camera.addTrauma(Math.min(0.28, evt.impactSpeed / 900));
      }

      if (evt.impactSpeed > 220) {
        if (entA?.hasTag('explosive-barrel')) this.detonateBarrel(engine, entA);
        if (entB?.hasTag('explosive-barrel')) this.detonateBarrel(engine, entB);
      }
    });

    this.unsubscribeCallbacks.push(unsubTriggerEnter, unsubCollision);

    if (this.titleMode) {
      engine.camera.setFollowTarget(null);
      engine.camera.snapTo(-180, 120);
    } else if (this.controllableEntity) {
      const t = this.controllableEntity.getComponent<TransformComponent>('Transform');
      const b = this.controllableEntity.getComponent<PhysicsBodyComponent>('PhysicsBody');
      if (t) {
        engine.camera.setFollowTarget({ position: t.position, velocity: b?.velocity });
        engine.camera.snapTo(t.position.x, t.position.y);
      }
      this.sectorState.setBanner(
        `Высадка: ${this.sectorState.sectorTitle} · Погода: ${ACTIVE_ATMOSPHERE_PRESETS[this.sectorState.atmosphere].label}`,
        5.5,
      );
    }
  }

  public onExit(engine: Engine): void {
    this.cleanupEvents();
    engine.camera.setFollowTarget(null);
    engine.entities.clear();
    this.controllableEntity = null;
  }

  public onReset(engine: Engine): void {
    this.onExit(engine);
    this.onEnter(engine);
  }

  public spawnDynamicTestCrate(engine: Engine): void {
    if (!this.controllableEntity) return;
    const t = this.controllableEntity.getComponent<TransformComponent>('Transform');
    if (!t) return;

    const angle = t.rotation;
    const spawnX = t.position.x + Math.cos(angle) * 68;
    const spawnY = t.position.y + Math.sin(angle) * 68;

    const id = `dyn_box_${this.dynamicSpawnIndex}`;
    const label = `БЛОК-${String(this.dynamicSpawnIndex).padStart(2, '0')}`;
    this.dynamicSpawnIndex += 1;

    const crate = engine.entities.createEntity(label, id);
    crate
      .addTag('dynamic-prop')
      .addComponent(new TransformComponent(spawnX, spawnY))
      .addComponent(
        new PhysicsBodyComponent({
          mass: 1.8,
          maxSpeed: 360,
          linearDrag: 8,
          material: PhysicsMaterials.CRATE,
        }),
      )
      .addComponent(
        new ColliderComponent({
          kind: 'aabb',
          halfWidth: 20,
          halfHeight: 20,
        }),
      )
      .addComponent(
        new ShapeRenderComponent({
          shape: 'rect',
          width: 40,
          height: 40,
          heightExtrusion: 12,
          fill: '#4c3e26',
          topFill: '#6a5634',
          stroke: '#d99b26',
          layer: 2,
          label,
        }),
      );

    const body = crate.getComponent<PhysicsBodyComponent>('PhysicsBody');
    body?.applyImpulse(Math.cos(angle) * 260, Math.sin(angle) * 260);

    engine.audio.playSpawn();
    engine.particles.emitBurst({
      x: spawnX,
      y: spawnY,
      count: 10,
      minSpeed: 40,
      maxSpeed: 120,
      minSize: 2,
      maxSize: 4,
      minLife: 0.2,
      maxLife: 0.45,
      color: '#ebb03c',
    });
    engine.camera.addTrauma(0.18);
  }

  public triggerInteraction(engine: Engine): void {
    if (!this.controllableEntity || this.titleMode) return;
    const t = this.controllableEntity.getComponent<TransformComponent>('Transform');
    if (!t) return;

    // Check sector interactables first, else dead enemy corpse
    const sectorHint = this.sectorState.getNearestInteractable(t.position.x, t.position.y, 88);
    if (!sectorHint) {
      const corpse = this.enemySystem.getNearestDeadEnemy(t.position.x, t.position.y, 74);
      if (corpse) {
        corpse.looted = true;
        this.activeLootContainer = corpse.lootContainer;
        engine.audio.playTriggerEnter();
        this.onOpenLootCallback?.();
        return;
      }
    }

    const result = this.sectorState.interact(t.position.x, t.position.y);
    if (!result.performed) {
      if (result.message) {
        engine.audio.playTone({
          frequency: 170,
          endFrequency: 130,
          duration: 0.12,
          type: 'sawtooth',
          gain: 0.14,
        });
      }
      return;
    }

    if (result.kind === 'door' && result.id) {
      const doorState = this.sectorState.doors.find((d) => d.id === result.id);
      const doorEnt = engine.entities.getEntity(result.id);
      if (doorState && doorEnt) {
        const col = doorEnt.getComponent<ColliderComponent>('Collider');
        const shape = doorEnt.getComponent<ShapeRenderComponent>('ShapeRender');
        if (col) col.isTrigger = doorState.isOpen;
        if (doorState.isOpen) {
          doorEnt.removeTag('closed-door');
        } else {
          doorEnt.addTag('closed-door');
        }
        if (shape) {
          shape.heightExtrusion = doorState.isOpen ? 2 : 18;
          shape.fill = doorState.isOpen ? '#203126' : '#3a2b1d';
          shape.topFill = doorState.isOpen ? '#2e4537' : '#5e452b';
          shape.stroke = doorState.isOpen ? '#5ea87b' : '#ebb03c';
          shape.label = `${doorState.name} [E]`;
        }
        engine.audio.playDoor(doorState.isOpen);
      }
      return;
    }

    if (result.kind === 'switch' && result.id) {
      const swState = this.sectorState.lightSwitches.find((s) => s.id === result.id);
      const swEnt = engine.entities.getEntity(result.id);
      if (swState) {
        for (const lid of swState.targetLightIds) {
          const lightEnt = engine.entities.getEntity(lid);
          const lightComp = lightEnt?.getComponent<LightSourceComponent>('LightSource');
          if (lightComp) {
            lightComp.enabled = swState.isOn;
          }
        }
        if (swState.targetCameraIds) {
          for (const cid of swState.targetCameraIds) {
            const cam = this.sectorState.cameras.find((c) => c.id === cid);
            const camEnt = engine.entities.getEntity(cid);
            const cShape = camEnt?.getComponent<ShapeRenderComponent>('ShapeRender');
            if (cShape && cam && !cam.destroyed) {
              cShape.topFill = cam.powered ? '#e06354' : '#4a5a52';
            }
          }
        }
        const shape = swEnt?.getComponent<ShapeRenderComponent>('ShapeRender');
        if (shape) {
          shape.topFill = swState.isOn ? '#ebb03c' : '#37483e';
          shape.stroke = swState.isOn ? '#ffffff' : '#8aa495';
        }
        engine.audio.playSwitch();
      }
      return;
    }

    if (result.kind === 'tunnel' && result.teleportTo && this.controllableEntity) {
      const pt = this.controllableEntity.getComponent<TransformComponent>('Transform');
      const pb = this.controllableEntity.getComponent<PhysicsBodyComponent>('PhysicsBody');
      if (pt) {
        engine.particles.emitBurst({
          x: pt.position.x,
          y: pt.position.y,
          count: 14,
          minSpeed: 30,
          maxSpeed: 100,
          minSize: 2,
          maxSize: 4,
          minLife: 0.25,
          maxLife: 0.5,
          color: '#5cb8db',
        });
        pt.position.set(result.teleportTo.x, result.teleportTo.y);
        pt.previousPosition.set(result.teleportTo.x, result.teleportTo.y);
        pb?.velocity.set(0, 0);
        engine.camera.snapTo(result.teleportTo.x, result.teleportTo.y);
        engine.particles.emitBurst({
          x: result.teleportTo.x,
          y: result.teleportTo.y,
          count: 16,
          minSpeed: 40,
          maxSpeed: 120,
          minSize: 2,
          maxSize: 4.5,
          minLife: 0.25,
          maxLife: 0.55,
          color: '#5cb8db',
        });
        engine.audio.playTunnelUse();
      }
      return;
    }

    if (result.kind === 'loot_crate' && result.id) {
      const crateState = this.sectorState.lootContainers.find((c) => c.id === result.id);
      if (crateState) {
        this.activeLootContainer = crateState.container;
        engine.audio.playTriggerEnter();
        this.onOpenLootCallback?.();
      }
      return;
    }

    if (result.id === 'safe_admin' || result.id === 'safe_armory') {
      this.operatorState.grantResupply({ ammoFraction: 0.3, armorRepair: 20 });
      const safe = engine.entities.getEntity(result.id);
      const shape = safe?.getComponent<ShapeRenderComponent>('ShapeRender');
      if (shape) {
        shape.stroke = '#5ea87b';
        shape.label = 'СЕЙФ [ОТКРЫТ]';
      }
      engine.audio.playTriggerEnter();
    } else if (result.id === 'generator_yard') {
      const northPad = engine.entities.getEntity('extract_north_power');
      const light = northPad?.getComponent<LightSourceComponent>('LightSource');
      if (light) light.color = 'rgba(94, 168, 123, 0.24)';
      engine.audio.playTone({
        frequency: 180,
        endFrequency: 460,
        duration: 0.28,
        type: 'triangle',
        gain: 0.22,
      });
    } else if (result.id === 'bunker_door') {
      const door = engine.entities.getEntity('bunker_door');
      if (door) {
        const dt = door.getComponent<TransformComponent>('Transform');
        if (dt) {
          engine.particles.emitBurst({
            x: dt.position.x,
            y: dt.position.y,
            count: 18,
            minSpeed: 40,
            maxSpeed: 150,
            minSize: 2,
            maxSize: 5,
            minLife: 0.3,
            maxLife: 0.65,
            color: '#ebb03c',
          });
        }
        engine.entities.removeEntity('bunker_door');
      }
      engine.camera.addTrauma(0.32);
      engine.audio.playTone({
        frequency: 660,
        endFrequency: 440,
        duration: 0.35,
        type: 'sawtooth',
        gain: 0.2,
      });
    } else if (result.id === 'bunker_stash_left' || result.id === 'bunker_stash_right') {
      this.operatorState.grantResupply({ ammoFraction: 0.4, medkits: 1 });
      const stash = engine.entities.getEntity(result.id);
      const shape = stash?.getComponent<ShapeRenderComponent>('ShapeRender');
      if (shape) {
        shape.stroke = '#5ea87b';
        shape.label = 'ЗАБРАНО';
      }
      engine.audio.playTriggerEnter();
    } else if (result.id === 'extract_east_paid') {
      const eastPad = engine.entities.getEntity('extract_east_paid');
      const light = eastPad?.getComponent<LightSourceComponent>('LightSource');
      if (light) light.color = 'rgba(94, 168, 123, 0.24)';
      engine.audio.playTriggerEnter();
    }
  }

  public onFixedUpdate(engine: Engine, _fixedDt: number): void {
    if (!this.controllableEntity) return;
    const body = this.controllableEntity.getComponent<PhysicsBodyComponent>('PhysicsBody');
    if (!body) return;

    if (this.titleMode || this.sectorState.extracted || this.operatorState.isDead) {
      body.acceleration.set(0, 0);
      body.velocity.scale(0.8);
      return;
    }

    if (this.operatorState.hitstopTimer > 0) {
      return;
    }

    const moveInput = engine.input.getMovementVector();
    const speed = this.operatorState.getMoveSpeed();
    body.maxSpeed = speed;
    body.accelerationRate = this.operatorState.dashTimer > 0 ? 5200 : speed * 8;

    if (this.operatorState.dashTimer > 0) {
      body.velocity.set(
        this.operatorState.dashDirX * speed,
        this.operatorState.dashDirY * speed,
      );
      body.acceleration.set(0, 0);
    } else {
      body.acceleration.set(
        moveInput.x * body.accelerationRate,
        moveInput.y * body.accelerationRate,
      );
    }
  }

  public onUpdate(engine: Engine, dt: number): void {
    for (let i = this.tracerBeams.length - 1; i >= 0; i--) {
      this.tracerBeams[i].timer -= dt;
      if (this.tracerBeams[i].timer <= 0) {
        this.tracerBeams.splice(i, 1);
      }
    }

    for (let i = this.trailDecals.length - 1; i >= 0; i--) {
      this.trailDecals[i].life -= dt;
      if (this.trailDecals[i].life <= 0) {
        this.trailDecals.splice(i, 1);
      }
    }

    // Dynamic smoke extraction particles
    this.smokeEmitTimer += dt;
    if (this.smokeEmitTimer >= 0.22) {
      this.smokeEmitTimer = 0;
      for (const ext of this.sectorState.extractions) {
        if (ext.visualKind === 'smoke' && ext.status === 'open') {
          engine.particles.spawn({
            x: ext.x + (Math.random() - 0.5) * 18,
            y: ext.y + (Math.random() - 0.5) * 14,
            vx: this.sectorState.weatherDirector.windX * 0.25 + (Math.random() - 0.5) * 16,
            vy: -28 - Math.random() * 18 + this.sectorState.weatherDirector.windY * 0.15,
            size: 5 + Math.random() * 4,
            life: 1.15,
            color: 'rgba(94, 214, 138, 0.42)',
          });
        }
      }
    }

    // Smooth mid-raid WeatherDirector transitions
    const wShift = this.sectorState.updateWeatherDirector(dt);
    const wd = this.sectorState.weatherDirector;
    engine.lighting.ambientDarkness = wd.ambientDarkness;
    engine.fogOfWar.shroudAlpha = wd.fogShroudAlpha;
    engine.fogOfWar.viewRadius = wd.fogRadius;
    engine.weather.setWind(wd.windX, wd.windY);
    if (wShift.weatherShifted || wd.blend > 0.55) {
      const targetPreset = ACTIVE_ATMOSPHERE_PRESETS[wd.targetAtmosphere];
      engine.weather.setMode(targetPreset.weatherMode);
      this.syncWeatherSurfaceZones(engine);
    }

    if (this.sectorState.sirenActive) {
      this.sirenPulseTimer += dt * 5;
    }

    if (this.titleMode) {
      this.turretAngle += dt * 0.85;
      const turret = engine.entities.getEntity('bunker_turret');
      const turretT = turret?.getComponent<TransformComponent>('Transform');
      if (turretT) turretT.rotation = this.turretAngle;

      this.titleOrbitAngle += dt * 0.16;
      const panX = Math.cos(this.titleOrbitAngle) * 280 - 120;
      const panY = Math.sin(this.titleOrbitAngle * 0.8) * 180 + 80;
      engine.camera.snapTo(panX, panY);
      return;
    }

    // Handle persistent raid outcome once when extracted or dead
    if ((this.sectorState.extracted || this.operatorState.isDead) && !this.raidOutcomePersisted) {
      this.raidOutcomePersisted = true;
      const attachments = this.operatorState.weaponSystem.exportAllAttachments();
      if (this.sectorState.extracted) {
        const res = StashStorage.depositExtractedLoot({
          raidCredits: this.sectorState.credits,
          kills: this.enemySystem.kills,
          inventory: this.inventory,
          attachments,
        });
        this.sectorState.setBanner(
          `Эвакуация! Сохранено предметов в схрон: ${res.savedCount}`,
          6,
        );
      } else {
        StashStorage.recordFailedRaid(this.enemySystem.kills, attachments);
      }
      this.onRaidPersistedCallback?.();
    }

    const wheel = engine.input.getWheelDeltaY();
    if (wheel > 25) {
      this.cycleWeapon(engine, 1);
    } else if (wheel < -25) {
      this.cycleWeapon(engine, -1);
    }

    if (engine.debug.isEnabled() && engine.input.isMouseButtonJustPressed(0)) {
      const mouseWorld = engine.input.getMouseWorldPosition();
      engine.debug.selectEntityAtWorldPoint(mouseWorld.x, mouseWorld.y, engine.entities);
    }

    if (this.sectorState.extracted || this.operatorState.isDead) {
      this.operatorState.update(dt, false, false);
      return;
    }

    if (engine.input.isKeyJustPressed('Digit1')) this.selectWeapon(engine, 'smg');
    if (engine.input.isKeyJustPressed('Digit2')) this.selectWeapon(engine, 'carbine');
    if (engine.input.isKeyJustPressed('Digit3')) this.selectWeapon(engine, 'shotgun');
    if (engine.input.isKeyJustPressed('Digit4')) this.selectWeapon(engine, 'pistol');
    if (engine.input.isKeyJustPressed('Digit5')) this.selectWeapon(engine, 'sniper');

    if (engine.input.isKeyJustPressed('KeyB')) {
      this.toggleFireMode(engine);
    }
    if (engine.input.isKeyJustPressed('KeyT')) {
      this.cycleAmmoType(engine);
    }
    if (engine.input.isKeyJustPressed('KeyR')) {
      this.reloadActiveWeapon(engine);
    }
    if (engine.input.isKeyJustPressed('KeyJ')) {
      this.unjamActiveWeapon(engine);
    }
    if (engine.input.isKeyJustPressed('KeyL')) {
      this.toggleFlashlight(engine);
    }
    if (engine.input.isKeyJustPressed('KeyH') || engine.input.isKeyJustPressed('KeyX')) {
      this.triggerMedkit(engine);
    }
    if (engine.input.isKeyJustPressed('KeyE')) {
      this.triggerInteraction(engine);
    }
    if (engine.input.isKeyJustPressed('Space')) {
      this.spawnDynamicTestCrate(engine);
    }

    const wantsAds = engine.input.isMouseButtonDown(2);
    this.operatorState.setAimingDownSights(wantsAds);

    const moveInput = engine.input.getMovementVector();
    const isMoving = moveInput.lengthSquared() > 0.01;
    const wantsSprint =
      engine.input.isKeyDown('ShiftLeft') || engine.input.isKeyDown('ShiftRight');

    this.operatorState.cargoWeightKg = this.inventory.getTotalWeightKg();
    this.operatorState.update(dt, wantsSprint, isMoving);

    if (engine.input.isKeyJustPressed('KeyQ')) {
      const unitT = this.controllableEntity?.getComponent<TransformComponent>('Transform');
      const dx = isMoving ? moveInput.x : Math.cos(unitT?.rotation ?? 0);
      const dy = isMoving ? moveInput.y : Math.sin(unitT?.rotation ?? 0);
      if (this.operatorState.tryDash(dx, dy)) {
        engine.audio.playTone({
          frequency: 310,
          endFrequency: 140,
          duration: 0.14,
          type: 'triangle',
          gain: 0.16,
        });
        if (unitT) {
          engine.particles.emitBurst({
            x: unitT.position.x,
            y: unitT.position.y,
            count: 10,
            minSpeed: 40,
            maxSpeed: 130,
            minSize: 2,
            maxSize: 4.5,
            minLife: 0.18,
            maxLife: 0.36,
            color: '#5cb8db',
          });
        }
      }
    }

    const activeInst = this.operatorState.weaponSystem.getActiveInstance();
    const isAuto = activeInst.currentFireMode === 'auto';
    const firePressed = isAuto
      ? engine.input.isMouseButtonDown(0) || engine.input.isKeyDown('KeyF')
      : engine.input.isMouseButtonJustPressed(0) || engine.input.isKeyJustPressed('KeyF');

    if (firePressed) {
      this.fireActiveWeapon(engine);
    }

    if (this.controllableEntity) {
      const transform = this.controllableEntity.getComponent<TransformComponent>('Transform');
      const body = this.controllableEntity.getComponent<PhysicsBodyComponent>('PhysicsBody');
      if (transform) {
        const prevExtracted = this.sectorState.extracted;
        this.sectorState.update(dt, transform.position.x, transform.position.y);
        if (!prevExtracted && this.sectorState.extracted) {
          engine.audio.playTone({
            frequency: 440,
            endFrequency: 880,
            duration: 0.35,
            type: 'sine',
            gain: 0.24,
          });
        }

        const mouseWorld = engine.input.getMouseWorldPosition();
        const toMouse = mouseWorld.subtract(transform.position);
        if (toMouse.lengthSquared() > 16) {
          transform.rotation = toMouse.angle();
        } else if (body && body.velocity.lengthSquared() > 25) {
          transform.rotation = body.velocity.angle();
        }

        const adsLook = this.operatorState.weaponSystem.getAdsCameraLookahead(transform.rotation);
        engine.camera.setTargetZoom(adsLook.zoomModifier);
        engine.camera.setFollowTarget({
          position: new Vector2(
            transform.position.x + adsLook.x,
            transform.position.y + adsLook.y,
          ),
          velocity: body?.velocity,
        });

        this.updateBunkerTurret(engine, dt, transform.position);

        // Update occluders, surveillance cameras, watchtowers, mines, & Enemy AI
        this.cachedOccluders = engine.fogOfWar.collectOccluders(
          engine.entities,
          transform.position.x,
          transform.position.y,
          1200,
        );

        this.updateCamerasAndWatchtowers(engine, dt, transform.position);
        this.updateProximityMines(engine, transform.position);

        const enemyShots = this.enemySystem.update({
          dt,
          playerX: transform.position.x,
          playerY: transform.position.y,
          playerAlive: !this.operatorState.isDead,
          playerFlashlightOn: this.operatorState.weaponSystem.isFlashlightActive(),
          atmosphere: this.sectorState.atmosphere as ActiveAtmosphere,
          occluders: this.cachedOccluders,
        });

        for (const shot of enemyShots) {
          this.handleEnemyShot(engine, shot, transform.position);
        }

        // Blood droplets when bleeding
        if (this.operatorState.bleeding !== 'none') {
          this.bloodTrailTimer += dt;
          const bloodInterval = this.operatorState.bleeding === 'heavy' ? 0.35 : 0.72;
          if (this.bloodTrailTimer >= bloodInterval) {
            this.bloodTrailTimer = 0;
            this.pushTrailDecal({
              x: transform.position.x + (Math.random() - 0.5) * 8,
              y: transform.position.y + (Math.random() - 0.5) * 8,
              angle: Math.random() * Math.PI * 2,
              kind: 'blood',
              side: 0,
              life: 24,
              maxLife: 24,
            });
          }
        }

        // Gait cycle + Footstep audio, dust, & persistent footprints on snow/mud/ice
        if (body && body.velocity.lengthSquared() > 1800) {
          const moveMag = body.velocity.length();
          this.gaitPhase += dt * (moveMag * 0.055);
          this.footstepDustTimer += dt;
          this.footstepAudioTimer += dt;
          this.footstepTrailTimer += dt;

          const moveAngle = Math.atan2(body.velocity.y, body.velocity.x);
          const trailInterval = this.operatorState.isSprinting ? 0.22 : 0.34;
          if (this.footstepTrailTimer >= trailInterval) {
            this.footstepTrailTimer = 0;
            const tileSurface = this.worldMap.getSurfaceKindAtWorld(
              transform.position.x,
              transform.position.y,
            );
            if (
              tileSurface === 'snow' ||
              tileSurface === 'ice' ||
              tileSurface === 'forest' ||
              this.sectorState.weatherDirector.puddlesActive
            ) {
              const side = this.footstepLeftNext ? -1 : 1;
              this.footstepLeftNext = !this.footstepLeftNext;
              const perpX = -Math.sin(moveAngle) * side * 5.5;
              const perpY = Math.cos(moveAngle) * side * 5.5;
              this.pushTrailDecal({
                x: transform.position.x + perpX,
                y: transform.position.y + perpY,
                angle: moveAngle,
                kind: 'footprint',
                side,
                life: 18,
                maxLife: 18,
              });
            }
          }

          const dustInterval = this.operatorState.isSprinting ? 0.075 : 0.13;
          if (this.footstepDustTimer >= dustInterval) {
            this.footstepDustTimer = 0;
            engine.particles.spawn({
              x: transform.position.x + (Math.random() - 0.5) * 10,
              y: transform.position.y + (Math.random() - 0.5) * 10,
              vx: -body.velocity.x * 0.15,
              vy: -body.velocity.y * 0.15,
              size: this.operatorState.isSprinting ? 3.2 : 2.5,
              life: 0.3,
              color:
                this.operatorState.dashInvulnTimer > 0
                  ? 'rgba(92, 184, 219, 0.65)'
                  : 'rgba(152, 168, 157, 0.45)',
            });
          }

          const stepInterval = this.operatorState.isSprinting ? 0.25 : 0.37;
          if (this.footstepAudioTimer >= stepInterval) {
            this.footstepAudioTimer = 0;
            const surface = this.worldMap.getSurfaceKindAtWorld(
              transform.position.x,
              transform.position.y,
            );
            engine.audio.playFootstep(surface, this.operatorState.isSprinting);
            if (this.operatorState.isSprinting) {
              this.enemySystem.emitNoise(
                transform.position.x,
                transform.position.y,
                140,
                ACTIVE_ATMOSPHERE_PRESETS[this.sectorState.atmosphere].weatherMode,
              );
            }
          }
        }
      }
    }
  }

  public onRender(engine: Engine, alpha: number): void {
    const { renderer, camera, debug } = engine;
    const bounds = this.worldMap.getWorldBounds();
    const tiltEnabled = debug.flags.enableTilt25D;

    renderer.beginWorld(camera);

    // Layer 0: Chunked Offscreen WorldMap tiles + auto-tiling + decals
    this.worldMap.renderVisible(renderer, camera);

    // Layer 0.5: Dynamic fading footprints & blood droplets
    if (this.trailDecals.length > 0) {
      const ctx = renderer.getContext();
      ctx.save();
      for (let i = 0; i < this.trailDecals.length; i++) {
        const d = this.trailDecals[i];
        if (!camera.isRectVisible(d.x - 12, d.y - 12, d.x + 12, d.y + 12)) continue;
        const a = Math.max(0, Math.min(1, d.life / d.maxLife));
        if (d.kind === 'blood') {
          ctx.fillStyle = `rgba(182, 36, 32, ${(0.72 * a).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(d.x, d.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.rotate(d.angle);
          ctx.fillStyle = `rgba(14, 20, 22, ${(0.42 * a).toFixed(3)})`;
          ctx.fillRect(-3.5, -2, 7, 4);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    renderer.drawRect({
      x: bounds.minX,
      y: bounds.minY,
      width: bounds.maxX - bounds.minX,
      height: bounds.maxY - bounds.minY,
      stroke: 'rgba(148, 168, 155, 0.35)',
      lineWidth: 2,
    });

    if (!debug.isEnabled() || debug.flags.showGrid) {
      renderer.drawCoordinateGrid(
        bounds,
        64,
        4,
        !this.titleMode && debug.isEnabled(),
      );
    }

    for (const z of this.sectorState.zones) {
      if (!camera.isRectVisible(z.minX, z.minY, z.maxX, z.maxY)) continue;
      renderer.drawRect({
        x: z.minX,
        y: z.minY,
        width: z.maxX - z.minX,
        height: z.maxY - z.minY,
        stroke: 'rgba(148, 168, 155, 0.12)',
        lineWidth: 1,
      });
      renderer.drawText({
        text: z.name.toUpperCase(),
        x: z.minX + 18,
        y: z.minY + 14,
        color: z.color,
        alpha: 0.55,
        font: '600 11px "JetBrains Mono", monospace',
        align: 'left',
        baseline: 'top',
      });
    }

    const zones = engine.entities.queryByComponents('Transform', 'SurfaceZone');
    for (let i = 0; i < zones.length; i++) {
      const zt = zones[i].getComponent<TransformComponent>('Transform');
      const zone = zones[i].getComponent<SurfaceZoneComponent>('SurfaceZone');
      if (!zt || !zone || !zone.enabled) continue;

      renderer.drawRect({
        x: zt.position.x,
        y: zt.position.y,
        width: zone.halfWidth * 2,
        height: zone.halfHeight * 2,
        centered: true,
        fill: zone.tint,
        stroke: zone.borderColor,
        lineWidth: 1.5,
      });
      renderer.drawText({
        text: zone.label,
        x: zt.position.x,
        y: zt.position.y - zone.halfHeight + 8,
        color: zone.borderColor,
        font: '10px "JetBrains Mono", monospace',
        align: 'center',
        baseline: 'top',
      });
    }

    // Security Camera scan wedges & Watchtower beams
    this.renderCameraCones(engine);

    // Armed Proximity Mines (visible blinking LED indicators)
    for (const mine of this.sectorState.mines) {
      if (mine.detonated) continue;
      if (!camera.isRectVisible(mine.x - 24, mine.y - 24, mine.x + 24, mine.y + 24)) continue;
      const blink = Math.sin(performance.now() * 0.008) > 0;
      renderer.drawCircle({ x: mine.x, y: mine.y, radius: 7, fill: '#222b25', stroke: '#ebb03c', lineWidth: 1 });
      renderer.drawCircle({
        x: mine.x,
        y: mine.y,
        radius: 2.5,
        fill: blink ? '#e06354' : '#5a1e18',
      });
    }

    for (const ext of this.sectorState.extractions) {
      if (
        !camera.isRectVisible(
          ext.x - ext.halfWidth - 40,
          ext.y - ext.halfHeight - 40,
          ext.x + ext.halfWidth + 40,
          ext.y + ext.halfHeight + 40,
        )
      ) {
        continue;
      }

      const isActiveHere = this.sectorState.activeExtractionId === ext.id;
      const stroke =
        ext.status === 'open'
          ? '#5ea87b'
          : ext.kind === 'generator'
            ? '#5cb8db'
            : '#ebb03c';
      const fill =
        ext.status === 'open'
          ? isActiveHere
            ? 'rgba(94, 168, 123, 0.30)'
            : 'rgba(94, 168, 123, 0.14)'
          : ext.kind === 'generator'
            ? 'rgba(92, 184, 219, 0.10)'
            : 'rgba(235, 176, 60, 0.12)';

      const statusLabel =
        ext.status === 'open'
          ? isActiveHere
            ? `ЭВАКУАЦИЯ: ${Math.max(0, this.sectorState.extractionDuration - this.sectorState.extractionTimer).toFixed(1)} с`
            : 'ЭВАКУАЦИЯ: ОТКРЫТА'
          : ext.kind === 'generator'
            ? 'ТРЕБУЕТ ГЕНЕРАТОР'
            : `ПЛАТНАЯ (${ext.cost} ₵) [E]`;

      renderer.drawRect({
        x: ext.x,
        y: ext.y,
        width: ext.halfWidth * 2,
        height: ext.halfHeight * 2,
        centered: true,
        fill,
        stroke,
        lineWidth: isActiveHere ? 3 : 2,
      });

      // Dynamic extraction visual motif (Boat / Helipad H / Smoke flare)
      const ctx = renderer.getContext();
      if (ext.visualKind === 'heli') {
        ctx.save();
        ctx.strokeStyle = 'rgba(235, 176, 60, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ext.x, ext.y, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(235, 176, 60, 0.72)';
        ctx.fillRect(ext.x - 10, ext.y - 12, 4, 24);
        ctx.fillRect(ext.x + 6, ext.y - 12, 4, 24);
        ctx.fillRect(ext.x - 10, ext.y - 2, 20, 4);
        ctx.restore();
      } else if (ext.visualKind === 'boat') {
        ctx.save();
        ctx.fillStyle = 'rgba(42, 62, 68, 0.85)';
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(ext.x, ext.y + 8, 28, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (ext.visualKind === 'smoke') {
        renderer.drawCircle({ x: ext.x, y: ext.y + 6, radius: 6, fill: '#2c4a35', stroke: '#5ea87b', lineWidth: 1.5 });
      }

      renderer.drawText({
        text: `${ext.name} · ${statusLabel}`,
        x: ext.x,
        y: ext.y - ext.halfHeight + 8,
        color: stroke,
        font: '600 10px "JetBrains Mono", monospace',
        align: 'center',
        baseline: 'top',
      });
    }

    if (this.sectorState.sirenActive) {
      const pulse = 0.08 + Math.abs(Math.sin(this.sirenPulseTimer)) * 0.14;
      const sr = this.sectorState.layout?.bunkerSirenRect ?? {
        x: -384,
        y: -384,
        width: 768,
        height: 576,
      };
      renderer.drawRect({
        x: sr.x,
        y: sr.y,
        width: sr.width,
        height: sr.height,
        fill: `rgba(224, 99, 84, ${pulse.toFixed(3)})`,
        stroke: 'rgba(224, 99, 84, 0.65)',
        lineWidth: 2,
      });
    }

    // Queue depth-sorted static & dynamic geometry
    const renderables = engine.entities.queryByComponents('Transform', 'ShapeRender');
    for (let i = 0; i < renderables.length; i++) {
      const entity = renderables[i];
      const transform = entity.getComponent<TransformComponent>('Transform');
      const shape = entity.getComponent<ShapeRenderComponent>('ShapeRender');
      if (!transform || !shape) continue;

      if (
        !camera.isRectVisible(
          transform.position.x - shape.width,
          transform.position.y - shape.height,
          transform.position.x + shape.width,
          transform.position.y + shape.height,
        )
      ) {
        continue;
      }

      const pos = Vector2.lerp(transform.previousPosition, transform.position, alpha);

      renderer.submit({
        layer: shape.layer,
        depth: pos.y,
        draw: (r) => {
          if (shape.shape === 'rect') {
            if (tiltEnabled && shape.heightExtrusion > 0) {
              r.drawExtrudedRect({
                x: pos.x,
                y: pos.y,
                width: shape.width,
                height: shape.height,
                extrusion: shape.heightExtrusion,
                sideFill: shape.fill,
                topFill: shape.topFill,
                stroke: shape.stroke,
                lineWidth: 1.5,
              });
            } else {
              r.drawRect({
                x: pos.x,
                y: pos.y,
                width: shape.width,
                height: shape.height,
                centered: true,
                rotation: transform.rotation,
                fill: shape.topFill,
                stroke: shape.stroke,
                lineWidth: 2,
              });
            }
          } else if (shape.shape === 'circle') {
            r.drawCircle({
              x: pos.x + 3,
              y: pos.y + 5,
              radius: shape.radius,
              fill: 'rgba(0, 0, 0, 0.34)',
            });
            r.drawCircle({
              x: pos.x,
              y: pos.y,
              radius: shape.radius,
              fill: shape.topFill,
              stroke: shape.stroke,
              lineWidth: 2,
            });
            if (entity.id === 'bunker_turret') {
              r.drawLine({
                from: pos,
                to: {
                  x: pos.x + Math.cos(transform.rotation) * 28,
                  y: pos.y + Math.sin(transform.rotation) * 28,
                },
                color: '#e06354',
                lineWidth: 3,
              });
            }
          } else if (shape.shape === 'diamond') {
            const hw = shape.width * 0.5;
            const hh = shape.height * 0.5;
            r.drawPolygon(
              [
                { x: pos.x, y: pos.y - hh },
                { x: pos.x + hw, y: pos.y },
                { x: pos.x, y: pos.y + hh },
                { x: pos.x - hw, y: pos.y },
              ],
              shape.topFill,
              shape.stroke,
              2,
            );
          }

          if (shape.label) {
            const extOffset = tiltEnabled && shape.shape === 'rect' ? shape.heightExtrusion : 0;
            const topY =
              shape.shape === 'circle'
                ? pos.y - shape.radius - 10
                : pos.y - shape.height * 0.5 - extOffset - 10;
            r.drawText({
              text: shape.label,
              x: pos.x,
              y: topY,
              color: 'rgba(203, 214, 206, 0.82)',
              font: '10px "JetBrains Mono", monospace',
              align: 'center',
              baseline: 'bottom',
            });
          }
        },
      });
    }

    const sprites = engine.entities.queryByComponents('Transform', 'Sprite');
    for (let i = 0; i < sprites.length; i++) {
      const entity = sprites[i];
      const transform = entity.getComponent<TransformComponent>('Transform');
      const sprite = entity.getComponent<SpriteComponent>('Sprite');
      if (!transform || !sprite) continue;
      const texture = engine.assets.getTexture(sprite.assetKey);
      if (!texture) continue;

      if (
        !camera.isRectVisible(
          transform.position.x - sprite.width,
          transform.position.y - sprite.height,
          transform.position.x + sprite.width,
          transform.position.y + sprite.height,
        )
      ) {
        continue;
      }

      const pos = Vector2.lerp(transform.previousPosition, transform.position, alpha);
      renderer.submit({
        layer: sprite.layer,
        depth: pos.y,
        draw: (r) => {
          r.drawCircle({
            x: pos.x + 2,
            y: pos.y + 4,
            radius: sprite.width * 0.46,
            fill: 'rgba(0, 0, 0, 0.35)',
          });
          r.drawSprite({
            image: texture,
            x: pos.x,
            y: pos.y,
            width: sprite.width,
            height: sprite.height,
            rotation: transform.rotation,
            alpha: sprite.alpha,
            sourceX: sprite.frameX,
            sourceY: sprite.frameY,
            sourceWidth: sprite.frameWidth || sprite.width,
            sourceHeight: sprite.frameHeight || sprite.height,
          });
          r.drawText({
            text: this.sectorState.generatorOnline ? 'ГЕНЕРАТОР [ВКЛ]' : entity.name,
            x: pos.x,
            y: pos.y - sprite.height * 0.5 - 8,
            color: this.sectorState.generatorOnline ? '#5ea87b' : '#ebb03c',
            font: '10px "JetBrains Mono", monospace',
            align: 'center',
            baseline: 'bottom',
          });
        },
      });
    }

    // Queue Enemies (honest Fog-of-War LOS filtering for living enemies)
    const playerTransform = this.controllableEntity?.getComponent<TransformComponent>('Transform');
    const px = playerTransform?.position.x ?? this.sectorState.playerSpawn.x;
    const py = playerTransform?.position.y ?? this.sectorState.playerSpawn.y;

    for (const enemy of this.enemySystem.enemies) {
      if (!camera.isRectVisible(enemy.x - 36, enemy.y - 36, enemy.x + 36, enemy.y + 36)) {
        continue;
      }
      if (enemy.alive && !this.titleMode) {
        const dist = Math.hypot(enemy.x - px, enemy.y - py);
        if (dist > engine.fogOfWar.viewRadius) continue;
        if (
          dist > 95 &&
          !engine.fogOfWar.hasLineOfSight(px, py, enemy.x, enemy.y, this.cachedOccluders)
        ) {
          continue;
        }
      }
      renderer.submit({
        layer: enemy.alive ? 2 : 1,
        depth: enemy.y,
        draw: (r) => {
          OperatorSpriteRenderer.drawEnemy(r, {
            x: enemy.x,
            y: enemy.y,
            rotation: enemy.rotation,
            gaitPhase: enemy.gaitPhase,
            isMoving: enemy.vx * enemy.vx + enemy.vy * enemy.vy > 100,
            role: enemy.role,
            aiState: enemy.aiState,
            hitFlash: enemy.hitFlashTimer > 0,
            hpRatio: enemy.hp / enemy.maxHp,
            armorRatio: enemy.armor / Math.max(1, enemy.maxArmor),
            name: enemy.name,
            looted: enemy.looted,
          });
        },
      });
    }

    // Queue Animated Procedural Operator Sprite
    if (this.controllableEntity) {
      const transform = this.controllableEntity.getComponent<TransformComponent>('Transform');
      const body = this.controllableEntity.getComponent<PhysicsBodyComponent>('PhysicsBody');
      if (transform) {
        const pos = Vector2.lerp(transform.previousPosition, transform.position, alpha);
        const ws = this.operatorState.weaponSystem;
        const activeInst = ws.getActiveInstance();
        const activeSpec = this.operatorState.getActiveWeaponSpec();

        renderer.submit({
          layer: 2,
          depth: pos.y,
          draw: (r) => {
            OperatorSpriteRenderer.drawOperator(r, {
              x: pos.x,
              y: pos.y,
              rotation: transform.rotation,
              gaitPhase: this.gaitPhase,
              isMoving: Boolean(body && body.velocity.lengthSquared() > 1800),
              isSprinting: this.operatorState.isSprinting,
              isDashing: this.operatorState.dashInvulnTimer > 0,
              hitFlash: this.operatorState.hitFlashTimer > 0,
              isDead: this.operatorState.isDead,
              bleeding: this.operatorState.bleeding,
              weaponId: this.operatorState.activeWeaponId,
              attachments: activeInst.attachments,
              heat: activeInst.heat,
              isReloading: ws.isReloading,
              reloadProgressRatio: ws.reloadTimer / Math.max(0.1, ws.reloadTotalDuration),
              isUnjamming: ws.isUnjamming,
              unjamProgressRatio: ws.unjamTimer / Math.max(0.1, ws.unjamDuration),
              tracerColor: activeSpec.tracerColor,
              isJammed: activeInst.isJammed,
            });
          },
        });
      }
    }

    renderer.flushQueue();

    // Batched spent brass casings
    this.operatorState.weaponSystem.renderCasings(renderer, camera);

    // Tactical weapon laser pointer
    const activeInst = this.operatorState.weaponSystem.getActiveInstance();
    if (activeInst.attachments.tactical === 'laser_pointer' && this.controllableEntity) {
      const transform = this.controllableEntity.getComponent<TransformComponent>('Transform');
      if (transform) {
        const lx = Math.cos(transform.rotation);
        const ly = Math.sin(transform.rotation);
        const origin = { x: transform.position.x + lx * 24, y: transform.position.y + ly * 24 };
        const hit = engine.physics.raycast(origin, { x: lx, y: ly }, 440, engine.entities, {
          excludeEntityId: this.controllableEntity.id,
        });
        const laserEnd = hit ? hit.point : { x: origin.x + lx * 440, y: origin.y + ly * 440 };
        renderer.drawLine({
          from: origin,
          to: laserEnd,
          color: 'rgba(235, 176, 60, 0.38)',
          lineWidth: 1.2,
        });
        renderer.drawCircle({
          x: laserEnd.x,
          y: laserEnd.y,
          radius: 2,
          fill: '#ebb03c',
        });
      }
    }

    this.renderTurretLaser(engine);

    // Batched transient weapon tracers
    if (this.tracerBeams.length > 0) {
      const ctx = renderer.getContext();
      const prevAlpha = ctx.globalAlpha;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < this.tracerBeams.length; i++) {
        const b = this.tracerBeams[i];
        ctx.globalAlpha = Math.max(0, b.timer / b.maxTimer);
        ctx.strokeStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(b.fromX, b.fromY);
        ctx.lineTo(b.toX, b.toY);
        ctx.stroke();
      }
      ctx.globalAlpha = prevAlpha;
    }

    engine.particles.render(renderer);
    engine.weather.render(renderer);

    if (!this.titleMode) {
      if (debug.isEnabled() && debug.flags.showRaycast && this.controllableEntity) {
        this.renderUnitRaycast(engine);
      }
      debug.renderWorldOverlays(renderer, camera, engine.entities);
    }

    renderer.endWorld();

    // Dynamic Cones: Tactical Weapon Flashlight [L] + Bunker Turret cone
    const extraCones: DynamicConeLight[] = [];
    if (
      !this.titleMode &&
      this.controllableEntity &&
      !this.operatorState.isDead &&
      this.operatorState.weaponSystem.isFlashlightActive()
    ) {
      const pt = this.controllableEntity.getComponent<TransformComponent>('Transform');
      if (pt) {
        extraCones.push({
          x: pt.position.x + Math.cos(pt.rotation) * 16,
          y: pt.position.y + Math.sin(pt.rotation) * 16,
          radius: 490,
          angle: pt.rotation,
          spread: 0.62,
          color: 'rgba(255, 236, 185, 0.28)',
          intensity: 0.98,
        });
      }
    }

    const turret = engine.entities.getEntity('bunker_turret');
    const tt = turret?.getComponent<TransformComponent>('Transform');
    if (tt) {
      extraCones.push({
        x: tt.position.x,
        y: tt.position.y,
        radius: 320,
        angle: tt.rotation,
        spread: 0.42,
        color: 'rgba(224, 99, 84, 0.24)',
        intensity: 0.88,
      });
    }

    // Sniper watchtower spotlights
    for (const wt of this.sectorState.watchtowers) {
      if (!wt.powered) continue;
      extraCones.push({
        x: wt.x,
        y: wt.y,
        radius: wt.range,
        angle: wt.angle,
        spread: wt.spread,
        color: wt.spotting ? 'rgba(224, 99, 84, 0.28)' : 'rgba(235, 198, 120, 0.22)',
        intensity: 0.92,
      });
    }

    // Half-resolution lighting pass
    engine.lighting.render(renderer, camera, engine.entities, extraCones);

    // Honest Raycast Line-of-Sight Fog of War pass
    if (!this.titleMode && this.controllableEntity && !this.operatorState.isDead) {
      engine.fogOfWar.render(renderer, camera, engine.entities, px, py, this.cachedOccluders);
    }

    // Concussion screen tint overlay
    if (!this.titleMode && this.operatorState.concussionTimer > 0) {
      renderer.withScreen((r) => {
        const ctx = r.getContext();
        const { width, height } = r.getViewportSize();
        const a = Math.min(0.32, this.operatorState.concussionTimer * 0.06);
        ctx.fillStyle = `rgba(180, 196, 188, ${a.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      });
    }

    // Tactical Screen-Space Crosshair
    if (!this.titleMode && this.controllableEntity && !this.operatorState.isDead) {
      renderer.withScreen((r) => {
        this.renderTacticalCrosshair(engine, r);
      });
    }
  }

  private renderTacticalCrosshair(engine: Engine, renderer: Renderer): void {
    const mouse = engine.input.getMouseScreenPosition();
    const ws = this.operatorState.weaponSystem;
    const active = ws.getActiveDefinition();
    const adsAlpha = ws.adsAlpha;

    const ctx = renderer.getContext();
    ctx.save();
    ctx.translate(mouse.x, mouse.y);

    if (adsAlpha > 0.05) {
      if (active.defaultAttachments.optic === 'scope4x') {
        ctx.strokeStyle = `rgba(224, 99, 84, ${0.45 + adsAlpha * 0.45})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.moveTo(-36, 0);
        ctx.lineTo(-7, 0);
        ctx.moveTo(7, 0);
        ctx.lineTo(36, 0);
        ctx.moveTo(0, -36);
        ctx.lineTo(0, -7);
        ctx.moveTo(0, 7);
        ctx.lineTo(0, 36);
        ctx.stroke();
        ctx.fillStyle = '#e06354';
        ctx.beginPath();
        ctx.arc(0, 0, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = active.tracerColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 7 + (1 - adsAlpha) * 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const spreadPx = 10 + ws.bloom * 160 + (this.operatorState.isSprinting ? 14 : 0);
      const len = 6;
      ctx.strokeStyle = 'rgba(238, 242, 238, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-spreadPx - len, 0);
      ctx.lineTo(-spreadPx, 0);
      ctx.moveTo(spreadPx, 0);
      ctx.lineTo(spreadPx + len, 0);
      ctx.moveTo(0, -spreadPx - len);
      ctx.lineTo(0, -spreadPx);
      ctx.moveTo(0, spreadPx);
      ctx.lineTo(0, spreadPx + len);
      ctx.stroke();

      ctx.fillStyle = 'rgba(235, 176, 60, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private fireActiveWeapon(engine: Engine): void {
    if (!this.controllableEntity) return;
    const t = this.controllableEntity.getComponent<TransformComponent>('Transform');
    if (!t) return;

    const origin = {
      x: t.position.x + Math.cos(t.rotation) * 22,
      y: t.position.y + Math.sin(t.rotation) * 22,
    };

    const attempt = this.operatorState.tryFire(t.rotation, Math.random, origin.x, origin.y);
    if (attempt.jammedClick) {
      engine.audio.playJamClick();
      if (attempt.newlyJammed) {
        this.sectorState.setBanner('ПЕРЕГРЕВ! Оружие заклинило — нажмите [J] или [R]!', 3.2);
      }
      return;
    }
    if (attempt.emptyClick) {
      engine.audio.playTone({
        frequency: 190,
        endFrequency: 140,
        duration: 0.05,
        type: 'square',
        gain: 0.09,
      });
      this.reloadActiveWeapon(engine);
      return;
    }
    if (!attempt.fired) return;

    const { weapon, rayAngles, isSuppressed } = attempt;
    const ammo = this.operatorState.weaponSystem.getActiveAmmoSpec();
    const finalDamage = Math.round(weapon.damage * ammo.damageMultiplier);
    const isIndoor = this.sectorState.isIndoorPosition(t.position.x, t.position.y);

    // Multi-layered procedural gunshot audio
    engine.audio.playGunshot({
      weaponId: weapon.id,
      isSuppressed: Boolean(isSuppressed),
      isIndoor,
    });

    // Stealth enemy hearing propagation
    const noiseRadius = isSuppressed
      ? 165
      : weapon.id === 'sniper' || weapon.id === 'shotgun'
        ? 920
        : 750;
    const weatherMode = ACTIVE_ATMOSPHERE_PRESETS[this.sectorState.atmosphere].weatherMode;
    this.enemySystem.emitNoise(
      origin.x,
      origin.y,
      noiseRadius,
      weatherMode,
    );

    if (isSuppressed) {
      engine.particles.emitBurst({
        x: origin.x,
        y: origin.y,
        count: 3,
        minSpeed: 20,
        maxSpeed: 60,
        minSize: 1.5,
        maxSize: 3,
        minLife: 0.12,
        maxLife: 0.25,
        color: '#8fa195',
      });
    } else {
      engine.particles.emitBurst({
        x: origin.x,
        y: origin.y,
        count: weapon.id === 'shotgun' ? 10 : weapon.id === 'sniper' ? 8 : 5,
        minSpeed: 70,
        maxSpeed: 190,
        minSize: 2,
        maxSize: 4.5,
        minLife: 0.07,
        maxLife: 0.18,
        color: weapon.tracerColor,
      });
    }

    engine.camera.addTrauma(attempt.screenShakeTrauma ?? 0.08);

    for (const rawAngle of rayAngles) {
      const windDeflection = this.sectorState.getWindDeflectionRad(rawAngle, weapon.range);
      const angle = rawAngle + windDeflection;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      const envHit = engine.physics.raycast(
        origin,
        { x: dirX, y: dirY },
        weapon.range,
        engine.entities,
        { excludeEntityId: this.controllableEntity.id, ignoreTags: ['window'] },
      );

      const envDist = envHit ? envHit.distance : weapon.range;
      const enemyHit = this.enemySystem.raycastEnemyHit(origin.x, origin.y, dirX, dirY, envDist);

      if (enemyHit) {
        this.operatorState.shotsHit += 1;
        this.tracerBeams.push({
          fromX: origin.x,
          fromY: origin.y,
          toX: enemyHit.hitX,
          toY: enemyHit.hitY,
          color: isSuppressed ? 'rgba(148, 168, 155, 0.45)' : weapon.tracerColor,
          timer: 0.12,
          maxTimer: 0.12,
        });
        const dmgRes = this.enemySystem.applyHit(
          enemyHit.enemy.id,
          finalDamage,
          ammo.armorPenetrationMultiplier,
        );
        this.pushTrailDecal({
          x: enemyHit.hitX,
          y: enemyHit.hitY,
          angle: Math.random() * Math.PI * 2,
          kind: 'blood',
          side: 0,
          life: 24,
          maxLife: 24,
        });
        engine.particles.emitBurst({
          x: enemyHit.hitX,
          y: enemyHit.hitY,
          count: dmgRes.killed ? 12 : 6,
          minSpeed: 40,
          maxSpeed: 150,
          minSize: 2,
          maxSize: 4,
          minLife: 0.15,
          maxLife: 0.35,
          color: '#e06354',
        });
        if (dmgRes.killed) {
          this.sectorState.credits += enemyHit.enemy.creditsDrop;
          this.sectorState.setBanner(
            `Устранён: ${dmgRes.enemyName} (+${enemyHit.enemy.creditsDrop} ₵ · [E] Обыскать)`,
            3.2,
          );
        }
        continue;
      }

      // Check if bullet ray hit an active proximity mine
      let hitMine: MineState | null = null;
      let hitMineDist = envDist;
      for (const mine of this.sectorState.mines) {
        if (mine.detonated) continue;
        const ocx = origin.x - mine.x;
        const ocy = origin.y - mine.y;
        const b = ocx * dirX + ocy * dirY;
        const c = ocx * ocx + ocy * ocy - 14 * 14;
        const disc = b * b - c;
        if (disc >= 0) {
          const dist = -b - Math.sqrt(disc);
          if (dist >= 0 && dist < hitMineDist) {
            hitMineDist = dist;
            hitMine = mine;
          }
        }
      }
      if (hitMine) {
        this.tracerBeams.push({
          fromX: origin.x,
          fromY: origin.y,
          toX: hitMine.x,
          toY: hitMine.y,
          color: weapon.tracerColor,
          timer: 0.12,
          maxTimer: 0.12,
        });
        this.detonateMine(engine, hitMine);
        continue;
      }

      const endPoint = envHit
        ? envHit.point
        : { x: origin.x + dirX * weapon.range, y: origin.y + dirY * weapon.range };

      this.tracerBeams.push({
        fromX: origin.x,
        fromY: origin.y,
        toX: endPoint.x,
        toY: endPoint.y,
        color: isSuppressed ? 'rgba(148, 168, 155, 0.45)' : weapon.tracerColor,
        timer: 0.12,
        maxTimer: 0.12,
      });

      if (envHit) {
        this.operatorState.shotsHit += 1;
        engine.particles.emitBurst({
          x: envHit.point.x,
          y: envHit.point.y,
          count: 5,
          minSpeed: 40,
          maxSpeed: 140,
          minSize: 1.5,
          maxSize: 3,
          minLife: 0.12,
          maxLife: 0.28,
          color: weapon.tracerColor,
        });

        if (envHit.entity.hasTag('explosive-barrel')) {
          const prevHp = this.barrelHp.get(envHit.entity.id) ?? 40;
          const nextHp = prevHp - finalDamage;
          this.barrelHp.set(envHit.entity.id, nextHp);
          if (nextHp <= 0) {
            this.detonateBarrel(engine, envHit.entity);
          }
        } else if (envHit.entity.hasTag('destructible')) {
          const dRes = this.sectorState.damageDestructible(envHit.entity.id, finalDamage);
          if (dRes.destroyed) {
            engine.entities.removeEntity(envHit.entity.id);
            engine.audio.playCrateBreak();
            engine.particles.emitBurst({
              x: envHit.point.x,
              y: envHit.point.y,
              count: 14,
              minSpeed: 40,
              maxSpeed: 150,
              minSize: 2.5,
              maxSize: 5,
              minLife: 0.25,
              maxLife: 0.55,
              color: '#8c693e',
            });
            if (dRes.prop?.dropsBonus) {
              this.sectorState.credits += 75;
              this.operatorState.grantResupply({ ammoFraction: 0.12 });
              this.sectorState.setBanner('Разбит ящик снабжения (+75 ₵ и патроны)', 2.8);
            }
          }
        } else if (envHit.entity.hasTag('security-camera')) {
          const cam = this.sectorState.cameras.find((c) => c.id === envHit.entity.id);
          if (cam && !cam.destroyed) {
            cam.destroyed = true;
            cam.powered = false;
            cam.spotting = false;
            const shape = envHit.entity.getComponent<ShapeRenderComponent>('ShapeRender');
            if (shape) {
              shape.topFill = '#222825';
              shape.stroke = '#55615b';
              shape.label = 'СБИТА';
            }
            engine.audio.playSwitch();
            this.sectorState.setBanner(`Камера наблюдения уничтожена!`, 2.5);
          }
        } else {
          const hitBody = envHit.entity.getComponent<PhysicsBodyComponent>('PhysicsBody');
          if (hitBody && !hitBody.isStatic) {
            hitBody.applyImpulse(dirX * weapon.impulse, dirY * weapon.impulse);
          }
        }
      }
    }
  }

  private handleEnemyShot(
    engine: Engine,
    shot: {
      enemyId: string;
      enemyName: string;
      fromX: number;
      fromY: number;
      angle: number;
      damage: number;
      range: number;
      tracerColor: string;
    },
    playerPos: Vector2,
  ): void {
    const dirX = Math.cos(shot.angle);
    const dirY = Math.sin(shot.angle);
    const hit = engine.physics.raycast(
      { x: shot.fromX, y: shot.fromY },
      { x: dirX, y: dirY },
      shot.range,
      engine.entities,
      { ignoreTags: ['window'] },
    );

    const endPoint = hit
      ? hit.point
      : { x: shot.fromX + dirX * shot.range, y: shot.fromY + dirY * shot.range };

    this.tracerBeams.push({
      fromX: shot.fromX,
      fromY: shot.fromY,
      toX: endPoint.x,
      toY: endPoint.y,
      color: shot.tracerColor,
      timer: 0.12,
      maxTimer: 0.12,
    });

    engine.audio.playGunshot({
      weaponId: 'carbine',
      isSuppressed: false,
      isIndoor: this.sectorState.isIndoorPosition(shot.fromX, shot.fromY),
    });

    if (hit && hit.entity.id === this.controllableEntity?.id) {
      this.applyPlayerHazardDamage(engine, shot.damage, shot.enemyName);
    } else if (!hit) {
      // Fallback proximity check
      const d = Math.hypot(playerPos.x - endPoint.x, playerPos.y - endPoint.y);
      if (d < 16) {
        this.applyPlayerHazardDamage(engine, shot.damage, shot.enemyName);
      }
    }
  }

  private detonateBarrel(engine: Engine, barrel: Entity): void {
    if (this.sectorState.explodedBarrels.has(barrel.id)) return;
    this.sectorState.explodedBarrels.add(barrel.id);
    this.barrelHp.delete(barrel.id);

    const bt = barrel.getComponent<TransformComponent>('Transform');
    if (!bt) return;
    const bx = bt.position.x;
    const by = bt.position.y;

    engine.entities.removeEntity(barrel.id);
    this.enemySystem.emitNoise(
      bx,
      by,
      1150,
      ACTIVE_ATMOSPHERE_PRESETS[this.sectorState.atmosphere].weatherMode,
    );

    engine.particles.emitBurst({
      x: bx,
      y: by,
      count: 28,
      minSpeed: 70,
      maxSpeed: 280,
      minSize: 3,
      maxSize: 7,
      minLife: 0.3,
      maxLife: 0.75,
      color: '#e06354',
    });
    engine.particles.emitBurst({
      x: bx,
      y: by,
      count: 16,
      minSpeed: 40,
      maxSpeed: 180,
      minSize: 2,
      maxSize: 5,
      minLife: 0.25,
      maxLife: 0.55,
      color: '#ebb03c',
    });

    engine.camera.addTrauma(0.5);
    engine.audio.playTone({
      frequency: 110,
      endFrequency: 28,
      duration: 0.32,
      type: 'sawtooth',
      gain: 0.35,
    });

    this.sectorState.setBanner(`Детонация топливной бочки (${barrel.name})!`, 3.5);

    const blastRadius = 220;
    // Also damage enemies near exploding barrel
    for (const enemy of this.enemySystem.enemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.x - bx, enemy.y - by);
      if (dist < blastRadius) {
        const falloff = 1 - dist / blastRadius;
        this.enemySystem.applyHit(enemy.id, Math.round(95 * falloff), 1.4);
      }
    }

    const bodies = engine.entities.queryByComponents('Transform', 'PhysicsBody');
    for (const ent of bodies) {
      const et = ent.getComponent<TransformComponent>('Transform');
      const eb = ent.getComponent<PhysicsBodyComponent>('PhysicsBody');
      if (!et || !eb || eb.isStatic) continue;

      const dx = et.position.x - bx;
      const dy = et.position.y - by;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-4 && dist < blastRadius) {
        const falloff = 1 - dist / blastRadius;
        eb.applyImpulse((dx / dist) * 520 * falloff, (dy / dist) * 520 * falloff);
        if (ent.id === this.controllableEntity?.id) {
          this.applyPlayerHazardDamage(
            engine,
            Math.round(42 * falloff),
            'Детонация топливной бочки',
          );
        }
      }
    }
  }

  private applyPlayerHazardDamage(
    engine: Engine,
    amount: number,
    sourceLabel: string,
  ): void {
    const res = this.operatorState.applyDamage(amount, sourceLabel);
    if (!res.applied) return;

    engine.camera.addTrauma(res.killed ? 0.55 : 0.26);
    engine.audio.playTone({
      frequency: res.killed ? 120 : 190,
      endFrequency: 55,
      duration: res.killed ? 0.45 : 0.16,
      type: 'sawtooth',
      gain: 0.24,
    });
    const pt = this.controllableEntity?.getComponent<TransformComponent>('Transform');
    if (pt) {
      engine.particles.emitBurst({
        x: pt.position.x,
        y: pt.position.y,
        count: 10,
        minSpeed: 40,
        maxSpeed: 150,
        minSize: 2,
        maxSize: 4,
        minLife: 0.2,
        maxLife: 0.4,
        color: '#e06354',
      });
    }
    if (res.killed) {
      this.sectorState.setBanner(`Оператор выведен из строя: ${sourceLabel}`, 6);
    } else if (res.traumaApplied) {
      this.sectorState.setBanner(`Травма: ${res.traumaApplied}! Откройте [I] для лечения`, 3.5);
    }
  }

  private updateBunkerTurret(
    engine: Engine,
    dt: number,
    playerPos: Vector2,
  ): void {
    const turret = engine.entities.getEntity('bunker_turret');
    const tt = turret?.getComponent<TransformComponent>('Transform');
    if (!tt) return;

    if (this.turretFireCooldown > 0) {
      this.turretFireCooldown = Math.max(0, this.turretFireCooldown - dt);
    }

    const toPlayerX = playerPos.x - tt.position.x;
    const toPlayerY = playerPos.y - tt.position.y;
    const dist = Math.hypot(toPlayerX, toPlayerY);

    let hasLos = false;
    if (dist < 330 && dist > 1) {
      const dirX = toPlayerX / dist;
      const dirY = toPlayerY / dist;
      const hit = engine.physics.raycast(
        { x: tt.position.x + dirX * 26, y: tt.position.y + dirY * 26 },
        { x: dirX, y: dirY },
        330,
        engine.entities,
        { excludeEntityId: turret!.id, ignoreTags: ['window'] },
      );
      if (hit && hit.entity.id === this.controllableEntity?.id) {
        hasLos = true;
        const targetAngle = Math.atan2(dirY, dirX);
        const diff = Math.atan2(
          Math.sin(targetAngle - this.turretAngle),
          Math.cos(targetAngle - this.turretAngle),
        );
        this.turretAngle += diff * Math.min(1, dt * 4.5);
      }
    }

    if (!hasLos) {
      this.turretAngle += dt * (this.sectorState.sirenActive ? 1.25 : 0.85);
      this.turretLockTimer = Math.max(0, this.turretLockTimer - dt * 2);
    } else if (this.turretFireCooldown <= 0) {
      if (this.turretLockTimer === 0) {
        engine.audio.playTone({
          frequency: 780,
          endFrequency: 960,
          duration: 0.14,
          type: 'sine',
          gain: 0.15,
        });
      }
      this.turretLockTimer += dt;
      if (this.turretLockTimer >= 0.45) {
        this.turretLockTimer = 0;
        this.turretFireCooldown = 0.55;
        const dx = Math.cos(this.turretAngle);
        const dy = Math.sin(this.turretAngle);
        this.tracerBeams.push({
          fromX: tt.position.x + dx * 26,
          fromY: tt.position.y + dy * 26,
          toX: playerPos.x,
          toY: playerPos.y,
          color: '#ff6f61',
          timer: 0.14,
          maxTimer: 0.14,
        });
        engine.audio.playTone({
          frequency: 460,
          endFrequency: 140,
          duration: 0.09,
          type: 'sawtooth',
          gain: 0.18,
        });
        this.applyPlayerHazardDamage(engine, 14, 'Охранная турель бункера');
      }
    }

    tt.rotation = this.turretAngle;
  }

  private renderTurretLaser(engine: Engine): void {
    const turret = engine.entities.getEntity('bunker_turret');
    if (!turret) return;
    const tt = turret.getComponent<TransformComponent>('Transform');
    if (!tt) return;

    if (
      !engine.camera.isRectVisible(
        tt.position.x - 360,
        tt.position.y - 360,
        tt.position.x + 360,
        tt.position.y + 360,
      )
    ) {
      return;
    }

    const dx = Math.cos(tt.rotation);
    const dy = Math.sin(tt.rotation);
    const origin = { x: tt.position.x + dx * 24, y: tt.position.y + dy * 24 };
    const hit = engine.physics.raycast(origin, { x: dx, y: dy }, 340, engine.entities, {
      excludeEntityId: turret.id,
      ignoreTags: ['window'],
    });
    const end = hit
      ? hit.point
      : { x: origin.x + dx * 340, y: origin.y + dy * 340 };

    const locked = this.turretLockTimer > 0;
    engine.renderer.drawLine({
      from: origin,
      to: end,
      color: locked ? 'rgba(255, 110, 96, 0.92)' : 'rgba(224, 99, 84, 0.6)',
      lineWidth: locked ? 2.4 : 1.5,
      dashed: locked ? undefined : [5, 3],
    });
    if (hit) {
      engine.renderer.drawCircle({
        x: hit.point.x,
        y: hit.point.y,
        radius: locked ? 5 : 3.5,
        fill: '#e06354',
      });
    }
  }

  private renderUnitRaycast(engine: Engine): void {
    if (!this.controllableEntity) return;
    const t = this.controllableEntity.getComponent<TransformComponent>('Transform');
    if (!t) return;

    const maxRange = 540;
    const dirX = Math.cos(t.rotation);
    const dirY = Math.sin(t.rotation);
    const origin = { x: t.position.x + dirX * 20, y: t.position.y + dirY * 20 };

    const hit = engine.physics.raycast(
      origin,
      { x: dirX, y: dirY },
      maxRange,
      engine.entities,
      { excludeEntityId: this.controllableEntity.id },
    );

    const endPoint = hit
      ? hit.point
      : { x: origin.x + dirX * maxRange, y: origin.y + dirY * maxRange };

    engine.renderer.drawLine({
      from: origin,
      to: endPoint,
      color: hit ? 'rgba(235, 176, 60, 0.72)' : 'rgba(94, 168, 123, 0.35)',
      lineWidth: 1.5,
      dashed: [6, 4],
    });

    if (hit) {
      engine.renderer.drawCircle({
        x: hit.point.x,
        y: hit.point.y,
        radius: 4.5,
        fill: '#ebb03c',
      });
      engine.renderer.drawLine({
        from: hit.point,
        to: {
          x: hit.point.x + hit.normal.x * 18,
          y: hit.point.y + hit.normal.y * 18,
        },
        color: '#5cb8db',
        lineWidth: 1.75,
      });
      engine.renderer.drawText({
        text: `${Math.round(hit.distance)}px [${hit.entity.name}]`,
        x: hit.point.x + 8,
        y: hit.point.y - 14,
        color: '#ebb03c',
        font: '10px "JetBrains Mono", monospace',
        align: 'left',
        baseline: 'bottom',
      });
    }
  }

  private pushTrailDecal(decal: TrailDecal): void {
    if (this.trailDecals.length >= 220) {
      this.trailDecals.shift();
    }
    this.trailDecals.push(decal);
  }

  private updateCamerasAndWatchtowers(engine: Engine, dt: number, playerPos: Vector2): void {
    const now = performance.now() * 0.001;
    const weatherMode = ACTIVE_ATMOSPHERE_PRESETS[this.sectorState.atmosphere].weatherMode;

    for (const cam of this.sectorState.cameras) {
      if (cam.destroyed || !cam.powered) {
        cam.spotting = false;
        continue;
      }
      if (cam.alertCooldown > 0) cam.alertCooldown = Math.max(0, cam.alertCooldown - dt);
      cam.angle = cam.baseAngle + Math.sin(now * cam.sweepSpeed) * cam.sweepAmplitude;

      const camEnt = engine.entities.getEntity(cam.id);
      const ct = camEnt?.getComponent<TransformComponent>('Transform');
      if (ct) ct.rotation = cam.angle;

      const dx = playerPos.x - cam.x;
      const dy = playerPos.y - cam.y;
      const dist = Math.hypot(dx, dy);
      let spotted = false;
      if (!this.operatorState.isDead && dist <= cam.range) {
        const angToPlayer = Math.atan2(dy, dx);
        const diff = Math.abs(Math.atan2(Math.sin(angToPlayer - cam.angle), Math.cos(angToPlayer - cam.angle)));
        if (diff <= cam.fovSpread * 0.5 && FogOfWarSystem.hasLineOfSight(cam.x, cam.y, playerPos.x, playerPos.y, this.cachedOccluders)) {
          spotted = true;
        }
      }
      cam.spotting = spotted;
      if (spotted && cam.alertCooldown <= 0) {
        cam.alertCooldown = 5.0;
        engine.audio.playAlarmBeep();
        this.enemySystem.emitNoise(playerPos.x, playerPos.y, 920, weatherMode);
        this.sectorState.setBanner(`ТРЕВОГА: Замечен камерой (${cam.name})!`, 3.4);
      }
    }

    for (const wt of this.sectorState.watchtowers) {
      if (!wt.powered) {
        wt.spotting = false;
        continue;
      }
      if (wt.alertCooldown > 0) wt.alertCooldown = Math.max(0, wt.alertCooldown - dt);
      wt.angle = wt.baseAngle + Math.sin(now * wt.sweepSpeed) * wt.sweepAmplitude;

      const dx = playerPos.x - wt.x;
      const dy = playerPos.y - wt.y;
      const dist = Math.hypot(dx, dy);
      let spotted = false;
      if (!this.operatorState.isDead && dist <= wt.range) {
        const angToPlayer = Math.atan2(dy, dx);
        const diff = Math.abs(Math.atan2(Math.sin(angToPlayer - wt.angle), Math.cos(angToPlayer - wt.angle)));
        if (diff <= wt.spread * 0.5 && FogOfWarSystem.hasLineOfSight(wt.x, wt.y, playerPos.x, playerPos.y, this.cachedOccluders)) {
          spotted = true;
        }
      }
      wt.spotting = spotted;
      if (spotted && wt.alertCooldown <= 0) {
        wt.alertCooldown = 5.5;
        engine.audio.playAlarmBeep();
        this.enemySystem.emitNoise(playerPos.x, playerPos.y, 1050, weatherMode);
        this.sectorState.setBanner('ТРЕВОГА: Прожектор вышки засёк оператора!', 3.6);
      }
    }
  }

  private renderCameraCones(engine: Engine): void {
    const ctx = engine.renderer.getContext();
    ctx.save();
    for (const cam of this.sectorState.cameras) {
      if (cam.destroyed || !cam.powered) continue;
      if (!engine.camera.isRectVisible(cam.x - cam.range, cam.y - cam.range, cam.x + cam.range, cam.y + cam.range)) {
        continue;
      }
      ctx.fillStyle = cam.spotting ? 'rgba(224, 99, 84, 0.2)' : 'rgba(235, 176, 60, 0.08)';
      ctx.strokeStyle = cam.spotting ? 'rgba(224, 99, 84, 0.55)' : 'rgba(235, 176, 60, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cam.x, cam.y);
      ctx.arc(cam.x, cam.y, cam.range, cam.angle - cam.fovSpread * 0.5, cam.angle + cam.fovSpread * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private updateProximityMines(engine: Engine, playerPos: Vector2): void {
    for (const mine of this.sectorState.mines) {
      if (mine.detonated) continue;
      if (Math.hypot(playerPos.x - mine.x, playerPos.y - mine.y) <= mine.triggerRadius) {
        this.detonateMine(engine, mine);
        continue;
      }
    }
  }

  private detonateMine(engine: Engine, mine: MineState): void {
    if (mine.detonated) return;
    mine.detonated = true;

    this.worldMap.addDecal({
      kind: 'scorch_crater',
      x: mine.x,
      y: mine.y,
      width: 58,
      height: 58,
      rotation: 0,
      alpha: 0.82,
    });

    engine.audio.playExplosion();
    engine.camera.addTrauma(0.55);
    this.enemySystem.emitNoise(
      mine.x,
      mine.y,
      1150,
      ACTIVE_ATMOSPHERE_PRESETS[this.sectorState.atmosphere].weatherMode,
    );
    engine.particles.emitBurst({
      x: mine.x,
      y: mine.y,
      count: 26,
      minSpeed: 70,
      maxSpeed: 280,
      minSize: 3,
      maxSize: 7,
      minLife: 0.28,
      maxLife: 0.68,
      color: '#e06354',
    });
    this.sectorState.setBanner('ДЕТОНАЦИЯ ПРОТИВОПЕХОТНОЙ МИНЫ!', 3.6);

    const blastR = 165;
    for (const enemy of this.enemySystem.enemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.x - mine.x, enemy.y - mine.y);
      if (dist < blastR) {
        const falloff = 1 - dist / blastR;
        this.enemySystem.applyHit(enemy.id, Math.round(92 * falloff), 1.4);
      }
    }

    const pt = this.controllableEntity?.getComponent<TransformComponent>('Transform');
    if (pt) {
      const dist = Math.hypot(pt.position.x - mine.x, pt.position.y - mine.y);
      if (dist < blastR) {
        const falloff = 1 - dist / blastR;
        this.applyPlayerHazardDamage(engine, Math.round(48 * falloff), 'Подрыв на мине');
      }
    }
  }

  private spawnControllableObject(engine: Engine): void {
    const unit = engine.entities.createEntity('Юнит-01', 'player_test_unit');
    unit
      .addTag('controllable')
      .addComponent(
        new TransformComponent(
          this.sectorState.playerSpawn.x,
          this.sectorState.playerSpawn.y,
        ),
      )
      .addComponent(
        new PhysicsBodyComponent({
          mass: 1.5,
          maxSpeed: 310,
          accelerationRate: 2250,
          linearDrag: 11,
          material: PhysicsMaterials.STANDARD,
        }),
      )
      .addComponent(
        new ColliderComponent({
          kind: 'circle',
          radius: 18,
        }),
      )
      .addComponent(
        new LightSourceComponent({
          radius: 260,
          color: 'rgba(235, 176, 60, 0.16)',
          intensity: 0.9,
        }),
      )
      .addComponent(new PlayerControlComponent());

    this.controllableEntity = unit;
    engine.debug.setSelectedEntityId(unit.id);
  }

  private cleanupEvents(): void {
    for (const unsub of this.unsubscribeCallbacks) {
      unsub();
    }
    this.unsubscribeCallbacks.length = 0;
  }
}
