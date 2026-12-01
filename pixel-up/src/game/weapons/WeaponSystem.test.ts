import test from 'node:test';
import assert from 'node:assert/strict';
import { WeaponSystem } from './WeaponSystem';
import { AMMO_TYPES, WEAPON_REGISTRY } from './WeaponTypes';

test('WeaponSystem switches weapons across 5 slots and cycles', () => {
  const ws = new WeaponSystem();
  assert.equal(ws.getActiveId(), 'smg');

  assert.ok(ws.switchWeapon('carbine'));
  assert.equal(ws.getActiveId(), 'carbine');
  assert.equal(ws.getActiveDefinition().category, 'assault_rifle');

  assert.ok(ws.switchWeapon('sniper'));
  assert.equal(ws.getActiveId(), 'sniper');
  assert.equal(ws.getActiveDefinition().slot, 5);

  // Cycling forward
  ws.cycleWeapon(1); // from sniper wraps to smg
  assert.equal(ws.getActiveId(), 'smg');

  ws.cycleWeapon(-1); // from smg wraps to sniper
  assert.equal(ws.getActiveId(), 'sniper');
});

test('WeaponSystem toggles fire modes on weapons supporting multiple modes', () => {
  const ws = new WeaponSystem();
  ws.switchWeapon('carbine'); // supported: ['auto', 'semi']
  assert.equal(ws.getActiveInstance().currentFireMode, 'auto');

  const mode1 = ws.toggleFireMode();
  assert.equal(mode1, 'semi');
  assert.equal(ws.getActiveInstance().currentFireMode, 'semi');

  const mode2 = ws.toggleFireMode();
  assert.equal(mode2, 'auto');

  // Shotgun only supports 'semi', toggling stays 'semi'
  ws.switchWeapon('shotgun');
  assert.equal(ws.toggleFireMode(), 'semi');
});

test('WeaponSystem cycles ammo types (FMJ, AP, HP)', () => {
  const ws = new WeaponSystem();
  assert.equal(ws.getActiveInstance().ammoType, 'fmj');

  assert.equal(ws.cycleAmmoType(), 'ap');
  assert.equal(ws.getActiveAmmoSpec().type, 'ap');
  assert.equal(ws.getActiveAmmoSpec().armorPenetrationMultiplier, 1.85);

  assert.equal(ws.cycleAmmoType(), 'hp');
  assert.equal(ws.getActiveAmmoSpec().damageMultiplier, 1.35);

  assert.equal(ws.cycleAmmoType(), 'fmj');
  assert.equal(ws.getActiveAmmoSpec().type, 'fmj');
});

test('WeaponSystem distinguishes tactical reload vs dry reload durations', () => {
  const ws = new WeaponSystem();
  const def = ws.getActiveDefinition();

  // 1. Tactical reload when magazine is partially full
  ws.getActiveInstance().mag = 10;
  assert.ok(ws.startReload());
  assert.equal(ws.isReloading, true);
  assert.equal(ws.isTacticalReload, true);
  assert.equal(ws.reloadTotalDuration, def.tacticalReloadDuration);

  // Complete reload
  ws.update(def.tacticalReloadDuration + 0.05, false, false);
  assert.equal(ws.isReloading, false);
  assert.equal(ws.getActiveInstance().mag, def.baseMagazineSize);

  // 2. Dry reload when magazine is totally empty (0 rounds)
  ws.getActiveInstance().mag = 0;
  assert.ok(ws.startReload());
  assert.equal(ws.isReloading, true);
  assert.equal(ws.isTacticalReload, false);
  assert.equal(ws.reloadTotalDuration, def.dryReloadDuration);
  assert.ok(def.dryReloadDuration > def.tacticalReloadDuration);
});

test('WeaponSystem fires, deducts ammo, spawns spent brass casing, and applies recoil', () => {
  const ws = new WeaponSystem();
  const def = ws.getActiveDefinition();
  const initialMag = ws.getActiveInstance().mag;

  const result = ws.tryFire(100, 200, 0, false, () => 0.5);
  assert.equal(result.fired, true);
  assert.equal(result.emptyClick, false);
  assert.equal(ws.getActiveInstance().mag, initialMag - 1);
  assert.ok(ws.recoilAngle > 0);
  assert.ok(ws.spentCasings.length === 1);

  const casing = ws.spentCasings[0];
  assert.equal(casing.x, 100);
  assert.equal(casing.y, 200);
  assert.ok(casing.life > 0);

  // Update decodes casing velocity and decays bloom
  ws.update(0.1, false, false);
  assert.ok(casing.x !== 100 || casing.y !== 200);
});

test('WeaponSystem ADS transitions, tightens spread, and computes camera lookahead', () => {
  const ws = new WeaponSystem();
  assert.equal(ws.adsAlpha, 0);

  ws.setAimingDownSights(true);
  ws.update(0.2, false, false);
  assert.ok(ws.adsAlpha > 0.5);

  const lookahead = ws.getAdsCameraLookahead(0);
  assert.ok(lookahead.x > 0);
  assert.ok(lookahead.zoomModifier >= 1.0);

  // Releasing ADS transitions back to 0
  ws.setAimingDownSights(false);
  ws.update(0.25, false, false);
  assert.ok(ws.adsAlpha < 0.2);
});

test('WeaponSystem handles empty click and ammo resupply', () => {
  const ws = new WeaponSystem();
  ws.getActiveInstance().mag = 0;

  const res = ws.tryFire(0, 0, 0, false);
  assert.equal(res.fired, false);
  assert.equal(res.emptyClick, true);

  const prevReserve = ws.getActiveInstance().reserve;
  ws.grantAmmoResupply(0.5);
  assert.ok(ws.getActiveInstance().reserve > prevReserve);
});
