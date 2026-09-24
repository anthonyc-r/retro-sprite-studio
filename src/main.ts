import './style.css';
import { Studio } from './engine';
import { SPRITE_PALETTE } from './pixel-art';
import { sampleTimes, safeName, spriteKitSource } from './export';
import { zip, strToU8 } from 'fflate';
import { createGif } from './gif';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <header class="topbar"><div class="brand"><span class="brand-mark" aria-hidden="true">▦</span><h1>Retro Sprite Studio</h1><span class="tag">EXPERIMENT 01</span></div><span class="privacy">Your models stay in your browser</span></header>
  <main>
    <aside class="sidebar">
      <section><div class="section-title"><span>01</span><h2>Model & animation</h2></div>
        <label class="dropzone" id="dropzone" for="file"><span class="upload-icon" aria-hidden="true">＋</span><strong>Open a GLB model</strong><span>Choose a file or drop it here</span><input id="file" type="file" accept=".glb" /></label>
        <div class="model-info"><span class="model-dot"></span><strong id="modelName">Studio robot</strong><button class="text-button" id="demo">Use demo</button></div>
        <label for="clip">Animation clip</label><select id="clip"></select>
        <p class="hint" id="clipInfo"></p>
      </section>
      <section><div class="section-title"><span>02</span><h2>Retro look</h2></div>
        <div class="palette-heading"><span>Studio palette</span><span id="paletteCount">26 colors</span></div>
        <div id="paletteSwatches" class="swatches" aria-label="Active sprite palette">${SPRITE_PALETTE.map(color => '<span style="background:' + color + '" title="' + color + '"></span>').join('')}</div>
        <label for="paletteSize">Palette colors</label><select id="paletteSize"><option value="26">26 · full palette</option><option value="16">16</option><option value="12">12</option><option value="8">8</option><option value="4">4</option><option value="2">2 · ink and paper</option></select>
        <div class="range-label"><label for="saturation">Saturation</label><output id="saturationValue">100%</output></div><input id="saturation" type="range" min="0" max="150" value="100" />
        <div class="range-label"><label for="warmth">Warmth</label><output id="warmthValue">0</output></div><input id="warmth" type="range" min="-100" max="100" value="0" />
        <button id="resetPalette" class="text-button">Reset palette</button>
        <p class="hint lighting-hint">Broad color shapes and hard shading, built for sprites.</p>
        <div class="range-label"><label for="resolution">Pixel grid</label><output id="resolutionValue">64 × 64</output></div>
        <select id="resolution"><option value="32">32 × 32 · chunky</option><option value="48">48 × 48</option><option value="64" selected>64 × 64 · classic</option><option value="96">96 × 96</option><option value="128">128 × 128 · detailed</option><option value="256">256 × 256</option></select>
        <div class="range-label"><label for="simplify">Simplify texture</label><output id="simplifyValue">75%</output></div><input id="simplify" type="range" min="0" max="100" value="75" />
        <p class="hint">Reduce small color variations and baked shading.</p>
        <div class="range-label"><label for="shadeBands">Shading bands</label></div><select id="shadeBands"><option value="2">2 · shadow and base</option><option value="3" selected>3 · add highlights</option></select>
        <div class="range-label"><label for="ink">Overlap lines</label><output id="inkValue">65%</output></div><input id="ink" type="range" min="0" max="100" value="65" />
        <div class="range-label"><label for="exposure">Texture brightness</label><output id="exposureValue">1.00</output></div><input id="exposure" type="range" min="25" max="200" value="100" />
        <label class="check"><input type="checkbox" id="outline" checked /> One-pixel silhouette outline</label>
      </section>
      <section><div class="section-title"><span>03</span><h2>Camera</h2></div>
        <div class="button-row"><button data-view="front">Front</button><button data-view="side">Side</button><button data-view="iso">¾ view</button></div>
        <button id="fit" class="full">Fit whole animation</button>
        <p class="hint">Drag to orbit · scroll to zoom<br>Right-drag or two fingers to pan</p>
      </section>
    </aside>
    <div class="workspace">
      <div class="viewport-header"><div><span class="eyebrow">LIVE VIEWPORT</span><h2 id="viewTitle">Studio robot</h2></div><div class="viewport-tags"><span>ORTHOGRAPHIC</span><span id="gridTag">64 PX</span></div></div>
      <div class="stage" id="stage"><canvas id="viewport" aria-label="Interactive 3D model preview. Drag to orbit, scroll to zoom, or use the camera buttons." tabindex="0"></canvas><span class="stage-corner top-left"></span><span class="stage-corner bottom-right"></span><span class="stage-label">TRANSPARENT CANVAS</span></div>
      <div class="transport"><button id="play" aria-label="Pause animation">Ⅱ</button><input type="range" id="timeline" aria-label="Animation time" min="0" max="2" step="0.001" value="0" /><output id="time">0.00 / 2.00 s</output><label class="check"><input type="checkbox" id="stepped" checked /> <span id="previewRate">Preview at 3 fps</span></label></div>
      <div class="export-panel"><div><span class="eyebrow">ANIMATION EXPORT</span><h2>From model to sprite.</h2><p id="exportDescription">Transparent PNG sequence, texture atlas folder, and Swift playback code.</p></div>
        <div class="export-settings"><label for="exportName">Name</label><input id="exportName" type="text" maxlength="100" placeholder="My sprite" autocomplete="off" aria-describedby="exportNameHint" /><p class="hint" id="exportNameHint"></p><label for="exportFormat">Export format</label><select id="exportFormat"><option value="spritekit">SpriteKit · PNG atlas + Swift (.zip)</option><option value="gif">Animated GIF (.gif)</option><option value="pngs">Zipped PNGs (.zip)</option></select><label for="fps">Frame rate</label><select id="fps"><option value="1">1 fps</option><option value="2">2 fps</option><option value="3" selected>3 fps</option><option value="4">4 fps</option><option value="6">6 fps</option><option value="8">8 fps</option><option value="10">10 fps</option><option value="12">12 fps</option><option value="15">15 fps</option><option value="24">24 fps</option><option value="25">25 fps</option><option value="30">30 fps</option></select><div class="export-fields"><div><label for="outputSize">Output size</label><select id="outputSize"><option value="4">4× · 256 px</option><option value="8" selected>8× · 512 px</option><option value="16">16× · 1024 px</option></select></div><div><label for="rangeStart">Start (s)</label><input type="number" id="rangeStart" min="0" step="0.01" value="0" /></div><div><label for="rangeEnd">End (s)</label><input type="number" id="rangeEnd" min="0" step="0.01" value="2" /></div></div>
          <div class="export-summary"><span id="exportSummary">6 frames · 3 fps · 512 × 512</span><span id="exportType">PNG + SWIFT</span></div>
          <button id="export" class="primary">Export animation <span aria-hidden="true">↗</span></button><button id="cancel" hidden>Cancel export</button>
        </div>
      </div>
      <div class="status" role="status" aria-live="polite" id="status">Ready. Try the demo or open your animated GLB.</div>
    </div>
  </main>`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => $<HTMLInputElement>(id);
const select = (id: string) => $<HTMLSelectElement>(id);
const status = (message: string, error = false) => { $('status').textContent = message; $('status').classList.toggle('error', error); };
let studio: Studio;
let filename = 'Studio robot';
let cancel = false;
let busy = false;
let customExportName = false;
let downloadURL: string | undefined;

try { studio = new Studio($<HTMLCanvasElement>('viewport')); }
catch (error) {
  status(`The 3D viewport could not start. This tool needs a browser with WebGL 2 enabled. ${String(error)}`, true);
  document.querySelectorAll('button, input, select').forEach(el => (el as HTMLInputElement).disabled = true);
  throw error;
}

function exportName() { return safeName(input('exportName').value.trim() || filename + '_' + (studio.clips[studio.clipIndex]?.name || 'pose')); }
function outputSize() { return studio.look.resolution * Number(select('outputSize').value); }
function exportTimes() {
  if (!studio.clips.length) return [0];
  const start = Number(input('rangeStart').value), end = Number(input('rangeEnd').value);
  if (end > studio.duration + 1e-6) throw new Error('The export range extends beyond the selected clip.');
  return sampleTimes(start, end, studio.fps);
}
function updateExport() {
  const gif = select('exportFormat').value === 'gif';
  const pngs = select('exportFormat').value === 'pngs';
  $('exportDescription').textContent = gif
    ? 'Looping GIF with transparent background and crisp palette colors. Same camera. Same look.'
    : pngs ? 'Transparent PNG sequence in a named folder. Same camera, palette, and selected frame rate.'
    : 'Transparent PNG sequence, texture atlas folder, and Swift playback code. Same camera. Same look.';
  const name = exportName();
  $('exportNameHint').textContent = gif ? `${name}.gif` : `${name}.zip → ${name}${pngs ? '' : '.atlas'} / ${name}_0000.png`;
  $('exportType').textContent = gif ? 'LOOPING GIF' : pngs ? 'PNG SEQUENCE' : 'PNG + SWIFT';
  $('export').textContent = gif ? 'Export GIF ↗' : pngs ? 'Export PNGs ↗' : 'Export SpriteKit ↗';
  const grid = studio.look.resolution;
  for (const option of select('outputSize').options) {
    const size = grid * Number(option.value);
    option.textContent = `${option.value}× · ${size} px`;
    option.disabled = size > 2048;
  }
  if (outputSize() > 2048) select('outputSize').value = '4';
  try {
    const count = exportTimes().length;
    const size = outputSize();
    // Avoid queuing hundreds of very large RGBA images in a browser tab.
    if (count * size * size > 100_000_000) throw new Error('Reduce the output size or animation range (100 megapixel export limit).');
    $('exportSummary').textContent = `${count} frame${count !== 1 ? 's' : ''} · ${studio.fps} fps · ${size} × ${size}`;
    $<HTMLButtonElement>('export').disabled = busy;
  } catch (error) {
    $('exportSummary').textContent = (error as Error).message;
    $<HTMLButtonElement>('export').disabled = true;
  }
}
function syncModel() {
  $('modelName').textContent = filename;
  $('viewTitle').textContent = filename;
  select('clip').replaceChildren();
  const clips = studio.clips.length ? studio.clips : [{ name: 'Static pose', duration: 1 }];
  clips.forEach((clip, index) => select('clip').add(new Option(clip.name || `Clip ${index + 1}`, String(index))));
  syncClip();
}
function syncClip() {
  if (!customExportName) input('exportName').value = safeName(filename + '_' + (studio.clips[studio.clipIndex]?.name || 'pose'));
  input('timeline').max = String(studio.duration);
  input('rangeStart').value = '0';
  input('rangeEnd').value = String(Number(studio.duration.toFixed(6)));
  input('rangeEnd').max = String(studio.duration);
  input('rangeStart').max = String(studio.duration);
  input('rangeStart').disabled = input('rangeEnd').disabled = !studio.clips.length;
  $('clipInfo').textContent = studio.clips.length ? `${studio.clips.length} clip${studio.clips.length > 1 ? 's' : ''} · ${studio.duration.toFixed(2)} seconds` : 'No animation clips. Export a single sprite.';
  updateExport();
}
function setBusy(value: boolean) {
  busy = value;
  document.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button, input, select').forEach(el => { if (el.id !== 'cancel') el.disabled = value; });
  studio.controls.enabled = !value;
  if (!value) { input('rangeStart').disabled = input('rangeEnd').disabled = !studio.clips.length; updateExport(); }
}

async function loadFile(file?: File) {
  if (!file || busy) return;
  if (!file.name.toLowerCase().endsWith('.glb')) return status('Choose a .glb file with embedded textures and buffers.', true);
  if (file.size > 150 * 1024 * 1024) return status('This prototype supports GLB files up to 150 MB.', true);
  setBusy(true); status(`Opening ${file.name}…`);
  try {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength < 12 || new DataView(buffer).getUint32(0, true) !== 0x46546c67) throw new Error('This file is not a valid binary glTF (GLB).');
    await studio.load(buffer);
    filename = file.name.replace(/\.glb$/i, '');
    syncModel();
    status(`Opened ${file.name}. Position the camera, choose a look, then export.`);
  } catch (error) { status(`Could not open this model: ${(error as Error).message}`, true); }
  finally { setBusy(false); input('file').value = ''; }
}
input('file').addEventListener('change', () => void loadFile(input('file').files?.[0]));
for (const event of ['dragenter', 'dragover']) document.addEventListener(event, e => { e.preventDefault(); $('dropzone').classList.add('dragging'); });
document.addEventListener('dragleave', e => { if (!(e as DragEvent).relatedTarget) $('dropzone').classList.remove('dragging'); });
document.addEventListener('drop', e => { e.preventDefault(); $('dropzone').classList.remove('dragging'); void loadFile(e.dataTransfer?.files[0]); });
$('demo').addEventListener('click', () => { studio.demo(); filename = 'Studio robot'; syncModel(); status('Demo loaded. Try orbiting the camera and changing the pixel grid.'); });
select('clip').addEventListener('change', () => { studio.selectClip(Number(select('clip').value)); syncClip(); });
for (const id of ['paletteSize', 'saturation', 'warmth', 'resolution', 'simplify', 'shadeBands', 'ink', 'exposure', 'outline']) {
  $(id).addEventListener('input', () => {
    studio.look = {
      paletteSize: Number(select('paletteSize').value), saturation: Number(input('saturation').value) / 100, warmth: Number(input('warmth').value) / 100,
      resolution: Number(select('resolution').value), simplify: Number(input('simplify').value) / 100,
      shadeBands: Number(select('shadeBands').value), ink: Number(input('ink').value) / 100,
      exposure: Number(input('exposure').value) / 100, outline: input('outline').checked,
    };
    syncPalette();
    $('resolutionValue').textContent = `${studio.look.resolution} × ${studio.look.resolution}`;
    $('gridTag').textContent = `${studio.look.resolution} PX`;
    $('simplifyValue').textContent = `${Math.round(studio.look.simplify * 100)}%`;
    $('inkValue').textContent = `${Math.round(studio.look.ink * 100)}%`;
    $('exposureValue').textContent = studio.look.exposure.toFixed(2);
    updateExport();
  });
}
function syncPalette() {
  $('paletteCount').textContent = `${studio.palette.length} colors`;
  $('paletteSwatches').innerHTML = studio.palette.map(color => `<span style="background:${color}" title="${color}"></span>`).join('');
  $('saturationValue').textContent = `${Math.round(studio.look.saturation * 100)}%`;
  $('warmthValue').textContent = `${Math.round(studio.look.warmth * 100)}`;
}
$('resetPalette').addEventListener('click', () => {
  select('paletteSize').value = '26'; input('saturation').value = '100'; input('warmth').value = '0';
  select('paletteSize').dispatchEvent(new Event('input'));
});
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button => button.addEventListener('click', () => studio.view(button.dataset.view!)));
$('fit').addEventListener('click', () => studio.fit());
function syncPlay() { $('play').textContent = studio.playing ? 'Ⅱ' : '▶'; $('play').setAttribute('aria-label', studio.playing ? 'Pause animation' : 'Play animation'); }
$('play').addEventListener('click', () => { studio.playing = !studio.playing; syncPlay(); });
input('stepped').addEventListener('change', () => { studio.stepped = input('stepped').checked; });
input('timeline').addEventListener('input', () => { studio.playing = false; studio.time = Number(input('timeline').value); syncPlay(); });
studio.onTick = time => {
  input('timeline').value = String(time);
  $('time').textContent = `${time.toFixed(2)} / ${studio.duration.toFixed(2)} s`;
};
select('fps').addEventListener('input', () => {
  studio.fps = Number(select('fps').value);
  $('previewRate').textContent = `Preview at ${studio.fps} fps`;
  updateExport();
});
input('exportName').addEventListener('input', () => { customExportName = !!input('exportName').value.trim(); updateExport(); });
for (const id of ['exportFormat', 'outputSize', 'rangeStart', 'rangeEnd']) $(id).addEventListener('input', updateExport);

function download(blob: Blob, name: string) {
  if (downloadURL) URL.revokeObjectURL(downloadURL);
  downloadURL = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = downloadURL; a.download = name;
  document.body.append(a); a.click(); a.remove();
}
const frameBlob = () => new Promise<Blob>((resolve, reject) => studio.renderer.domElement.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode PNG.')), 'image/png'));
const zipFiles = (files: Record<string, Uint8Array>) => new Promise<Uint8Array>((resolve, reject) => zip(files, { level: 0 }, (error, data) => error ? reject(error) : resolve(data)));
$('cancel').addEventListener('click', () => { cancel = true; status('Cancelling export…'); });
$('export').addEventListener('click', async () => {
  let times: number[];
  try { times = exportTimes(); } catch (error) { return status((error as Error).message, true); }
  const size = outputSize();
  const isGif = select('exportFormat').value === 'gif';
  const isPngs = select('exportFormat').value === 'pngs';
  const name = exportName();
  const oldTime = studio.time;
  const oldSize = studio.renderer.domElement.width;
  cancel = false;
  studio.exporting = true;
  setBusy(true);
  $('cancel').hidden = false;
  try {
    const files: Record<string, Uint8Array> = {};
    const gif = isGif ? createGif(studio.look.resolution, Number(select('outputSize').value), studio.palette, studio.fps) : undefined;
    const manifest = {
      name, fps: studio.fps, frameCount: times.length, canvas: { width: size, height: size },
      sourceClip: studio.clips[studio.clipIndex]?.name || null, sourceDuration: studio.duration,
      start: times[0], end: studio.clips.length ? Number(input('rangeEnd').value) : 0,
      playbackDuration: times.length / studio.fps, anchorPoint: { x: 0.5, y: 0.5 },
      camera: studio.cameraData(), look: { ...studio.look }, renderer: 'pixel-art-v1', palette: [...studio.palette],
      frames: times.map((time, i) => ({ file: `${name}_${String(i).padStart(4, '0')}.png`, time })),
    };
    for (let i = 0; i < times.length; i++) {
      if (cancel) throw new Error('Export cancelled.');
      studio.pose(times[i]);
      studio.render(size);
      const pixels = studio.validateFrame();
      if (gif) gif.addFrame(pixels);
      else files[`${name}${isPngs ? '' : '.atlas'}/${manifest.frames[i].file}`] = new Uint8Array(await (await frameBlob()).arrayBuffer());
      status(`Rendering frame ${i + 1} of ${times.length}…`);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (cancel) throw new Error('Export cancelled.');
    if (gif) {
      download(new Blob([gif.finish() as BlobPart], { type: 'image/gif' }), `${name}.gif`);
      status(`Exported looping GIF: ${times.length} frame${times.length !== 1 ? 's' : ''}, ${size} × ${size}, ${studio.fps} fps with transparent background.`);
      return;
    }
    if (!isPngs) {
    files[`${name}.json`] = strToU8(JSON.stringify(manifest, null, 2));
    files[`${name}.swift`] = strToU8(spriteKitSource(name, times.length, size, studio.fps));
    files[`${name}_README.txt`] = strToU8(`Retro Sprite Studio\n\nAdd ${name}.atlas to your Xcode project and ensure target membership is enabled. Use ${name}.swift to create the sprite.\n\nFrames are sampled at ${studio.fps} fps, starting at the selected range start. The range end is exclusive. A partial final interval is rounded up to one full frame. PNGs are not trimmed, so the camera and anchor remain constant. Texture filtering should be nearest.\n\nCamera and rendering settings are recorded in ${name}.json.\n`);
    }
    status(isPngs ? 'Packaging PNG sequence…' : 'Packaging atlas and Swift code…');
    const bytes = await zipFiles(files);
    if (cancel) throw new Error('Export cancelled.');
    download(new Blob([bytes as BlobPart], { type: 'application/zip' }), `${name}.zip`);
    status(`Exported ${times.length} transparent frame${times.length !== 1 ? 's' : ''} at ${studio.fps} fps.${isPngs ? ` PNGs are in the ${name} folder inside the ZIP.` : ' Add the .atlas folder to your Xcode target.'}`);
  } catch (error) { status((error as Error).message, !cancel); }
  finally {
    studio.time = oldTime; studio.pose(oldTime); studio.render(oldSize);
    studio.exporting = false;
    $('cancel').hidden = true;
    setBusy(false);
  }
});
syncModel();
