import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from './Camera';

test('Camera worldToScreen and screenToWorld round-trip accurately with zoom and tilt', () => {
  const camera = new Camera();
  camera.setViewportSize(1280, 720);
  camera.snapTo(120, -60);
  camera.setZoom(1.5);
  camera.setTiltY(0.84);

  const screen = camera.worldToScreen(240, 80);
  const backToWorld = camera.screenToWorld(screen.x, screen.y);

  assert.ok(Math.abs(backToWorld.x - 240) < 1e-6);
  assert.ok(Math.abs(backToWorld.y - 80) < 1e-6);
});

test('Camera clamps inside world bounds and decays trauma shake', () => {
  const camera = new Camera();
  camera.setViewportSize(400, 300);
  camera.setWorldBounds({ minX: -500, minY: -500, maxX: 500, maxY: 500 });
  camera.snapTo(1000, -1000);

  assert.equal(camera.position.x, 300);
  assert.equal(camera.position.y, -350);

  camera.addTrauma(0.8);
  camera.update(0.05);
  assert.ok(camera.getShakeOffset().length() > 0);

  camera.update(1.0);
  assert.equal(camera.getShakeOffset().length(), 0);
});

test('Camera zoomBy and setTargetZoom interpolate smoothly without overshoot', () => {
  const camera = new Camera();
  camera.setZoom(1);
  camera.zoomBy(0.5);

  camera.update(0.05);
  assert.ok(camera.zoom > 1 && camera.zoom < 1.5);

  for (let i = 0; i < 60; i++) {
    camera.update(0.05);
  }
  assert.ok(Math.abs(camera.zoom - 1.5) < 1e-3);
});
