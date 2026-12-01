import test from 'node:test';
import assert from 'node:assert/strict';
import { GameLoop } from './GameLoop';
import { Time } from './Time';

test('GameLoop maintains fixed-timestep simulation independent of refresh rate (120Hz vs 30Hz)', () => {
  // 120Hz simulation: 8 frames of 1/120s = 1/15s = 4 fixed steps at 60Hz
  const time120 = new Time({ fixedDeltaTime: 1 / 60, maxDeltaTime: 0.05 });
  let steps120 = 0;
  let updates120 = 0;
  let renders120 = 0;

  const loop120 = new GameLoop(time120, {
    onFixedUpdate: () => {
      steps120 += 1;
    },
    onUpdate: () => {
      updates120 += 1;
    },
    onRender: () => {
      renders120 += 1;
    },
  });

  for (let i = 0; i < 8; i++) {
    loop120.stepFrame(1 / 120);
  }

  // 30Hz simulation: 2 frames of 1/30s = 1/15s = 4 fixed steps at 60Hz
  const time30 = new Time({ fixedDeltaTime: 1 / 60, maxDeltaTime: 0.05 });
  let steps30 = 0;
  let updates30 = 0;
  let renders30 = 0;

  const loop30 = new GameLoop(time30, {
    onFixedUpdate: () => {
      steps30 += 1;
    },
    onUpdate: () => {
      updates30 += 1;
    },
    onRender: () => {
      renders30 += 1;
    },
  });

  for (let i = 0; i < 2; i++) {
    loop30.stepFrame(1 / 30);
  }

  assert.equal(steps120, 4);
  assert.equal(steps30, 4);
  assert.equal(updates120, 8);
  assert.equal(renders120, 8);
  assert.equal(updates30, 2);
  assert.equal(renders30, 2);
});

test('GameLoop computes interpolation alpha and respects pause/resume', () => {
  const time = new Time({ fixedDeltaTime: 0.02, maxDeltaTime: 0.05 });
  let fixedCount = 0;
  let updateCount = 0;
  let lastAlpha = -1;

  const loop = new GameLoop(time, {
    onFixedUpdate: () => {
      fixedCount += 1;
    },
    onUpdate: () => {
      updateCount += 1;
    },
    onRender: (alpha) => {
      lastAlpha = alpha;
    },
  });

  // 0.01s = half of fixedDeltaTime (0.02s) => 0 fixed steps, alpha = 0.5
  loop.stepFrame(0.01);
  assert.equal(fixedCount, 0);
  assert.ok(Math.abs(lastAlpha - 0.5) < 1e-6);

  loop.pause();
  assert.equal(loop.isPaused(), true);
  loop.stepFrame(0.03);
  assert.equal(fixedCount, 0);
  assert.equal(updateCount, 1);

  loop.resume();
  assert.equal(loop.isPaused(), false);
  loop.stepFrame(0.01);
  assert.equal(fixedCount, 1); // 0.01 + 0.01 = 0.02
});

test('GameLoop guards against spiral of death with maxSubSteps', () => {
  const time = new Time({ fixedDeltaTime: 0.01, maxDeltaTime: 0.1 });
  let fixedSteps = 0;

  const loop = new GameLoop(
    time,
    {
      onFixedUpdate: () => {
        fixedSteps += 1;
      },
      onRender: () => {},
    },
    3,
  );

  loop.stepFrame(0.08);
  assert.equal(fixedSteps, 3);
  assert.ok(time.accumulator < time.fixedDeltaTime);
});

test('GameLoop starts and stops cleanly with requestAnimationFrame', () => {
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancel = globalThis.cancelAnimationFrame;

  const scheduled: Array<{ id: number; cb: FrameRequestCallback }> = [];
  const cancelled: number[] = [];
  let nextId = 1;

  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
    const id = nextId++;
    scheduled.push({ id, cb });
    return id;
  };
  globalThis.cancelAnimationFrame = (id: number) => {
    cancelled.push(id);
  };

  try {
    const time = new Time({ fixedDeltaTime: 1 / 60 });
    let fixed = 0;
    const loop = new GameLoop(time, {
      onFixedUpdate: () => {
        fixed += 1;
      },
      onRender: () => {},
    });

    loop.start();
    assert.equal(loop.isRunning(), true);
    assert.equal(scheduled.length, 1);

    // First frame at t=1000ms (dt=0), second frame at t=1020ms (dt=20ms => 1 fixed step)
    scheduled[0].cb(1000);
    assert.equal(scheduled.length, 2);
    scheduled[1].cb(1020);
    assert.equal(fixed, 1);

    loop.stop();
    assert.equal(loop.isRunning(), false);
    assert.ok(cancelled.length >= 1);
  } finally {
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancel;
  }
});
