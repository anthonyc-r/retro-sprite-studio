import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleTimes, safeName, spriteKitSource } from '../src/export.ts';

test('samples at 3fps without duplicating a loop endpoint', () => {
  assert.deepEqual(sampleTimes(0, 1), [0, 1 / 3, 2 / 3]);
  assert.equal(sampleTimes(0, 2).length, 6);
  assert.equal(sampleTimes(0, 1.1).length, 4);
  assert.deepEqual(sampleTimes(2, 3), [2, 2 + 1 / 3, 2 + 2 / 3]);
});
test('rejects invalid or oversized exports', () => {
  for (const range of [[0, 0], [2, 1], [-1, 2], [0, Infinity], [0, 121]]) {
    assert.throws(() => sampleTimes(range[0], range[1]));
  }
});
test('uses safe filenames and numeric texture ordering', () => {
  assert.equal(safeName('../../my farmer.glb'), 'my_farmer');
  const source = spriteKitSource('Farmer', 6, 512);
  assert.ok(source.includes('0..<6'));
  assert.ok(source.includes('Farmer_%04d'));
  assert.ok(source.includes('filteringMode = .nearest'));
  assert.ok(source.includes('1.0 / 3.0'));
});


test('selected rate controls sampling and SpriteKit playback', () => {
  for (const fps of [1, 6, 12, 24, 30]) {
    const times = sampleTimes(0, 2, fps);
    assert.equal(times.length, fps * 2);
    assert.equal(times[1], 1 / fps);
    assert.ok(spriteKitSource('Farmer', times.length, 512, fps).includes(`1.0 / ${fps}.0`));
  }
});
