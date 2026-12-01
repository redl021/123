import test from 'node:test';
import assert from 'node:assert/strict';
import { InputManager } from './InputManager';

test('InputManager tracks justPressed, held, and justReleased states across frames', () => {
  const input = new InputManager();

  input.simulateKeyDown('KeyW');
  assert.equal(input.isKeyDown('KeyW'), true);
  assert.equal(input.isKeyJustPressed('KeyW'), true);
  assert.equal(input.isKeyJustReleased('KeyW'), false);

  input.endFrame();
  assert.equal(input.isKeyDown('KeyW'), true);
  assert.equal(input.isKeyJustPressed('KeyW'), false);

  input.simulateKeyUp('KeyW');
  assert.equal(input.isKeyDown('KeyW'), false);
  assert.equal(input.isKeyJustReleased('KeyW'), true);

  input.endFrame();
  assert.equal(input.isKeyJustReleased('KeyW'), false);
});

test('InputManager normalizes diagonal movement vectors and combines virtual axis', () => {
  const input = new InputManager();

  input.simulateKeyDown('KeyW');
  input.simulateKeyDown('KeyD');
  const diag = input.getMovementVector();
  assert.ok(Math.abs(diag.length() - 1) < 1e-6);
  assert.ok(diag.x > 0 && diag.y < 0);

  input.clearAll();
  input.setVirtualMoveAxis(0.6, 0.8);
  const virtual = input.getMovementVector();
  assert.ok(Math.abs(virtual.length() - 1) < 1e-6);
});
