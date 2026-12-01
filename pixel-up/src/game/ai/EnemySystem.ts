import { FogOfWarSystem, OccluderRect } from '../../engine/graphics/FogOfWarSystem';
import { GridContainer, InventorySystem } from '../inventory/InventorySystem';

export type EnemyRole = 'scav' | 'raider';
export type EnemyAiState = 'patrol' | 'investigate' | 'combat' | 'dead';

export interface EnemyUnit {
  readonly id: string;
  readonly name: string;
  readonly role: EnemyRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  alive: boolean;
  aiState: EnemyAiState;
  patrolPoints: ReadonlyArray<{ x: number; y: number }>;
  patrolIndex: number;
  investigateX: number;
  investigateY: number;
  investigateTimer: number;
  lastKnownPlayerX: number;
  lastKnownPlayerY: number;
  alertTimer: number;
  fireCooldown: number;
  hitFlashTimer: number;
  gaitPhase: number;
  creditsDrop: number;
  lootContainer: GridContainer;
  looted: boolean;
}

export interface EnemyShotEvent {
  enemyId: string;
  enemyName: string;
  fromX: number;
  fromY: number;
  angle: number;
  damage: number;
  range: number;
  tracerColor: string;
}

export interface EnemyDamageResult {
  hit: boolean;
  killed: boolean;
  hpLost: number;
  armorLost: number;
  enemyName: string;
}

export interface EnemyHudSnapshot {
  aliveCount: number;
  totalCount: number;
  kills: number;
  alertedCount: number;
}

const ENEMY_SPAWNS: ReadonlyArray<{
  id: string;
  name: string;
  role: EnemyRole;
  patrol: ReadonlyArray<{ x: number; y: number }>;
}> = [
  {
    id: 'enemy_kpp_east',
    name: 'Часовой КПП',
    role: 'scav',
    patrol: [
      { x: -720, y: 400 },
      { x: -510, y: 630 },
    ],
  },
  {
    id: 'enemy_yard_west',
    name: 'Мародёр двора',
    role: 'scav',
    patrol: [
      { x: 110, y: 740 },
      { x: 430, y: 580 },
    ],
  },
  {
    id: 'enemy_yard_east',
    name: 'Боец «Заслона»',
    role: 'raider',
    patrol: [
      { x: 860, y: 660 },
      { x: 1180, y: 800 },
    ],
  },
  {
    id: 'enemy_admin_corridor',
    name: 'Патрульный АДМ',
    role: 'scav',
    patrol: [
      { x: -1160, y: -360 },
      { x: -780, y: -360 },
    ],
  },
  {
    id: 'enemy_admin_office',
    name: 'Охранник сейфа',
    role: 'raider',
    patrol: [
      { x: -740, y: -860 },
      { x: -1080, y: -820 },
    ],
  },
  {
    id: 'enemy_ice_south',
    name: 'Штурмовик склада',
    role: 'raider',
    patrol: [
      { x: 740, y: -620 },
      { x: 1120, y: -420 },
    ],
  },
  {
    id: 'enemy_ice_north',
    name: 'Дозорный льда',
    role: 'scav',
    patrol: [
      { x: 1200, y: -840 },
      { x: 840, y: -860 },
    ],
  },
  {
    id: 'enemy_bunker_guard',
    name: 'Страж Бункера',
    role: 'raider',
    patrol: [
      { x: -170, y: -60 },
      { x: 170, y: -60 },
    ],
  },
];

export class EnemySystem {
  public readonly enemies: EnemyUnit[] = [];
  public kills = 0;

  constructor(
    rng: () => number = Math.random,
    customSpawns?: ReadonlyArray<{
      id: string;
      name: string;
      role: EnemyRole;
      patrol: ReadonlyArray<{ x: number; y: number }>;
    }>,
  ) {
    this.spawnInitialPatrols(rng, customSpawns);
  }

