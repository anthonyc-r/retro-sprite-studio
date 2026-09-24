import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export interface Look { resolution: number; levels: number; dither: number; outline: boolean; palette: number; exposure: number }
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
  exporting = false;
  look: Look = { resolution: 64, levels: 6, dither: 0.2, outline: false, palette: 0, exposure: 1.15 };
  private target = new THREE.WebGLRenderTarget(64, 64, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  private postScene = new THREE.Scene();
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
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x586273, 2.2));
    const light = new THREE.DirectionalLight(0xffeed6, 3);
    light.position.set(-3, 6, 5);
    this.scene.add(light);
    this.scene.add(this.model);
    this.shader = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: false,
      uniforms: {
        source: { value: this.target.texture }, resolution: { value: 64 }, levels: { value: 6 },
        dither: { value: 0.2 }, outline: { value: false }, palette: { value: 0 }, exposure: { value: 1.15 },
      },
      vertexShader: `varying vec2 uv0; void main() { uv0=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `
        precision highp float;
        uniform sampler2D source;
        uniform float resolution, levels, dither, exposure;
        uniform bool outline;
        uniform int palette;
        varying vec2 uv0;
        float bayer(vec2 p) {
          vec2 a=mod(floor(p),2.); vec2 b=mod(floor(p/2.),2.);
          float x=2.*a.x+3.*a.y-4.*a.x*a.y;
          float y=2.*b.x+3.*b.y-4.*b.x*b.y;
          return (4.*x+y)/16.-.46875;
        }
        vec3 ramp(float x) {
          if (x<.25) return vec3(.08,.15,.14);
          if (x<.5) return vec3(.22,.35,.24);
          if (x<.75) return vec3(.51,.65,.34);
          return vec3(.83,.91,.57);
        }
        void main() {
          vec2 p=floor(uv0*resolution);
          vec2 uv=(p+.5)/resolution;
          vec4 c=texture2D(source,uv);
          if(c.a<.5) {
            float edge=0.;
            if(outline) {
              vec2 d=vec2(1./resolution,0.);
              edge=max(max(texture2D(source,uv+d).a,texture2D(source,uv-d).a),
                       max(texture2D(source,uv+d.yx).a,texture2D(source,uv-d.yx).a));
            }
            gl_FragColor=edge>.5?vec4(.06,.07,.09,1.):vec4(0.); return;
          }
          vec3 col=pow(clamp(c.rgb*exposure,0.,1.),vec3(1./2.2));
          float noise=bayer(p)*dither;
          if(palette==2) col=ramp(clamp(dot(col,vec3(.2126,.7152,.0722))+noise*.25,0.,1.));
          else {
            if(palette==1) col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,.8)*vec3(1.05,1.,.88);
            col=floor(clamp(col+noise/(levels-1.),0.,1.)*(levels-1.)+.5)/(levels-1.);
          }
          gl_FragColor=vec4(col,1.);
        }`,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.shader));
    this.demo();
    this.raf = requestAnimationFrame(this.loop);
  }

  private loop = (now: number) => {
    const delta = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (!this.exporting) {
      if (this.playing) this.time = (this.time + delta) % this.duration;
      this.pose(this.stepped ? Math.floor(this.time * 3) / 3 : this.time);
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
    if (this.target.width !== this.look.resolution) this.target.setSize(this.look.resolution, this.look.resolution);
    for (const [key, value] of Object.entries(this.look)) this.shader.uniforms[key].value = value;
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.clear();
    this.renderer.render(this.postScene, this.postCamera);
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

  private disposeModel() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    const textures = new Set<THREE.Texture>();
    this.model.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
        material.dispose();
      }
    });
    textures.forEach(texture => texture.dispose());
    this.scene.remove(this.model);
  }

  private replace(root: THREE.Group, clips: THREE.AnimationClip[]) {
    this.disposeModel();
    this.model = root;
    this.scene.add(root);
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = clips.filter(clip => clip.duration > 0);
    this.selectClip(0);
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
