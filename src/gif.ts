import gifenc from 'gifenc';
// Support the package's browser ESM and Node CommonJS entry points.
const GIFEncoder = typeof gifenc === 'function' ? gifenc : gifenc.GIFEncoder;
import { FPS } from './export.ts';
import { SPRITE_PALETTE, validateArtPixels } from './pixel-art.ts';

// Reserve index zero for transparency; preserve every studio color exactly.
export const GIF_PALETTE = [[0, 0, 0], ...SPRITE_PALETTE.map(hex => [
  parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16),
])];


// Round cumulative time to GIF centiseconds so frame delays do not accumulate drift.
export function gifDelay(index: number, fps = FPS): number {
  return (Math.round((index + 1) * 100 / fps) - Math.round(index * 100 / fps)) * 10;
}

export function indexedFrame(pixels: Uint8Array, grid: number, scale: number, palette: readonly string[] = SPRITE_PALETTE): Uint8Array {
  if (!Number.isInteger(grid) || grid < 1 || !Number.isInteger(scale) || scale < 1 || pixels.length !== grid * grid * 4) {
    throw new Error('Invalid GIF frame dimensions.');
  }
  validateArtPixels(pixels, palette);
  const indices = new Map(palette.map((hex, i) => [parseInt(hex.slice(1), 16), i + 1]));
  const size = grid * scale;
  const output = new Uint8Array(size * size);
  for (let y = 0; y < grid; y++) {
    const row = new Uint8Array(size);
    for (let x = 0; x < grid; x++) {
      // WebGL readback is bottom-up; GIF images are top-down.
      const offset = ((grid - 1 - y) * grid + x) * 4;
      const rgb = (pixels[offset] << 16) | (pixels[offset + 1] << 8) | pixels[offset + 2];
      const index = pixels[offset + 3] === 0 ? 0 : indices.get(rgb)!;
      row.fill(index, x * scale, (x + 1) * scale);
    }
    for (let repeat = 0; repeat < scale; repeat++) output.set(row, (y * scale + repeat) * size);
  }
  return output;
}

export function createGif(grid: number, scale: number, palette: readonly string[] = SPRITE_PALETTE, fps = FPS) {
  const colors = [[0, 0, 0], ...palette.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)))];
  const encoder = GIFEncoder();
  let frame = 0;
  return {
    addFrame(pixels: Uint8Array) {
      encoder.writeFrame(indexedFrame(pixels, grid, scale, palette), grid * scale, grid * scale, {
        palette: frame === 0 ? colors : undefined,
        transparent: true, transparentIndex: 0, dispose: 2, repeat: 0, delay: gifDelay(frame, fps),
      });
      frame++;
    },
    finish() {
      if (frame === 0) throw new Error('A GIF needs at least one frame.');
      encoder.finish();
      return encoder.bytes();
    },
  };
}
