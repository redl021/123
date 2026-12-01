import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ShootingRangeSim } from './ShootingRangeSim';

describe('ShootingRangeSim', () => {
  it('registers hits on 10m target, tracks DPS, and handles weapon attachments', () => {
    const sim = new ShootingRangeSim();
    sim.syncWeapon('carbine', {
      muzzle: 'suppressor',
      optic: 'reflex',
      grip: 'foregrip_vertical',
      tactical: 'flashlight',
      magazine: 'extended',
      stock: 'tactical_buffer',
    });

    const t10 = sim.targets[0];
    const res = sim.fireAtNormalized(t10.x, t10.y, () => 0.5);
    assert.equal(res.fired, true);
    assert.equal(res.hitTargetId, 't10');
    assert.ok(res.damageDealt > 0);
    assert.ok(sim.getLiveDps() > 0);
    assert.equal(sim.weaponSystem.getActiveInstance().heat > 0, true);
  });
});
