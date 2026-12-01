import test from 'node:test';
import assert from 'node:assert/strict';
import { Time } from './Time';

test('Time clamps large delta spikes to maxDeltaTime', () => {
  const time = new Time({ fixedDeltaTime: 1 / 60, maxDeltaTime: 0.05 });
  time.advanceFrame(2.5);

  assert.equal(time.unscaledDeltaTime, 0.05);
  assert.equal(time.deltaTime, 0.05);
  assert.equal(time.frameCount, 1);
});

test('Time accumulates fixed steps independent of frame rate', () => {
  const time = new Time({ fixedDeltaTime: 1 / 60, maxDeltaTime: 0.05 });
  time.advanceFrame(1 / 30); // ~2 fixed steps at 60Hz

  let steps = 0;
  while (time.shouldStepFixed()) {
    time.consumeFixedStep();
    steps += 1;
  }

  assert.equal(steps, 2);
  assert.equal(time.fixedStepCount, 2);
});

test('Time pauses simulation delta while still tracking frames', () => {
  const time = new Time({ fixedDeltaTime: 1 / 60, maxDeltaTime: 0.05 });
  time.setPaused(true);
  time.advanceFrame(0.016);

  assert.equal(time.deltaTime, 0);
  assert.equal(time.shouldStepFixed(), false);
  assert.equal(time.elapsedTime, 0);

  time.setPaused(false);
  time.advanceFrame(0.02);
  assert.equal(time.deltaTime, 0.02);
  assert.equal(time.shouldStepFixed(), true);
});
