import test from 'node:test';
import assert from 'node:assert/strict';
import { GifReader } from 'omggif';
import { createGif, GIF_PALETTE, gifDelay, indexedFrame } from '../src/gif.ts';

const rgba = (index: number) => [...GIF_PALETTE[index], index ? 255 : 0];
// WebGL order: bottom row, then top row.
const pixels = new Uint8Array([...rgba(1), ...rgba(0), ...rgba(26), ...rgba(4)]);
test('GIF retains palette, orientation, enlargement, transparency, looping and timing', () => {
  const gif = createGif(2, 2);
  gif.addFrame(pixels);
  gif.addFrame(new Uint8Array(16));
  gif.addFrame(pixels);
  const reader = new GifReader(gif.finish());
  assert.equal(reader.width, 4);
  assert.equal(reader.height, 4);
  assert.equal(reader.numFrames(), 3);
  assert.equal(reader.loopCount(), 0);
  assert.deepEqual([0, 1, 2].map(i => reader.frameInfo(i).delay), [33, 34, 33]);
  for (let i = 0; i < 3; i++) {
    assert.equal(reader.frameInfo(i).disposal, 2);
    assert.equal(reader.frameInfo(i).transparent_index, 0);
    const decoded = new Uint8Array(64);
    reader.decodeAndBlitFrameRGBA(i, decoded);
    const expected = i === 1 ? Array(16).fill(0) : [26,26,4,4,26,26,4,4,1,1,0,0,1,1,0,0];
    assert.deepEqual([...decoded], expected.flatMap(rgba));
  }
});
test('GIF handles one static frame and every palette entry', () => {
  const pixels = new Uint8Array(6 * 6 * 4);
  for (let i = 0; i < 27; i++) pixels.set(rgba(i), i * 4);
  const gif = createGif(6, 1);
  gif.addFrame(pixels);
  const reader = new GifReader(gif.finish());
  assert.equal(reader.numFrames(), 1);
  const decoded = new Uint8Array(pixels.length);
  reader.decodeAndBlitFrameRGBA(0, decoded);
  const indices = indexedFrame(pixels, 6, 1);
  assert.deepEqual([...decoded], [...indices].flatMap(rgba));
});
test('GIF rejects invalid frames and empty animations; timing does not drift', () => {
  assert.throws(() => createGif(2, 2).finish());
  assert.throws(() => indexedFrame(pixels, 2, 1.5));
  assert.throws(() => indexedFrame(pixels, 3, 1));
  assert.throws(() => indexedFrame(new Uint8Array([1,2,3,255]), 1, 1));
  assert.equal(Array.from({length:360}, (_, i) => gifDelay(i)).reduce((a,b) => a+b), 120000);
});

test('GIF uses a custom reduced palette without replacing its colors', () => {
  const palette = ['#123456', '#fedcba'];
  const gif = createGif(1, 1, palette);
  gif.addFrame(new Uint8Array([18, 52, 86, 255]));
  const reader = new GifReader(gif.finish());
  const decoded = new Uint8Array(4);
  reader.decodeAndBlitFrameRGBA(0, decoded);
  assert.deepEqual([...decoded], [18, 52, 86, 255]);
});


test('GIF encodes the chosen frame rate without cumulative timing drift', () => {
  for (const fps of [1, 6, 12, 24, 30]) {
    const gif = createGif(1, 1, ['#123456'], fps);
    for (let i = 0; i < fps; i++) gif.addFrame(new Uint8Array([18,52,86,255]));
    const reader = new GifReader(gif.finish());
    assert.equal(reader.numFrames(), fps);
    assert.equal(Array.from({length:fps}, (_, i) => reader.frameInfo(i).delay).reduce((a,b) => a+b), 100);
  }
});
