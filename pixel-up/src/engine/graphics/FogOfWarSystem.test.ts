import test from 'node:test';
import assert from 'node:assert/strict';
import { FogOfWarSystem, OccluderRect } from './FogOfWarSystem';

test('FogOfWarSystem rays stop cleanly at wall occluders and restore behind open sightlines', () => {
  const fow = new FogOfWarSystem();
  const walls: OccluderRect[] = [
    { minX: 100, minY: -50, maxX: 140, maxY: 50 },
  ];

  // Blocked eastward through the wall
  assert.equal(fow.hasLineOfSight(0, 0, 220, 0, walls), false);
  // Clear northward past the wall
  assert.equal(fow.hasLineOfSight(0, 0, 0, -220, walls), true);

  const count = fow.computeVisibilityPolygon(0, 0, 500, walls, 64);
  assert.equal(count, 64);
});
