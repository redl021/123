import test from 'node:test';
import assert from 'node:assert/strict';
import { AssetManager } from './AssetManager';

test('AssetManager stores textures, JSON data, tracks count, and clears cleanly', () => {
  const assets = new AssetManager();
  assert.equal(assets.getLoadedCount(), 0);

  const mockTexture = { width: 32, height: 32 } as unknown as HTMLCanvasElement;
  assets.registerTexture('hero', mockTexture);
  assets.setData('map_config', { tiles: 64 });

  assert.equal(assets.hasAsset('hero'), true);
  assert.equal(assets.hasAsset('map_config'), true);
  assert.equal(assets.hasAsset('missing'), false);
  assert.equal(assets.getTexture('hero'), mockTexture);
  assert.deepEqual(assets.getData<{ tiles: number }>('map_config'), { tiles: 64 });
  assert.equal(assets.getLoadedCount(), 2);

  assets.clear();
  assert.equal(assets.getLoadedCount(), 0);
  assert.equal(assets.hasAsset('hero'), false);
});
