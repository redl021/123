import test from 'node:test';
import assert from 'node:assert/strict';
import { SpatialHashGrid } from './SpatialHashGrid';

test('SpatialHashGrid inserts, queries, and deduplicates multi-cell items', () => {
  const grid = new SpatialHashGrid<{ id: string }>(64);
  const itemA = { id: 'a' };
  const itemB = { id: 'b' };

  grid.insert(itemA, { minX: -10, minY: -10, maxX: 80, maxY: 80 });
  grid.insert(itemB, { minX: 400, minY: 400, maxX: 450, maxY: 450 });

  const nearOrigin = grid.query({ minX: 0, minY: 0, maxX: 70, maxY: 70 });
  assert.equal(nearOrigin.length, 1);
  assert.equal(nearOrigin[0].id, 'a');

  const farAway = grid.query({ minX: 390, minY: 390, maxX: 420, maxY: 420 });
  assert.equal(farAway.length, 1);
  assert.equal(farAway[0].id, 'b');
});
