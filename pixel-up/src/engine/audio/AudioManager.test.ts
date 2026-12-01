import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioManager } from './AudioManager';

test('AudioManager manages mute state, volume clamping, and safe headless playback', () => {
  const audio = new AudioManager();

  assert.equal(audio.isMuted(), false);
  assert.equal(audio.toggleMute(), true);
  assert.equal(audio.isMuted(), true);
  audio.setMuted(false);
  assert.equal(audio.isMuted(), false);

  audio.setMasterVolume(1.8);
  assert.equal(audio.getMasterVolume(), 1);
  audio.setMasterVolume(-0.4);
  assert.equal(audio.getMasterVolume(), 0);

  // Should never throw in headless Node without WebAudio
  audio.setMasterVolume(0.3);
  audio.playImpact(220);
  audio.playTriggerEnter();
  audio.playSpawn();
  audio.dispose();
});
