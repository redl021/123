import test from 'node:test';
import assert from 'node:assert/strict';
import { EventSystem } from './EventSystem';

test('EventSystem subscribes, emits, and unsubscribes handlers', () => {
  const events = new EventSystem<{
    ping: { count: number };
    done: void;
  }>();

  let received = 0;
  const unsubscribe = events.on('ping', (payload) => {
    received += payload.count;
  });

  events.emit('ping', { count: 3 });
  assert.equal(received, 3);

  unsubscribe();
  events.emit('ping', { count: 5 });
  assert.equal(received, 3);
});

test('EventSystem once fires only a single time', () => {
  const events = new EventSystem<{ ready: { id: string } }>();
  const seen: string[] = [];

  events.once('ready', ({ id }) => {
    seen.push(id);
  });

  events.emit('ready', { id: 'a' });
  events.emit('ready', { id: 'b' });

  assert.deepEqual(seen, ['a']);
});
