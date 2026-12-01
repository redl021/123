import test from 'node:test';
import assert from 'node:assert/strict';
import { OperatorState } from './OperatorState';

test('OperatorState sprint drains stamina, triggers exhaustion, and regenerates after delay', () => {
  const op = new OperatorState();
  assert.equal(op.stamina, 100);
  assert.equal(op.getMoveSpeed(), 285);

  // Sprint for 2.5 seconds -> drains 60 stamina, active sprint speed
  for (let i = 0; i < 25; i++) {
    op.update(0.1, true, true);
  }
  assert.equal(op.isSprinting, true);
  assert.equal(op.getMoveSpeed(), 425);
  assert.equal(Math.round(op.stamina), 40);

  // Keep sprinting until exhausted
  for (let i = 0; i < 20; i++) {
    op.update(0.1, true, true);
  }
  assert.equal(op.stamina, 0);
  assert.equal(op.isExhausted, true);
  assert.equal(op.isSprinting, false);

  // Stop sprinting and recover past delay (0.5s) + threshold (22)
  for (let i = 0; i < 16; i++) {
    op.update(0.1, false, false);
  }
  assert.equal(op.isExhausted, false);
  assert.ok(op.stamina >= 22);
});

test('OperatorState tactical dash grants i-frames, costs stamina, and respects cooldown', () => {
  const op = new OperatorState();
  const started = op.tryDash(1, 0);
  assert.equal(started, true);
  assert.equal(op.stamina, 72);
  assert.ok(op.dashInvulnTimer > 0);

  // Damage blocked during dash i-frames
  const blocked = op.applyDamage(30, 'Турель');
  assert.equal(blocked.applied, false);
  assert.equal(op.hp, 100);

  // Second dash immediately fails on cooldown
  assert.equal(op.tryDash(0, 1), false);

  // Wait out dash i-frames + cooldown
  for (let i = 0; i < 13; i++) {
    op.update(0.1, false, false);
  }
  assert.equal(op.dashInvulnTimer, 0);
  assert.equal(op.dashCooldown, 0);
  assert.equal(op.tryDash(0, 1), true);
});

test('OperatorState armor absorbs 65% damage before reaching HP and triggers Game Over at 0 HP', () => {
  const op = new OperatorState();
  const hit1 = op.applyDamage(40, 'Взрыв бочки');
  assert.equal(hit1.applied, true);
  assert.equal(Math.round(op.armor), 24);
  assert.equal(Math.round(op.hp), 86);
  assert.equal(op.isDead, false);

  // Use medkit (+45 HP capped at 100)
  const heal = op.useMedkit();
  assert.equal(heal.used, true);
  assert.equal(op.hp, 100);
  assert.equal(op.medkits, 1);

  // Fatal blow depletes armor and drops HP to 0
  const lethal = op.applyDamage(150, 'Лазерная турель');
  assert.equal(lethal.killed, true);
  assert.equal(op.hp, 0);
  assert.equal(op.isDead, true);
  assert.equal(op.deathCause, 'Лазерная турель');
});

test('OperatorState switches between weapons, fires pellets, ADS, and reloads magazine', () => {
  const op = new OperatorState();
  assert.equal(op.activeWeaponId, 'smg');

  // Fire SMG once (mag: 28 -> 27)
  const smgShot = op.tryFire(0, () => 0.5);
  assert.equal(smgShot.fired, true);
  assert.equal(smgShot.rayAngles.length, 1);
  assert.equal(op.weapons.smg.mag, 27);

  // Reload SMG back to 28
  assert.equal(op.startReload(), true);
  assert.equal(op.isReloading, true);
  assert.equal(op.tryFire(0).fired, false);

  for (let i = 0; i < 15; i++) {
    op.update(0.1, false, false);
  }
  assert.equal(op.isReloading, false);
  assert.equal(op.weapons.smg.mag, 28);

  // Switch to Shotgun (6 pellets)
  assert.equal(op.switchWeapon('shotgun'), true);
  const sgShot = op.tryFire(0, () => 0.5);
  assert.equal(sgShot.fired, true);
  assert.equal(sgShot.rayAngles.length, 6);
  assert.equal(op.weapons.shotgun.mag, 5);

  // Switch to Sniper (slot 5) and ADS
  assert.equal(op.switchWeapon('sniper'), true);
  op.setAimingDownSights(true);
  for (let i = 0; i < 5; i++) {
    op.update(0.1, false, false);
  }
  assert.ok(op.weaponSystem.adsAlpha > 0.8);
  const sniperAdsSpeed = op.getMoveSpeed();
  assert.ok(sniperAdsSpeed < 195 && sniperAdsSpeed >= 150); // heavier sniper & lower ergo slow ADS

  // Cargo weight & fracture further reduce mobility
  op.cargoWeightKg = 8;
  assert.ok(op.getMoveSpeed() < sniperAdsSpeed);
  op.cargoWeightKg = 0;

  // Toggle fire mode on Carbine
  op.switchWeapon('carbine');
  assert.equal(op.toggleFireMode(), 'semi');
  assert.equal(op.toggleFireMode(), 'auto');
});
