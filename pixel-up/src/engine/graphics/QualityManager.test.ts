import test from 'node:test';
import assert from 'node:assert/strict';
import { QualityManager } from './QualityManager';

test('QualityManager steps down on sustained low FPS and recovers on smooth FPS', () => {
  const qm = new QualityManager();
  assert.equal(qm.getTier(), 'high');
  assert.equal(qm.getSettings().lightmapScale, 0.5);

  // Simulate slow frames (~33ms = 30 FPS) to drop EMA below threshold
  for (let i = 0; i < 60; i++) {
    qm.update(0.035);
  }
  assert.notEqual(qm.getTier(), 'high');

  // Simulate fast 60 FPS frames across cooldowns
  for (let i = 0; i < 500; i++) {
    qm.update(0.016);
  }
  assert.equal(qm.getTier(), 'high');
});
