import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector2 } from './Vector2';

test('Vector2 arithmetic, dot, cross, and normalization work accurately', () => {
  const a = new Vector2(3, 4);
  assert.equal(a.length(), 5);
  assert.equal(Vector2.dot(a, new Vector2(2, -1)), 2);
  assert.equal(Vector2.cross(new Vector2(1, 0), new Vector2(0, 1)), 1);

  const norm = a.normalized();
  assert.ok(Math.abs(norm.x - 0.6) < 1e-6);
  assert.ok(Math.abs(norm.y - 0.8) < 1e-6);
  assert.ok(Math.abs(norm.length() - 1) < 1e-6);

  const zeroNorm = Vector2.zero().normalized();
  assert.equal(zeroNorm.x, 0);
  assert.equal(zeroNorm.y, 0);
});

test('Vector2 rotate, reflect, and moveTowards work accurately', () => {
  const v = new Vector2(1, 0).rotate(Math.PI / 2);
  assert.ok(Math.abs(v.x) < 1e-6);
  assert.ok(Math.abs(v.y - 1) < 1e-6);

  const reflected = new Vector2(3, -4).reflect(new Vector2(0, 1));
  assert.ok(Math.abs(reflected.x - 3) < 1e-6);
  assert.ok(Math.abs(reflected.y - 4) < 1e-6);

  const moved = Vector2.moveTowards({ x: 0, y: 0 }, { x: 10, y: 0 }, 4);
  assert.equal(moved.x, 4);
  assert.equal(moved.y, 0);
});