  public spawnInitialPatrols(
    rng: () => number = Math.random,
    customSpawns?: ReadonlyArray<{
      id: string;
      name: string;
      role: EnemyRole;
      patrol: ReadonlyArray<{ x: number; y: number }>;
    }>,
  ): void {
    this.enemies.length = 0;
    this.kills = 0;
    const tempInv = new InventorySystem(false);
    const list = customSpawns ?? ENEMY_SPAWNS;

    for (const def of list) {
      const isRaider = def.role === 'raider';
      const lootContainer: GridContainer = {
        id: `corpse_${def.id}`,
        title: `Труп: ${def.name}`,
        cols: 4,
        rows: 4,
        items: [],
      };
      const drops = InventorySystem.rollLootItems(isRaider ? 'military' : 'scav', rng);
      for (const itemId of drops) {
        tempInv.addItem(lootContainer, itemId);
      }

      const start = def.patrol[0];
      this.enemies.push({
        id: def.id,
        name: def.name,
        role: def.role,
        x: start.x,
        y: start.y,
        vx: 0,
        vy: 0,
        rotation: 0,
        hp: isRaider ? 110 : 68,
        maxHp: isRaider ? 110 : 68,
        armor: isRaider ? 44 : 12,
        maxArmor: isRaider ? 44 : 12,
        alive: true,
        aiState: 'patrol',
        patrolPoints: def.patrol,
        patrolIndex: 1 % def.patrol.length,
        investigateX: start.x,
        investigateY: start.y,
        investigateTimer: 0,
        lastKnownPlayerX: start.x,
        lastKnownPlayerY: start.y,
        alertTimer: 0,
        fireCooldown: 0.4 + rng() * 0.4,
        hitFlashTimer: 0,
        gaitPhase: rng() * Math.PI * 2,
        creditsDrop: isRaider ? 140 : 65,
        lootContainer,
        looted: false,
      });
    }
  }

