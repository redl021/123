import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EnemySystem } from './EnemySystem';

describe('EnemySystem stealth & combat', () => {
  it('alerts nearby enemies on loud gunshots and dampens radius with suppressor / storm', () => {
    const sys = new EnemySystem(() => 0.4);
    const yard = sys.enemies.find((e) => e.id === 'enemy_yard_west')!;

    // Suppressed shot 400px away does NOT alert (radius 165px)
    const suppressedCount = sys.emitNoise(yard.x + 400, yard.y, 165, 'clear');
    assert.equal(suppressedCount, 0);
    assert.equal(yard.aiState, 'patrol');

    // Unsuppressed shot 450px away DOES alert in clear weather (radius 750px)
    const loudCount = sys.emitNoise(yard.x + 450, yard.y, 750, 'clear');
    assert.ok(loudCount >= 1);
    assert.equal(yard.aiState, 'investigate');

    // Storm shrinks hearing radius to 68% (~510px), so 600px away is masked by thunder/rain
    sys.spawnInitialPatrols(() => 0.4);
    const stormTarget = sys.enemies.find((e) => e.id === 'enemy_yard_west')!;
    sys.emitNoise(stormTarget.x, stormTarget.y + 600, 750, 'storm');
    assert.equal(stormTarget.aiState, 'patrol');
  });

  it('applies armor penetration and drops lootable corpses on kill', () => {
    const sys = new EnemySystem(() => 0.5);
    const raider = sys.enemies.find((e) => e.role === 'raider')!;

    const hit1 = sys.applyHit(raider.id, 40, 1.85);
    assert.equal(hit1.hit, true);
    assert.ok(hit1.hpLost > 0);

    const kill = sys.applyHit(raider.id, 300, 1.85);
    assert.equal(kill.killed, true);
    assert.equal(raider.alive, false);
    assert.equal(sys.kills, 1);
    assert.ok(raider.lootContainer.items.length >= 2);
  });
});
