import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineEventMap, EventSystem } from '../core/EventSystem';
import {
  ColliderComponent,
  PhysicsBodyComponent,
  PhysicsMaterials,
  SurfaceZoneComponent,
  TransformComponent,
} from '../ecs/Component';
import { EntityManager } from '../ecs/EntityManager';
import { PhysicsEngine } from './PhysicsEngine';

test('PhysicsEngine resolves Circle vs Static AABB without pass-through', () => {
  const events = new EventSystem<EngineEventMap>();
  const entities = new EntityManager(events);
  const physics = new PhysicsEngine(events);

  const wall = entities.createEntity('Wall');
  wall
    .addComponent(new TransformComponent(50, 0))
    .addComponent(new PhysicsBodyComponent({ isStatic: true }))
    .addComponent(new ColliderComponent({ kind: 'aabb', halfWidth: 20, halfHeight: 50 }));

  const mover = entities.createEntity('Mover');
  const mt = new TransformComponent(15, 0);
  const mb = new PhysicsBodyComponent({ mass: 1, linearDrag: 0 });
  mb.velocity.set(200, 0);
  mover
    .addComponent(mt)
    .addComponent(mb)
    .addComponent(new ColliderComponent({ kind: 'circle', radius: 15 }));

  physics.step(entities, 0.1);

  // Wall left edge is at x=30, so circle center (radius 15) must stay <= 15
  assert.ok(mt.position.x <= 15.1);
  assert.ok(physics.getLastCollisionCount() >= 1);
});

test('PhysicsEngine pushes dynamic AABB crate with impulse', () => {
  const events = new EventSystem<EngineEventMap>();
  const entities = new EntityManager(events);
  const physics = new PhysicsEngine(events);

  const pusher = entities.createEntity('Pusher');
  const pb = new PhysicsBodyComponent({ mass: 2, linearDrag: 0 });
  pb.velocity.set(180, 0);
  pusher
    .addComponent(new TransformComponent(0, 0))
    .addComponent(pb)
    .addComponent(new ColliderComponent({ kind: 'circle', radius: 20 }));

  const crate = entities.createEntity('Crate');
  const ct = new TransformComponent(35, 0);
  const cb = new PhysicsBodyComponent({ mass: 2, linearDrag: 0 });
  crate
    .addComponent(ct)
    .addComponent(cb)
    .addComponent(new ColliderComponent({ kind: 'aabb', halfWidth: 20, halfHeight: 20 }));

  physics.step(entities, 0.05);

  assert.ok(cb.velocity.x > 0, 'Crate should gain positive X velocity from impulse');
  assert.ok(ct.position.x > 35, 'Crate should be pushed to the right');
});

test('PhysicsEngine emits trigger-enter and trigger-exit events cleanly', () => {
  const events = new EventSystem<EngineEventMap>();
  const entities = new EntityManager(events);
  const physics = new PhysicsEngine(events);

  let entered = 0;
  let exited = 0;
  events.on('physics:trigger-enter', () => {
    entered += 1;
  });
  events.on('physics:trigger-exit', () => {
    exited += 1;
  });

  const pad = entities.createEntity('Pad', 'pad_1');
  pad
    .addComponent(new TransformComponent(0, 0))
    .addComponent(new ColliderComponent({ kind: 'aabb', halfWidth: 30, halfHeight: 30, isTrigger: true }));

  const actor = entities.createEntity('Actor', 'actor_1');
  const at = new TransformComponent(0, 0);
  actor
    .addComponent(at)
    .addComponent(new PhysicsBodyComponent({ mass: 1 }))
    .addComponent(new ColliderComponent({ kind: 'circle', radius: 10 }));

  physics.step(entities, 1 / 60);
  assert.equal(entered, 1);
  assert.equal(exited, 0);

  at.position.set(200, 0);
  physics.step(entities, 1 / 60);
  assert.equal(exited, 1);
});

