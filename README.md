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
4. Choose a logical pixel grid, color style, color levels, brightness, ordered dithering, and optional silhouette outline.
5. Preview at 3 fps or switch to smooth motion. Pause and scrub to inspect individual poses.
6. Choose an integer output scale and animation range, then export.

The ZIP contains:

- `Name.atlas/frame_00000.png`, etc.: transparent, untrimmed square PNGs with fixed framing.
- `SpriteAnimation.swift`: SpriteKit loading and looping playback at 3 fps, using nearest texture filtering.
- `animation.json`: sample times, camera, rendering settings, canvas size, and anchor point.
- `README.txt`: import instructions.

Add the `.atlas` folder to the Xcode project with target membership enabled. Xcode compiles it into a texture atlas. Texture names are loaded in numeric order, not `textureNames` order.

## Pixel size and framing

The model first renders into a low-resolution texture. A fragment shader reduces color levels, applies optional ordered dithering and a four-color or warm palette, and adds a one-pixel silhouette outline. The result enlarges with nearest sampling. Preview and export share this exact pipeline.

For example, a 64 × 64 grid at 8× exports a 512 × 512 PNG with 8-pixel blocks. Choose 16× for 16-pixel blocks. Camera zoom determines how many blocks tall the subject is. This gives controllable, repeatable density rather than generative approximations.

All frames use the same camera and full canvas. No per-frame cropping or recentering is performed. Auto-fit uses 48 temporal samples and a bounding sphere; very fast motion or extreme morphs can still require manual zooming out. Camera settings are recorded for reference, but importing saved settings is not implemented yet.

## Timing and limits

- Sampling is at `start + frameIndex / 3`, excluding the selected range end.
- A partial final interval rounds up to a full 1/3-second frame. The manifest records both source range and exported playback duration.
- Static models export one frame.
- Limits: 150 MB input, 360 frames, 2048-pixel maximum side, and 100 million total exported pixels.
- Draco and Meshopt compressed meshes are supported. Draco decoders are bundled locally under `public/draco`; model parsing cannot fetch external texture or buffer URLs.
- KTX2/Basis compressed textures are not supported in this prototype. Re-export with embedded PNG/JPEG textures.
- Modern WebGL 2 browser required. Large or unusually complex models may need to be simplified before loading.
- The shader creates a retro rendering aesthetic; it does not redraw the model into hand-authored pixel art.

## Build and publish

```sh
pnpm test
pnpm build
pnpm preview
```

`dist/` is a static website. Deploy its contents to a static host such as Cloudflare Pages, Netlify, GitHub Pages, or Vercel. No server runtime or API keys are required. `base: './'` supports hosting under a subdirectory. This repository has not been deployed.

The stylesheet currently requests Google Fonts; the app uses system fallbacks when offline. Models are never sent to Google or another service.

## Development

- `src/engine.ts`: GLB loading, camera, animation mixer, render targets, shader, built-in demo.
- `src/main.ts`: editor controls, input validation, PNG/ZIP export.
- `src/export.ts`: deterministic sample timing and generated Swift code.
- `tests/export.test.ts`: sampling, invalid-range limits, and safe SpriteKit output names.

Verification: TypeScript check, production build, timing tests, and an interactive browser test using Three.js's RobotExpressive GLB (14 clips). Tested clip selection, camera presets, shader selection, and PNG ZIP export. The external test model is not included in the published app.

Three.js documentation: [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html), [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html).

## Third-party notices

Three.js is MIT licensed. fflate is MIT licensed. Vendored Draco decoder files come from the Three.js distribution and use the Apache 2.0 license; see `public/draco/NOTICE.txt` and `public/draco/LICENSE`.