  /**
   * Emits a tactical noise ring that alerts enemies based on silencer & weather damping.
   */
  public emitNoise(
    x: number,
    y: number,
    baseRadius: number,
    weatherMode: 'clear' | 'rain' | 'storm' | 'fog' | 'dust' | 'snow',
  ): number {
    const weatherDamp =
      weatherMode === 'storm'
        ? 0.68
        : weatherMode === 'rain'
          ? 0.8
          : weatherMode === 'snow'
            ? 0.84
            : weatherMode === 'fog'
              ? 0.92
              : 1.0;
    const effectiveRadius = baseRadius * weatherDamp;
    let alerted = 0;

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.x - x, enemy.y - y);
      if (dist <= effectiveRadius) {
        enemy.investigateX = x;
        enemy.investigateY = y;
        enemy.investigateTimer = 8.5;
        if (enemy.aiState === 'patrol') {
          enemy.aiState = 'investigate';
        }
        enemy.alertTimer = Math.max(enemy.alertTimer, 6.0);
        alerted += 1;
      }
    }

    return alerted;
  }

  public applyHit(
    enemyId: string,
    rawDamage: number,
    armorPenMultiplier = 1.0,
    rng: () => number = Math.random,
  ): EnemyDamageResult {
    const enemy = this.enemies.find((e) => e.id === enemyId);
    if (!enemy || !enemy.alive || rawDamage <= 0) {
      return { hit: false, killed: false, hpLost: 0, armorLost: 0, enemyName: enemy?.name ?? '' };
    }

    let armorLost = 0;
    let hpLost = rawDamage;

    if (enemy.armor > 0) {
      const absorbRatio = Math.max(0.12, Math.min(0.75, 0.58 / Math.max(0.4, armorPenMultiplier)));
      const absorb = Math.min(enemy.armor, rawDamage * absorbRatio);
      armorLost = Math.round(absorb);
      enemy.armor = Math.max(0, enemy.armor - absorb);
      hpLost = Math.max(2, rawDamage - absorb * 0.85);
    }

    hpLost = Math.round(hpLost);
    enemy.hp = Math.max(0, enemy.hp - hpLost);
    enemy.hitFlashTimer = 0.1;

    // React to getting shot: turn toward attacker / enter combat
    enemy.aiState = 'combat';
    enemy.alertTimer = 9.0;

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.alive = false;
      enemy.aiState = 'dead';
      enemy.vx = 0;
      enemy.vy = 0;
      this.kills += 1;
      // Bonus small chance of extra watch/intel on kill
      if (rng() < 0.25) {
        const tempInv = new InventorySystem(false);
        tempInv.addItem(enemy.lootContainer, enemy.role === 'raider' ? 'ssd' : 'gold_watch');
      }
      return { hit: true, killed: true, hpLost, armorLost, enemyName: enemy.name };
    }

    return { hit: true, killed: false, hpLost, armorLost, enemyName: enemy.name };
  }

  public update(params: {
    dt: number;
    playerX: number;
    playerY: number;
    playerAlive: boolean;
    playerFlashlightOn: boolean;
    atmosphere: 'day' | 'night' | 'storm' | 'fog' | 'frost';
    occluders: readonly OccluderRect[];
    rng?: () => number;
  }): EnemyShotEvent[] {
    const { dt, playerX, playerY, playerAlive, playerFlashlightOn, atmosphere, occluders } = params;
    const rng = params.rng ?? Math.random;
    const shots: EnemyShotEvent[] = [];

    const baseVisionRange =
      atmosphere === 'night' || atmosphere === 'storm'
        ? playerFlashlightOn
          ? 470
          : 310
        : atmosphere === 'fog' || atmosphere === 'frost'
          ? 360
          : 510;

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      }
      if (enemy.fireCooldown > 0) {
        enemy.fireCooldown = Math.max(0, enemy.fireCooldown - dt);
      }
      if (enemy.alertTimer > 0) {
        enemy.alertTimer = Math.max(0, enemy.alertTimer - dt);
      }

      const toPx = playerX - enemy.x;
      const toPy = playerY - enemy.y;
      const distToPlayer = Math.hypot(toPx, toPy);
      const angleToPlayer = Math.atan2(toPy, toPx);

      let seesPlayer = false;
      if (playerAlive && distToPlayer <= baseVisionRange) {
        const angleDiff = Math.abs(
          Math.atan2(Math.sin(angleToPlayer - enemy.rotation), Math.cos(angleToPlayer - enemy.rotation)),
        );
        const inCone = angleDiff <= 1.05 || distToPlayer <= 105 || enemy.aiState === 'combat';
        if (inCone) {
          seesPlayer = FogOfWarSystem.hasLineOfSight(
            enemy.x,
            enemy.y,
            playerX,
            playerY,
            occluders,
          );
        }
      }

      if (seesPlayer) {
        enemy.aiState = 'combat';
        enemy.lastKnownPlayerX = playerX;
        enemy.lastKnownPlayerY = playerY;
        enemy.alertTimer = 7.5;
      } else if (enemy.aiState === 'combat' && enemy.alertTimer <= 0) {
        enemy.aiState = 'investigate';
        enemy.investigateX = enemy.lastKnownPlayerX;
        enemy.investigateY = enemy.lastKnownPlayerY;
        enemy.investigateTimer = 5.0;
      }

      let moveSpeed = enemy.role === 'raider' ? 112 : 92;
      let targetX = enemy.x;
      let targetY = enemy.y;
      let shouldMove = false;

      if (enemy.aiState === 'combat') {
        enemy.rotation = this.rotateToward(enemy.rotation, angleToPlayer, dt * 7.5);
        if (seesPlayer) {
          // Strafe / advance if far, hold range around ~220px
          if (distToPlayer > 235) {
            targetX = playerX;
            targetY = playerY;
            shouldMove = true;
            moveSpeed *= 1.15;
          }
          if (enemy.fireCooldown <= 0 && distToPlayer <= baseVisionRange + 40) {
            const isRaider = enemy.role === 'raider';
            enemy.fireCooldown = isRaider ? 0.42 + rng() * 0.25 : 0.68 + rng() * 0.35;
            const spread = isRaider ? 0.095 : 0.14;
            const shotAngle = angleToPlayer + (rng() - 0.5) * 2 * spread;
            shots.push({
              enemyId: enemy.id,
              enemyName: enemy.name,
              fromX: enemy.x + Math.cos(enemy.rotation) * 20,
              fromY: enemy.y + Math.sin(enemy.rotation) * 20,
              angle: shotAngle,
              damage: isRaider ? 15 : 11,
              range: 560,
              tracerColor: isRaider ? '#e06354' : '#ebb03c',
            });
          }
        } else {
          // Move toward last known player spot
          targetX = enemy.lastKnownPlayerX;
          targetY = enemy.lastKnownPlayerY;
          if (Math.hypot(targetX - enemy.x, targetY - enemy.y) > 24) {
            shouldMove = true;
          }
        }
      } else if (enemy.aiState === 'investigate') {
        enemy.investigateTimer -= dt;
        targetX = enemy.investigateX;
        targetY = enemy.investigateY;
        const d = Math.hypot(targetX - enemy.x, targetY - enemy.y);
        if (d > 26) {
          shouldMove = true;
          const lookAngle = Math.atan2(targetY - enemy.y, targetX - enemy.x);
          enemy.rotation = this.rotateToward(enemy.rotation, lookAngle, dt * 4.5);
        } else {
          // Scan around suspicious point
          enemy.rotation += dt * 1.4;
        }
        if (enemy.investigateTimer <= 0) {
          enemy.aiState = 'patrol';
        }
      } else {
        // Patrol
        const wp = enemy.patrolPoints[enemy.patrolIndex];
        targetX = wp.x;
        targetY = wp.y;
        const d = Math.hypot(targetX - enemy.x, targetY - enemy.y);
        if (d < 16) {
          enemy.patrolIndex = (enemy.patrolIndex + 1) % enemy.patrolPoints.length;
        } else {
          shouldMove = true;
          const lookAngle = Math.atan2(targetY - enemy.y, targetX - enemy.x);
          enemy.rotation = this.rotateToward(enemy.rotation, lookAngle, dt * 4.0);
        }
      }

      if (shouldMove) {
        const dx = targetX - enemy.x;
        const dy = targetY - enemy.y;
        const len = Math.hypot(dx, dy);
        if (len > 1e-3) {
          enemy.vx = (dx / len) * moveSpeed;
          enemy.vy = (dy / len) * moveSpeed;
          enemy.x += enemy.vx * dt;
          enemy.y += enemy.vy * dt;
          enemy.gaitPhase += dt * (moveSpeed * 0.085);
          this.resolveEnemyCollisions(enemy, occluders);
        }
      } else {
        enemy.vx = 0;
        enemy.vy = 0;
      }
    }

    return shots;
  }

  public getNearestDeadEnemy(x: number, y: number, maxDist = 72): EnemyUnit | null {
    let best: EnemyUnit | null = null;
    let bestDist = maxDist;
    for (const enemy of this.enemies) {
      if (enemy.alive) continue;
      const d = Math.hypot(enemy.x - x, enemy.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  public raycastEnemyHit(
    originX: number,
    originY: number,
    dirX: number,
    dirY: number,
    maxDist: number,
  ): { enemy: EnemyUnit; distance: number; hitX: number; hitY: number } | null {
    let bestEnemy: EnemyUnit | null = null;
    let bestDist = maxDist;
    const radius = 18;

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const ocx = originX - enemy.x;
      const ocy = originY - enemy.y;
      const b = ocx * dirX + ocy * dirY;
      const c = ocx * ocx + ocy * ocy - radius * radius;
      const disc = b * b - c;
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t >= 0 && t < bestDist) {
        bestDist = t;
        bestEnemy = enemy;
      }
    }

    if (!bestEnemy) return null;
    return {
      enemy: bestEnemy,
      distance: bestDist,
      hitX: originX + dirX * bestDist,
      hitY: originY + dirY * bestDist,
    };
  }

  public getHudSnapshot(): EnemyHudSnapshot {
    let aliveCount = 0;
    let alertedCount = 0;
    for (const e of this.enemies) {
      if (e.alive) {
        aliveCount += 1;
        if (e.aiState !== 'patrol') alertedCount += 1;
      }
    }
    return {
      aliveCount,
      totalCount: this.enemies.length,
      kills: this.kills,
      alertedCount,
    };
  }

  private resolveEnemyCollisions(enemy: EnemyUnit, occluders: readonly OccluderRect[]): void {
    const r = 17;
    for (let i = 0; i < occluders.length; i++) {
      const o = occluders[i];
      const closestX = Math.max(o.minX, Math.min(enemy.x, o.maxX));
      const closestY = Math.max(o.minY, Math.min(enemy.y, o.maxY));
      const dx = enemy.x - closestX;
      const dy = enemy.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < r * r && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = r - dist;
        enemy.x += (dx / dist) * push;
        enemy.y += (dy / dist) * push;
      }
    }
  }

  private rotateToward(current: number, target: number, maxStep: number): number {
    const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
    if (Math.abs(diff) <= maxStep) return target;
    return current + Math.sign(diff) * maxStep;
  }
}
