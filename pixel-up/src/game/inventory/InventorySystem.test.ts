import test from 'node:test';
import assert from 'node:assert/strict';
import { InventorySystem } from './InventorySystem';

test('InventorySystem enforces Tarkov grid bounds, item rotation, and rig reload bonus', () => {
  const inv = new InventorySystem(false);
  assert.equal(inv.getRigReloadSpeedMultiplier(), 1.0);

  // Add 1x2 splint to 4x2 rig
  const splint = inv.addItem(inv.rig, 'splint');
  assert.ok(splint);
  assert.equal(splint.x, 0);
  assert.equal(splint.y, 0);

  // Adding ammo to rig grants reload speed multiplier
  const ammo = inv.addItem(inv.rig, 'ammo_pack');
  assert.ok(ammo);
  assert.ok(inv.getRigReloadSpeedMultiplier() > 1.15);

  // Move splint to backpack and rotate from 1x2 to 2x1
  const moved = inv.moveItem(inv.rig, inv.backpack, splint.instanceId, 2, 1, false);
  assert.equal(moved, true);
  assert.equal(inv.rotateItem(inv.backpack, splint.instanceId), true);
  const movedItem = inv.backpack.items.find((i) => i.instanceId === splint.instanceId)!;
  assert.equal(movedItem.rotated, true);

  // Placing 2x2 fuel_condenser overlapping rotated 2x1 splint at (2,1) fails
  assert.equal(InventorySystem.canPlace(inv.backpack, 'fuel_condenser', 2, 0, false), false);
  // Placing at (0,0) succeeds
  assert.equal(InventorySystem.canPlace(inv.backpack, 'fuel_condenser', 0, 0, false), true);
});
