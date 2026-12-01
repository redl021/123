import test from 'node:test';
import assert from 'node:assert/strict';
import { generateProceduralSectorLayout } from './ProceduralSectorGenerator';
import { Sector04State } from './Sector04State';

test('ProceduralSectorGenerator produces deterministic layouts for equal seeds and varies across different seeds', () => {
  const a1 = generateProceduralSectorLayout(133701, 'storm');
  const a2 = generateProceduralSectorLayout(133701, 'storm');
  const b = generateProceduralSectorLayout(884215, 'frost');

  assert.equal(a1.seed, a2.seed);
  assert.deepEqual(a1.zones, a2.zones);
  assert.deepEqual(a1.playerSpawn, a2.playerSpawn);
  assert.deepEqual(a1.extractions, a2.extractions);

  const zonesA = a1.zones.map((z) => `${z.id}:${z.minX},${z.minY}`).join('|');
  const zonesB = b.zones.map((z) => `${z.id}:${z.minX},${z.minY}`).join('|');
  const spawnDiff =
    a1.playerSpawn.x !== b.playerSpawn.x || a1.playerSpawn.y !== b.playerSpawn.y;
  assert.ok(zonesA !== zonesB || spawnDiff, 'Different seeds must permute modules or spawns');
});

test('ProceduralSectorGenerator places all POIs, safes, keycards, tunnels, mines, cameras, watchtower, destructibles, cars, and dynamic extractions', () => {
  const plan = generateProceduralSectorLayout(424242, 'day');

  assert.equal(plan.zones.length, 5);
  assert.equal(plan.safes.length, 2);
  assert.ok(plan.safes.some((s) => s.grantsKeycard === 'blue'));
  assert.ok(plan.safes.some((s) => s.grantsKeycard === 'red'));

  const armoryDoor = plan.doors.find((d) => d.requiredKeycard === 'blue');
  assert.ok(armoryDoor, 'Armory door gated by Blue keycard must exist');

  assert.equal(plan.tunnels.length, 4, 'Two diagonal collector tunnel pairs (4 hatches)');
  assert.ok(plan.mines.length >= 3, 'Checkpoint proximity mines must exist');
  assert.ok(plan.destructibles.length >= 4, 'Destructible crates and partitions must exist');
  assert.ok(plan.cameras.length >= 2, 'Security cameras must exist');
  assert.ok(plan.watchtowers.length >= 1, 'Sniper watchtower with spotlight must exist');
  assert.ok(
    plan.lootContainers.some((c) => c.visualKind === 'trunk'),
    'Abandoned vehicles must expose searchable car trunks',
  );

  const extractKinds = new Set(plan.extractions.map((e) => e.visualKind));
  assert.ok(extractKinds.has('smoke'));
  assert.ok(extractKinds.has('boat'));
  assert.ok(extractKinds.has('heli'));
});

test('Player procedural spawn has safe open clearance from obstacles, mines, and enemy patrols across multiple seeds', () => {
  const seeds = [10101, 20202, 30303, 40404, 50505];
  for (const seed of seeds) {
    const plan = generateProceduralSectorLayout(seed, 'night');
    const sx = plan.playerSpawn.x;
    const sy = plan.playerSpawn.y;

    for (const obs of plan.obstacles) {
      if (obs.kind === 'window') continue;
      const halfW = obs.radius ?? obs.w * 0.5;
      const halfH = obs.radius ?? obs.h * 0.5;
      const overlapX = Math.abs(sx - obs.x) < halfW + 28;
      const overlapY = Math.abs(sy - obs.y) < halfH + 28;
      assert.equal(
        overlapX && overlapY,
        false,
        `Spawn (${sx},${sy}) overlapped obstacle ${obs.name} on seed ${seed}`,
      );
    }

    for (const mine of plan.mines) {
      assert.ok(
        Math.hypot(sx - mine.x, sy - mine.y) > mine.triggerRadius + 60,
        `Spawn too close to mine on seed ${seed}`,
      );
    }

    for (const patrol of plan.enemySpawns) {
      const origin = patrol.patrol[0];
      const dist = Math.hypot(sx - origin.x, sy - origin.y);
      assert.ok(
        dist >= 360,
        `Enemy ${patrol.name} spawned too close (${dist.toFixed(0)}px) on seed ${seed}`,
      );
    }
  }
});

