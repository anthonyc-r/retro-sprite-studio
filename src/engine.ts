import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildPalette, SPRITE_PALETTE, PIXEL_ART_DEFAULTS, pixelArtFragment, validateArtPixels, type PixelArtSettings } from './pixel-art';

export interface Look extends PixelArtSettings { resolution: number; outline: boolean; exposure: number }
type MaterialSet = THREE.Material | THREE.Material[];
export class Studio {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.01, 1000);
  controls: OrbitControls;
  model = new THREE.Group();
  mixer = new THREE.AnimationMixer(this.model);
  clips: THREE.AnimationClip[] = [];
  clipIndex = 0;
  duration = 2;
  time = 0;
  playing = true;
  stepped = true;
  fps = 3;
  exporting = false;
  look: Look = { resolution: 64, outline: true, exposure: 1, ...PIXEL_ART_DEFAULTS };
  private paletteKey = '';
  private paletteData = buildPalette();
  get palette() { this.updatePalette(); return this.paletteData.palette; }
  private updatePalette() {
    const key = [this.look.paletteSize, this.look.saturation, this.look.warmth].join(',');
    if (key === this.paletteKey) return;
    this.paletteKey = key;
    this.paletteData = buildPalette(this.look.paletteSize, this.look.saturation, this.look.warmth);
    this.shader.uniforms.mappedColors.value = this.paletteData.mapped.map(hex => new THREE.Vector3(
      parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255));
  }
  private originalMaterials = new Map<THREE.Mesh, MaterialSet>();
  private artMaterials = new Map<THREE.Mesh, { color: MaterialSet; normal: MaterialSet }>();
  private materialCache = new Map<THREE.Material, { color: THREE.MeshBasicMaterial; normal: THREE.MeshBasicMaterial }>();
  private target = new THREE.WebGLRenderTarget(64, 64, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  private geometryTarget = new THREE.WebGLRenderTarget(64, 64, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  private artTarget = new THREE.WebGLRenderTarget(64, 64, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  private postScene = new THREE.Scene();
  private displayScene = new THREE.Scene();
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private shader: THREE.ShaderMaterial;
  private bounds = new THREE.Box3();
  private radius = 2;
  private raf = 0;
  private last = 0;
  onTick = (_: number) => {};

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(512, 512, false);
    this.renderer.setClearColor(0, 0);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.minZoom = 0.1;
    this.controls.maxZoom = 20;
    this.scene.add(this.model);
    this.geometryTarget.depthTexture = new THREE.DepthTexture(64, 64, THREE.UnsignedIntType);
    this.shader = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: false,
      uniforms: {
        source: { value: this.target.texture }, geometry: { value: this.geometryTarget.texture },
        depth: { value: this.geometryTarget.depthTexture },
        // Vector3 deliberately bypasses Three.Color's automatic sRGB-to-linear conversion.
        colors: { value: SPRITE_PALETTE.map(hex => new THREE.Vector3(
          parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255)) },
        mappedColors: { value: [] },
        resolution: { value: 64 }, exposure: { value: 1 }, outline: { value: true },
        simplify: { value: this.look.simplify }, shadeBands: { value: this.look.shadeBands },
        ink: { value: this.look.ink }, depthScale: { value: 30 },
      },
      vertexShader: 'varying vec2 uv0; void main() { uv0=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: pixelArtFragment,
    });
    const quad = new THREE.PlaneGeometry(2, 2);
    this.postScene.add(new THREE.Mesh(quad, this.shader));
    // Process each art pixel once, then present it unchanged at an integer export scale.
    this.displayScene.add(new THREE.Mesh(quad, new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { source: { value: this.artTarget.texture } },
      vertexShader: 'varying vec2 uv0; void main() { uv0=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: 'uniform sampler2D source; varying vec2 uv0; void main() { gl_FragColor=texture2D(source,uv0); }',
    })));
    this.demo();
    this.raf = requestAnimationFrame(this.loop);
  }

  private loop = (now: number) => {
    const delta = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (!this.exporting) {
      if (this.playing) this.time = (this.time + delta) % this.duration;
      this.pose(this.stepped ? Math.floor(this.time * this.fps) / this.fps : this.time);
      this.render();
      this.onTick(this.time);
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  pose(time: number) {
    this.mixer.setTime(time);
    this.model.updateMatrixWorld(true);
  }

  render(size?: number) {
    if (size && this.renderer.domElement.width !== size) this.renderer.setSize(size, size, false);
    for (const target of [this.target, this.geometryTarget, this.artTarget]) {
      if (target.width !== this.look.resolution) target.setSize(this.look.resolution, this.look.resolution);
    }
    for (const [key, value] of Object.entries(this.look)) if (this.shader.uniforms[key]) this.shader.uniforms[key].value = value;
    this.updatePalette();
    this.shader.uniforms.depthScale.value = (this.camera.far - this.camera.near) / this.radius;
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    try {
      for (const [mesh, materials] of this.artMaterials) mesh.material = materials.normal;
      this.renderer.setRenderTarget(this.geometryTarget);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
    } finally {
      for (const [mesh, materials] of this.artMaterials) mesh.material = materials.color;
    }
    this.renderer.setRenderTarget(this.artTarget);
    this.renderer.clear();
    this.renderer.render(this.postScene, this.postCamera);
    this.renderer.setRenderTarget(null);
    this.renderer.clear();
    this.renderer.render(this.displayScene, this.postCamera);
  }

  async load(buffer: ArrayBuffer) {
    const manager = new THREE.LoadingManager();
    // Self-contained GLBs only; do not fetch external model resources.
    manager.setURLModifier(url => {
      if (url.startsWith('blob:') || url.startsWith('data:')) return url;
      throw new Error('This GLB refers to external files. Re-export it with embedded textures and buffers.');
    });
    const draco = new DRACOLoader();
    draco.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
    try {
      const gltf = await loader.parseAsync(buffer, '');
      this.replace(gltf.scene, gltf.animations);
    } finally { draco.dispose(); }
  }

  validateFrame() {
    const pixels = new Uint8Array(this.artTarget.width * this.artTarget.height * 4);
    this.renderer.readRenderTargetPixels(this.artTarget, 0, 0, this.artTarget.width, this.artTarget.height, pixels);
    validateArtPixels(pixels, this.palette);
    return pixels;
  }

  private disposeModel() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    const textures = new Set<THREE.Texture>();
    const materials = new Set<THREE.Material>();
    for (const original of this.originalMaterials.values()) {
      for (const material of Array.isArray(original) ? original : [original]) materials.add(material);
    }
    for (const variants of this.materialCache.values()) {
      materials.add(variants.color); materials.add(variants.normal);
    }
    this.model.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        materials.add(material);
      }
    });
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      material.dispose();
    }
    this.originalMaterials.clear();
    this.materialCache.clear();
    this.artMaterials.clear();
    textures.forEach(texture => texture.dispose());
    this.scene.remove(this.model);
  }

  private replace(root: THREE.Group, clips: THREE.AnimationClip[]) {
    this.disposeModel();
    this.model = root;
    this.scene.add(root);
    root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) this.originalMaterials.set(mesh, mesh.material);
    });
    this.prepareArtMaterials();
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = clips.filter(clip => clip.duration > 0);
    this.selectClip(0);
  }

  private prepareArtMaterials() {
    const prepare = (original: THREE.Material) => {
      let cached = this.materialCache.get(original);
      if (cached) return cached;
      const source = original as THREE.MeshStandardMaterial;
      const color = new THREE.MeshBasicMaterial({
        color: source.color?.clone() ?? new THREE.Color(0xffffff), map: source.map ?? null,
        alphaMap: source.alphaMap ?? null, alphaTest: original.alphaTest,
        opacity: original.opacity, transparent: original.transparent, side: original.side,
        vertexColors: original.vertexColors, depthWrite: original.depthWrite,
      });
      const normal = color.clone();
      normal.transparent = false;
      normal.depthWrite = true;
      normal.onBeforeCompile = shader => {
        // Keep Three's skinning, morphs, instancing, UV and cutout handling.
        // Only replace the output with geometry normals (never texture normal maps).
        shader.vertexShader = 'varying vec3 artNormal;\n' + shader.vertexShader
          .replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )', '#if 1')
          .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n artNormal = transformedNormal;');
        shader.fragmentShader = 'varying vec3 artNormal;\n' + shader.fragmentShader
          .replace('#include <opaque_fragment>', 'if(diffuseColor.a < 0.5) discard; gl_FragColor=vec4(normalize(artNormal)*(gl_FrontFacing?0.5:-0.5)+0.5,1.);')
          .replace('#include <tonemapping_fragment>', '')
          .replace('#include <colorspace_fragment>', '')
          .replace('#include <fog_fragment>', '')
          .replace('#include <premultiplied_alpha_fragment>', '')
          .replace('#include <dithering_fragment>', '');
      };
      normal.customProgramCacheKey = () => 'pixel-art-geometry-v1';
      cached = { color, normal };
      this.materialCache.set(original, cached);
      return cached;
    };
    for (const [mesh, original] of this.originalMaterials) {
      const variants = Array.isArray(original) ? original.map(prepare) : prepare(original);
      const materials = Array.isArray(variants)
        ? { color: variants.map(v => v.color), normal: variants.map(v => v.normal) }
        : variants;
      this.artMaterials.set(mesh, materials);
      mesh.material = materials.color;
    }
  }

  selectClip(index: number) {
    this.mixer.stopAllAction();
    this.clipIndex = index;
    this.duration = this.clips[index]?.duration || 1;
    if (this.clips[index]) this.mixer.clipAction(this.clips[index]).reset().play();
    this.time = 0;
    this.fit();
  }

  fit() {
    this.bounds.makeEmpty();
    // Sample the whole clip, rather than fitting only the first pose.
    const samples = this.clips.length ? 48 : 1;
    for (let i = 0; i < samples; i++) {
      this.pose(this.duration * i / samples);
      this.model.traverse(object => {
        if ((object as THREE.SkinnedMesh).isSkinnedMesh) (object as THREE.SkinnedMesh).computeBoundingBox();
      });
      this.bounds.union(new THREE.Box3().setFromObject(this.model, true));
    }
    if (this.bounds.isEmpty()) this.bounds.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(2, 2, 2));
    const center = this.bounds.getCenter(new THREE.Vector3());
    this.radius = Math.max(this.bounds.getSize(new THREE.Vector3()).length() / 2, 0.01);
    const extent = this.radius * 1.15;
    this.camera.left = -extent; this.camera.right = extent;
    this.camera.top = extent; this.camera.bottom = -extent;
    this.camera.near = this.radius * 0.001; this.camera.far = this.radius * 30;
    this.camera.zoom = 1;
    this.camera.position.copy(center).add(new THREE.Vector3(0, this.radius * 0.55, this.radius * 4));
    this.controls.target.copy(center);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.pose(this.time);
  }

  view(direction: string) {
    const offset = direction === 'front' ? new THREE.Vector3(0, 0, 4) :
      direction === 'side' ? new THREE.Vector3(4, 0, 0) : new THREE.Vector3(3, 2.4, 3);
    this.camera.position.copy(this.controls.target).addScaledVector(offset, this.radius);
    this.controls.update();
  }

  cameraData() {
    return { position: this.camera.position.toArray(), target: this.controls.target.toArray(), zoom: this.camera.zoom,
      left: this.camera.left, right: this.camera.right, top: this.camera.top, bottom: this.camera.bottom,
      near: this.camera.near, far: this.camera.far, projection: 'orthographic' };
  }

  demo() {
    const root = new THREE.Group();
    const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 });
    const shell = mat(0xe8a441), dark = mat(0x253541), face = mat(0xb4e771), boot = mat(0x4a6267);
    function box(parent: THREE.Object3D, size: number[], pos: number[], material: THREE.Material) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size as [number,number,number]), material);
      mesh.position.fromArray(pos); parent.add(mesh); return mesh;
    }
    const body = new THREE.Group(); body.name = 'Body'; root.add(body);
    box(body, [0.85, 0.85, 0.5], [0, 1.2, 0], shell);
    box(body, [0.95, 0.7, 0.65], [0, 2, 0], shell);
    box(body, [0.73, 0.35, 0.04], [0, 2.03, 0.34], dark);
    box(body, [0.12, 0.12, 0.05], [-0.22, 2.06, 0.37], face);
    box(body, [0.12, 0.12, 0.05], [0.22, 2.06, 0.37], face);
    box(body, [0.4, 0.22, 0.05], [0, 1.22, 0.28], dark);
    box(body, [0.12, 0.13, 0.06], [0.08, 1.22, 0.32], face);
    for (const side of [-1, 1]) {
      const arm = new THREE.Group(); arm.name = side < 0 ? 'LeftArm' : 'RightArm';
      arm.position.set(side * 0.6, 1.55, 0); body.add(arm);
      box(arm, [0.27, 0.7, 0.3], [0, -0.25, 0], shell);
      box(arm, [0.33, 0.25, 0.34], [0, -0.68, 0], dark);
      const leg = new THREE.Group(); leg.name = side < 0 ? 'LeftLeg' : 'RightLeg';
      leg.position.set(side * 0.24, 0.8, 0); root.add(leg);
      box(leg, [0.3, 0.55, 0.32], [0, -0.22, 0], dark);
      box(leg, [0.38, 0.23, 0.55], [0, -0.64, 0.08], boot);
    }
    const t = [0, 0.5, 1, 1.5, 2];
    this.replace(root, [new THREE.AnimationClip('Robot wave', 2, [
      new THREE.NumberKeyframeTrack('RightArm.rotation[z]', t, [0, 2.5, 2.1, 2.5, 0]),
      new THREE.NumberKeyframeTrack('LeftArm.rotation[x]', t, [0, 0.25, 0, -0.25, 0]),
      new THREE.NumberKeyframeTrack('Body.position[y]', t, [0, 0.08, 0, 0.08, 0]),
    ]), new THREE.AnimationClip('Robot walk', 2, [
      new THREE.NumberKeyframeTrack('LeftLeg.rotation[x]', t, [-0.5, 0.5, -0.5, 0.5, -0.5]),
      new THREE.NumberKeyframeTrack('RightLeg.rotation[x]', t, [0.5, -0.5, 0.5, -0.5, 0.5]),
      new THREE.NumberKeyframeTrack('LeftArm.rotation[x]', t, [0.5, -0.5, 0.5, -0.5, 0.5]),
      new THREE.NumberKeyframeTrack('RightArm.rotation[x]', t, [-0.5, 0.5, -0.5, 0.5, -0.5]),
    ])]);
  }
}
