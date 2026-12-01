import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from '../camera/Camera';
import { Renderer } from './Renderer';

function createMockCanvas() {
  const calls: Array<{ op: string; args: unknown[] }> = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: true,
    save: () => calls.push({ op: 'save', args: [] }),
    restore: () => calls.push({ op: 'restore', args: [] }),
    setTransform: (...args: unknown[]) => calls.push({ op: 'setTransform', args }),
    translate: (...args: unknown[]) => calls.push({ op: 'translate', args }),
    scale: (...args: unknown[]) => calls.push({ op: 'scale', args }),
    rotate: (...args: unknown[]) => calls.push({ op: 'rotate', args }),
    fillRect: (...args: unknown[]) => calls.push({ op: 'fillRect', args }),
    strokeRect: (...args: unknown[]) => calls.push({ op: 'strokeRect', args }),
    clearRect: (...args: unknown[]) => calls.push({ op: 'clearRect', args }),
    beginPath: () => calls.push({ op: 'beginPath', args: [] }),
    closePath: () => calls.push({ op: 'closePath', args: [] }),
    moveTo: (...args: unknown[]) => calls.push({ op: 'moveTo', args }),
    lineTo: (...args: unknown[]) => calls.push({ op: 'lineTo', args }),
    arc: (...args: unknown[]) => calls.push({ op: 'arc', args }),
    fill: () => calls.push({ op: 'fill', args: [] }),
    stroke: () => calls.push({ op: 'stroke', args: [] }),
    fillText: (...args: unknown[]) => calls.push({ op: 'fillText', args }),
    drawImage: (...args: unknown[]) => calls.push({ op: 'drawImage', args }),
    setLineDash: (...args: unknown[]) => calls.push({ op: 'setLineDash', args }),
  };

  const canvas = {
    width: 0,
    height: 0,
    clientWidth: 800,
    clientHeight: 600,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;

  return { canvas, ctx, calls };
}

test('Renderer clears canvas with fill or transparent clearRect', () => {
  const { canvas, calls } = createMockCanvas();
  const renderer = new Renderer(canvas);

  renderer.clear('#101411');
  assert.ok(calls.some((c) => c.op === 'fillRect' && c.args[2] === 800 && c.args[3] === 600));

  calls.length = 0;
  renderer.clear();
  assert.ok(calls.some((c) => c.op === 'clearRect' && c.args[2] === 800 && c.args[3] === 600));
});

test('Renderer applies camera transforms and draws primitives & sprites', () => {
  const { canvas, calls } = createMockCanvas();
  const renderer = new Renderer(canvas);
  const camera = new Camera();
  camera.setViewportSize(800, 600);
  camera.snapTo(100, 50);
  camera.setZoom(2);

  const mockSprite = { width: 32, height: 32 } as unknown as HTMLImageElement;

  renderer.withCamera(camera, (r) => {
    r.drawRect({ x: 10, y: 20, width: 40, height: 30, fill: '#fff', centered: true });
    r.drawCircle({ x: 0, y: 0, radius: 12, stroke: '#0f0' });
    r.drawLine({ from: { x: 0, y: 0 }, to: { x: 50, y: 50 }, color: '#ff0' });
    r.drawSprite({
      image: mockSprite,
      x: 100,
      y: 50,
      width: 32,
      height: 32,
      flipX: true,
      sourceX: 0,
      sourceY: 0,
      sourceWidth: 16,
      sourceHeight: 16,
    });
  });

  assert.ok(calls.some((c) => c.op === 'scale' && c.args[0] === 2));
  assert.ok(calls.some((c) => c.op === 'arc' && c.args[2] === 12));
  assert.ok(calls.some((c) => c.op === 'scale' && c.args[0] === -1));
  assert.ok(calls.some((c) => c.op === 'drawImage' && c.args[3] === 16 && c.args[4] === 16));
});

test('Renderer sorts queued draw commands by layer and depth', () => {
  const { canvas } = createMockCanvas();
  const renderer = new Renderer(canvas);
  const order: string[] = [];

  renderer.submit({ layer: 2, depth: 10, draw: () => order.push('L2-10') });
  renderer.submit({ layer: 1, depth: 50, draw: () => order.push('L1-50') });
  renderer.submit({ layer: 1, depth: 10, draw: () => order.push('L1-10') });
  renderer.flushQueue();

  assert.deepEqual(order, ['L1-10', 'L1-50', 'L2-10']);
});