test('Sector04State procedural interactions enforce tiered keycards, collector teleport, destructible destruction, and breaker power cutoff', () => {
  const state = Sector04State.createProcedural('storm', 771199);

  // Blue keycard gates Armory door
  const armoryDoor = state.doors.find((d) => d.requiredKeycard === 'blue')!;
  assert.ok(armoryDoor);
  const deniedArmory = state.interact(armoryDoor.x, armoryDoor.y);
  assert.equal(deniedArmory.performed, false);

  const blueSafe = state.safes.find((s) => s.grantsKeycard === 'blue')!;
  const blueLoot = state.interact(blueSafe.x, blueSafe.y);
  assert.equal(blueLoot.performed, true);
  assert.equal(state.keycards.has('blue'), true);

  const openArmory = state.interact(armoryDoor.x, armoryDoor.y);
  assert.equal(openArmory.performed, true);
  assert.equal(armoryDoor.unlocked, true);

  // Red keycard gates Central Bunker door
  const redSafe = state.safes.find((s) => s.grantsKeycard === 'red')!;
  state.interact(redSafe.x, redSafe.y);
  assert.equal(state.keycards.has('red'), true);

  const bunkerRes = state.interact(
    state.bunkerDoorPos.x,
    state.bunkerDoorPos.y + (state.bunkerDoorPos.y > 0 ? 32 : -32),
  );
  assert.equal(bunkerRes.performed, true);
  assert.equal(state.bunkerUnlocked, true);
  assert.equal(state.sirenActive, true);

  // Collector tunnel teleport
  const hatch = state.tunnels[0];
  const hatchRes = state.interact(hatch.x, hatch.y);
  assert.equal(hatchRes.performed, true);
  assert.equal(hatchRes.kind, 'tunnel');
  assert.deepEqual(hatchRes.teleportTo, { x: hatch.targetX, y: hatch.targetY });

  // Destructible damage
  const crate = state.destructibles[0];
  const dmgRes = state.damageDestructible(crate.id, crate.maxHp + 10);
  assert.equal(dmgRes.destroyed, true);
  assert.equal(crate.destroyed, true);

  // Breaker panel cuts off linked cameras & watchtowers
  const camSwitch = state.lightSwitches.find(
    (sw) => (sw.targetCameraIds?.length ?? 0) > 0 || (sw.targetWatchtowerIds?.length ?? 0) > 0,
  );
  assert.ok(camSwitch, 'Sector should have at least one breaker controlling cameras/watchtower');
  const prevState = camSwitch.isOn;
  state.interact(camSwitch.x, camSwitch.y);
  assert.equal(camSwitch.isOn, !prevState);
});

test('WeatherDirector smoothly transitions mid-raid weather, computes crosswind ballistic deflection, and toggles ice/puddles', () => {
  const state = Sector04State.createProcedural('random', 990011);

  // Deflection scales with shot range and can be non-zero
  const defClose = Math.abs(state.getWindDeflectionRad(0, 100));
  const defFar = Math.abs(state.getWindDeflectionRad(0, 800));
  assert.ok(defFar >= defClose);

  // Force transition to frost and advance smoothly
  state.weatherDirector.transitionCooldown = 0.05;
  const step1 = state.updateWeatherDirector(0.1, () => 0.99);
  assert.equal(step1.weatherShifted, false);
  assert.ok(state.weatherDirector.blend < 1);

  // Complete 14s transition blend
  let shifted = false;
  for (let i = 0; i < 30; i++) {
    const res = state.updateWeatherDirector(0.6, () => 0.99);
    if (res.weatherShifted) shifted = true;
  }
  assert.equal(shifted, true);
  assert.equal(state.weatherDirector.blend, 1);

  if (state.atmosphere === 'frost') {
    assert.equal(state.weatherDirector.icingActive, true);
    assert.equal(state.weatherDirector.puddlesActive, false);
  }
});
