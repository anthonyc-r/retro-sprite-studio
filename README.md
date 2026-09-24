# Retro Sprite Studio

A standalone browser tool for turning animated GLB models into pixel-art sprite animations. Models are parsed locally; there is no backend, account, upload service, or AI image generation.

## Run locally

Requires Node.js 22.18+ (or 24+) and pnpm.

```sh
pnpm install
pnpm dev
```

Open the local address printed by Vite. The built-in robot has wave and walk animations, so no model is required to try the editor.

## Workflow

1. Open a self-contained `.glb` file or drag it onto the page.
2. Select an animation clip. Skeletal, morph-target, and transform animation use Three.js's glTF animation system.
3. Orbit, pan, and zoom the orthographic camera, or use Front / Side / ¾ view. **Fit whole animation** samples the clip's bounds to leave room for movement.
4. Choose a palette limit (2, 4, 8, 12, 16, or 26 colors), adjust saturation and warmth, then set the pixel grid, texture simplification, two or three shading bands, overlap lines, and optional silhouette outline.
5. Preview at the selected frame rate (3 fps by default) or switch to smooth motion. Pause and scrub to inspect individual poses.
6. Enter an export **Name** (used for files, atlas, and frame names), then choose **SpriteKit**, **Animated GIF**, or **Zipped PNGs**, a frame rate (1–30 fps), an integer output scale, and animation range, then export.

GIF export downloads a looping, transparent `.gif` with the exact studio palette and nearest-neighbor enlargement. GIF stores timing in centiseconds, so cumulative frame times are rounded to the nearest centisecond to avoid drift (e.g. 330/340/330 ms at 3 fps). Frames restore the transparent background to avoid animation trails.

Zipped PNGs downloads a ZIP containing only a named folder of transparent frames, e.g. `Farmer/Farmer_0000.png`. Frames use the selected range, camera, palette, and output size, sampled at the selected frame rate.

SpriteKit export downloads a ZIP containing:

- `Name.atlas/Name_0000.png`, etc.: transparent, untrimmed square PNGs with fixed framing.
- `Name.swift`: SpriteKit loading and looping playback at the selected frame rate, using nearest texture filtering.
- `Name.json`: sample times, camera, rendering settings, canvas size, and anchor point.
- `Name_README.txt`: import instructions.

Add the `.atlas` folder to the Xcode project with target membership enabled. Xcode compiles it into a texture atlas. Texture names are loaded in numeric order, not `textureNames` order.

## Pixel size and framing

Pixel art is the only rendering path. There are no realistic, unlit-preview, or low-resolution PBR modes.

The renderer uses the model for animation, silhouette, base texture colors, and geometry. It discards normal maps, metallic/roughness effects, emissive effects, and realistic scene lighting. Color and geometry/depth passes feed one pixel-art shader:

- An edge-aware filter simplifies nearby texture colors while respecting depth boundaries.
- Colors are assigned to a base 26-color palette organized as eight three-color ramps, plus ink and paper.
- Palette controls remap those ramps to 2–26 colors, retaining ink and paper for contrast. Saturation supports grayscale through richer colors; warmth shifts cooler or warmer. Reset palette restores the defaults. The same adjusted colors are used in preview, PNG, GIF, and exported metadata.
- A stable upper-left art light produces two or three hard geometry-based shading bands. Increasing **Simplify texture** reduces the influence of baked texture shading.
- **Overlap lines** darkens the far side of depth breaks and strong creases to separate limbs and clothing. Set it to zero to disable internal lines.
- An optional one-pixel outer silhouette uses the palette's ink color.

The shader runs once per logical art pixel, then enlarges unchanged with nearest sampling. Preview and export use the same pipeline. Before encoding each frame, export validates that every logical pixel is either transparent or an exact active palette color. Rendering settings, palette values, and renderer version are included in the manifest.

This is a deterministic stylization tool, not a replacement for an artist's choices about proportions, anatomy, silhouettes, or pixel placement. Baked texture details can still affect color-family boundaries; simplification is adjustable to balance cleaner shapes against facial and clothing detail.

For example, a 64 × 64 grid at 8× exports a 512 × 512 PNG with 8-pixel blocks. Choose 16× for 16-pixel blocks. Camera zoom determines how many blocks tall the subject is. This gives controllable, repeatable density rather than generative approximations.

All frames use the same camera and full canvas. No per-frame cropping or recentering is performed. Auto-fit uses 48 temporal samples and a bounding sphere; very fast motion or extreme morphs can still require manual zooming out. Camera settings are recorded for reference, but importing saved settings is not implemented yet.

## Timing and limits

- Sampling is at `start + frameIndex / fps`, excluding the selected range end.
- A partial final interval rounds up to a full frame at the selected rate. The manifest records both source range and exported playback duration.
- Static models export one frame.
- Limits: 150 MB input, 360 frames, 2048-pixel maximum side, and 100 million total exported pixels.
- Draco and Meshopt compressed meshes are supported. Draco decoders are bundled locally under `public/draco`; model parsing cannot fetch external texture or buffer URLs.
- KTX2/Basis compressed textures are not supported in this prototype. Re-export with embedded PNG/JPEG textures.
- Modern WebGL 2 browser required. Large or unusually complex models may need to be simplified before loading.
- The shader produces constrained pixel-art-style output; it does not redraw the model into hand-authored pixel art.

## Build and publish

```sh
pnpm test
pnpm build
pnpm preview
```

`dist/` is a static website. Deploy its contents to a static host such as Cloudflare Pages, Netlify, GitHub Pages, or Vercel. No server runtime or API keys are required. `base: './'` supports hosting under a subdirectory. Live at https://sprite.tonyo.tech. See DEPLOYMENT.md for server details.

The stylesheet currently requests Google Fonts; the app uses system fallbacks when offline. Models are never sent to Google or another service.

## Development

- `src/engine.ts`: GLB loading, camera, animation mixer, color/geometry/render targets, built-in demo.
- `src/pixel-art.ts`: fixed palette, color simplification, hard shading, overlap outlines, and export invariants.
- `src/main.ts`: editor controls, input validation, GIF and PNG/ZIP export.
- `src/gif.ts`: palette-preserving GIF encoding, integer enlargement, and GIF timing.
- `tests/gif.test.ts`: independent decoding of GIF colors, transparency, orientation, scaling, looping, and timing.
- `src/export.ts`: deterministic sample timing and generated Swift code.
- `tests/export.test.ts`: sampling, invalid-range limits, and safe SpriteKit output names.
- `tests/pixel-art.test.ts`: exact palette and binary-transparency validation.

Verification: TypeScript check, production build, timing tests, and an interactive browser test using Three.js's RobotExpressive GLB (14 clips). Tested clip selection, camera presets, rendering controls, and PNG ZIP export. The pixel-art pipeline is also checked with the user-provided skinned Meshy farmer GLB. The external test model is not included in the published app.

Three.js documentation: [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html), [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html).

## Third-party notices

Three.js is MIT licensed. fflate and gifenc are MIT licensed. omggif (used only in tests) is MIT licensed. Vendored Draco decoder files come from the Three.js distribution and use the Apache 2.0 license; see `public/draco/NOTICE.txt` and `public/draco/LICENSE`.
