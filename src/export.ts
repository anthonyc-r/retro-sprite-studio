export const FPS = 3;
export const MAX_FRAMES = 360;

export function sampleTimes(start: number, end: number, fps = FPS): number[] {
  if (![start, end, fps].every(Number.isFinite) || start < 0 || end <= start || fps <= 0) {
    throw new Error('Choose a valid animation range. The end must be after the start.');
  }
  const count = Math.ceil((end - start) * fps - 1e-8);
  if (count > MAX_FRAMES) throw new Error(`Choose a shorter range (at most ${MAX_FRAMES} frames).`);
  return Array.from({ length: count }, (_, i) => start + i / fps);
}

export function safeName(value: string): string {
  return value.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || 'Sprite';
}

export function spriteKitSource(name: string, count: number, size: number, fps = FPS): string {
  return `import SpriteKit

// Add ${name}.atlas to your Xcode target. Keep the fixed canvas for stable alignment.
// Render at integer multiples of the logical resolution for the sharpest pixels.
func makeRetroSprite() -> SKSpriteNode {
    let atlas = SKTextureAtlas(named: "${name}")
    let textures = (0..<${count}).map { index -> SKTexture in
        let name = String(format: "${name}_%04d", index)
        let texture = atlas.textureNamed(name)
        texture.filteringMode = .nearest
        return texture
    }
    let sprite = SKSpriteNode(texture: textures[0])
    sprite.size = CGSize(width: ${size}, height: ${size})
    sprite.anchorPoint = CGPoint(x: 0.5, y: 0.5)
    sprite.run(.repeatForever(.animate(with: textures, timePerFrame: 1.0 / ${fps}.0)))
    return sprite
}
`;
}
