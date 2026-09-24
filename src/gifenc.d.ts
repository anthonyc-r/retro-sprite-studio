declare module 'gifenc' {
  export function GIFEncoder(): {
    writeFrame(index: Uint8Array, width: number, height: number, options: {
      palette?: number[][]; transparent?: boolean; transparentIndex?: number;
      delay?: number; repeat?: number; dispose?: number;
    }): void;
    finish(): void;
    bytes(): Uint8Array;
  };
  const encoder: typeof GIFEncoder | { GIFEncoder: typeof GIFEncoder };
  export default encoder;
}