test('PhysicsEngine applies surface material drag (Ice vs Mud)', () => {
  const events = new EventSystem<EngineEventMap>();
  const entities = new EntityManager(events);
  const physics = new PhysicsEngine(events);

  const iceZone = entities.createEntity('Ice');
  iceZone
    .addComponent(new TransformComponent(0, 0))
    .addComponent(
      new SurfaceZoneComponent({
        halfWidth: 100,
        halfHeight: 100,
        material: PhysicsMaterials.ICE,
        label: 'ICE',
        tint: '',
        borderColor: '',
      }),
    );

  const mudZone = entities.createEntity('Mud');
  mudZone
    .addComponent(new TransformComponent(500, 0))
    .addComponent(
      new SurfaceZoneComponent({
        halfWidth: 100,
        halfHeight: 100,
        material: PhysicsMaterials.MUD,
        label: 'MUD',
        tint: '',
        borderColor: '',
      }),
    );

  const iceBody = new PhysicsBodyComponent({ mass: 1 });
  iceBody.velocity.set(200, 0);
  entities
    .createEntity('IceWalker')
    .addComponent(new TransformComponent(0, 0))
    .addComponent(iceBody);

  const mudBody = new PhysicsBodyComponent({ mass: 1 });
  mudBody.velocity.set(200, 0);
  entities
    .createEntity('MudWalker')
    .addComponent(new TransformComponent(500, 0))
    .addComponent(mudBody);

  physics.step(entities, 0.1);
  assert.ok(iceBody.velocity.x > mudBody.velocity.x, 'Ice surface should retain more momentum than Mud');
});

test('PhysicsEngine raycast hits closest AABB or Circle and respects triggers and exclusions', () => {
  const events = new EventSystem<EngineEventMap>();
  const entities = new EntityManager(events);
  const physics = new PhysicsEngine(events);

  const player = entities.createEntity('Player', 'player_1');
  player
    .addComponent(new TransformComponent(0, 0))
    .addComponent(new ColliderComponent({ kind: 'circle', radius: 16 }));

  const sensor = entities.createEntity('Sensor', 'sensor_1');
  sensor
    .addComponent(new TransformComponent(60, 0))
    .addComponent(new ColliderComponent({ kind: 'aabb', halfWidth: 15, halfHeight: 15, isTrigger: true }));

  const wall = entities.createEntity('Wall', 'wall_1');
  wall
    .addComponent(new TransformComponent(140, 0))
    .addComponent(new ColliderComponent({ kind: 'aabb', halfWidth: 20, halfHeight: 40 }));

  const orb = entities.createEntity('Orb', 'orb_1');
  orb
    .addComponent(new TransformComponent(0, 100))
    .addComponent(new ColliderComponent({ kind: 'circle', radius: 20 }));

  // Should ignore player (excluded) and sensor (trigger), hitting wall left edge at x=120
  const hitWall = physics.raycast(
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    300,
    entities,
    { excludeEntityId: 'player_1' },
  );
  assert.ok(hitWall);
  assert.equal(hitWall.entity.id, 'wall_1');
  assert.ok(Math.abs(hitWall.distance - 120) < 1e-4);
  assert.equal(hitWall.normal.x, -1);
  assert.equal(hitWall.normal.y, 0);

  // Including triggers should hit sensor at x=45
  const hitTrigger = physics.raycast(
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    300,
    entities,
    { excludeEntityId: 'player_1', includeTriggers: true },
  );
  assert.ok(hitTrigger);
  assert.equal(hitTrigger.entity.id, 'sensor_1');
  assert.ok(Math.abs(hitTrigger.distance - 45) < 1e-4);

  // Ray downward should hit circle orb top at y=80
  const hitOrb = physics.raycast(
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    200,
    entities,
    { excludeEntityId: 'player_1' },
  );
  assert.ok(hitOrb);
  assert.equal(hitOrb.entity.id, 'orb_1');
  assert.ok(Math.abs(hitOrb.distance - 80) < 1e-4);
  assert.ok(hitOrb.normal.y < -0.99);
});
