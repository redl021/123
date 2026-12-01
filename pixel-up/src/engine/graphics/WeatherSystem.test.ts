import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from '../camera/Camera';
import { WeatherSystem } from './WeatherSystem';

test('WeatherSystem initializes fixed drop pool and updates cleanly within camera bounds', () => {
  const weather = new WeatherSystem(48);
  const camera = new Camera();
  camera.setViewportSize(800, 600);
  camera.snapTo(0, 0);

  assert.equal(weather.getDropCount(), 48);

  weather.update(0.016, camera);
  weather.mode = 'dust';
  weather.update(0.05, camera);
  weather.enabled = false;
  weather.update(0.1, camera);

  assert.equal(weather.getDropCount(), 48);
});
