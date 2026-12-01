import test from 'node:test';
import assert from 'node:assert/strict';
import { ParticleSystem } from './ParticleSystem';

test('ParticleSystem manages fixed ring-buffer pool and expires particles cleanly', () => {
  const particles = new ParticleSystem(16);
  particles.emitBurst({
    x: 0,
    y: 0,
    count: 10,
    minSpeed: 10,
    maxSpeed: 20,
    minSize: 2,
    maxSize: 3,
    minLife: 0.2,
    maxLife: 0.2,
    color: '#ebb03c',
  });

  assert.equal(particles.getActiveCount(), 10);

  particles.update(0.1);
  assert.equal(particles.getActiveCount(), 10);

  particles.update(0.15);
  assert.equal(particles.getActiveCount(), 0);
});
