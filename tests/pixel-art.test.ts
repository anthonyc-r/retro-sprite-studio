import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPalette, SPRITE_PALETTE, validateArtPixels } from '../src/pixel-art.ts';

test('accepts the full export palette plus transparent pixels', () => {
  const colors = SPRITE_PALETTE.flatMap(hex => [
    parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255,
  ]);
  validateArtPixels(new Uint8Array([...colors, 0, 0, 0, 0]));
});

test('rejects blended colors and partially transparent edge pixels', () => {
  assert.throws(() => validateArtPixels(new Uint8Array([123, 123, 123, 255])), /palette/);
  assert.throws(() => validateArtPixels(new Uint8Array([27, 28, 40, 128])), /transparency/);
  assert.throws(() => validateArtPixels(new Uint8Array([27, 28, 40])), /RGBA/);
});


test('palette controls preserve default colors and bound reduced palettes', () => {
  assert.deepEqual(buildPalette().mapped, [...SPRITE_PALETTE]);
  for (const size of [2, 4, 8, 12, 16, 26]) {
    const result = buildPalette(size, .65, .5);
    assert.equal(result.palette.length, size);
    assert.equal(result.mapped.length, 26);
    assert.ok(result.mapped.every(c => result.palette.includes(c)));
    const pixels = new Uint8Array(result.mapped.flatMap(hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)).concat(255)));
    validateArtPixels(pixels, result.palette);
  }
  for (const hex of buildPalette(26, 0, 0).palette) {
    assert.equal(hex.slice(1,3), hex.slice(3,5));
    assert.equal(hex.slice(3,5), hex.slice(5,7));
  }
});
