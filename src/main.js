// Rayu 3D Mascot — scene bootstrap, action playback, UI wiring, WebM/PNG export, QA hooks.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/controls/OrbitControls.js';
import { loadMascot, resetRig } from './model.js';
import { ACTIONS, ACTION_GROUPS, applyAction, applyFace, blinkFactor } from './actions.js';
import { fitInk } from './look.js';

const $ = (sel) => document.querySelector(sel);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = (n, m) => ((n % m) + m) % m;

// ------------------------------------------------------------------ renderer
const stage = $('#stage');
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
const pixelRatio = () => clamp(window.devicePixelRatio || 1, 1.5, 2); // a little finer than 1:1 keeps the ink lines smooth
renderer.setPixelRatio(pixelRatio());
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 2.6;
controls.maxDistance = 13;
controls.maxPolarAngle = Math.PI * 0.56;
controls.autoRotateSpeed = 1.6;
controls.target.set(0, 1.62, 0);

const VIEWS = {
  hero: { pos: [2.70, 2.05, 6.95], target: [0.10, 1.66, 0] }, // same angle as the reference picture
  front: { pos: [0, 1.85, 7.45], target: [0, 1.66, 0] },
  back: { pos: [-0.9, 2.1, -7.2], target: [0, 1.62, 0] },
  left: { pos: [7.2, 1.9, 0.35], target: [0, 1.62, -0.1] },
  right: { pos: [-7.2, 1.9, 0.35], target: [0, 1.62, -0.1] },
  closeup: { pos: [1.35, 2.52, 3.35], target: [0.02, 2.36, 0.12] },
  torso: { pos: [0.9, 1.72, 3.3], target: [0, 1.55, 0.05] },
  q34: { pos: [4.75, 2.1, 5.45], target: [0, 1.62, 0] },
};

// ------------------------------------------------------------------ lights
const hemi = new THREE.HemisphereLight(0xf4fbff, 0x8a9bc8, 1.05);
scene.add(hemi);
const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
keyLight.position.set(3.2, 5.0, 4.6);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xbfe4ff, 0.85);
fillLight.position.set(-4.5, 2.4, 2.8);
scene.add(fillLight);
const rimLight = new THREE.DirectionalLight(0x9fdcff, 0.9);
rimLight.position.set(-1.5, 3.2, -5.0);
scene.add(rimLight);

// ------------------------------------------------------------------ ground shadow: a soft oval a little wider than the feet
const ground = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 127);
  grad.addColorStop(0, 'rgba(62,92,140,0.46)');
  grad.addColorStop(0.62, 'rgba(62,92,140,0.36)');
  grad.addColorStop(0.86, 'rgba(62,92,140,0.13)');
  grad.addColorStop(1, 'rgba(62,92,140,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.5), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, 0.004, 0.06);
  m.renderOrder = -1;
  scene.add(m);
  return m;
})();

// ------------------------------------------------------------------ mascot (arrives after the page, see "boot")
let root, rig, extras;

// ------------------------------------------------------------------ state
let recordingBusy = false;
const state = {
  action: ACTIONS[0],
  time: 0,
  clock: 0,
  blinkTime: 0,
  playing: true,
  loop: true,
  speed: 1,
  bg: 'light',
  recEnd: null,
  recResolve: null,
  draggingTimeline: false,
};

const FIT = 0.9; // width : height that shows the whole fox; narrower stages (phones) step back
let lastView = 'hero';
function setView(name) {
  const v = VIEWS[name] || VIEWS.hero;
  lastView = name;
  controls.target.set(v.target[0], v.target[1], v.target[2]);
  camera.position.set(v.pos[0], v.pos[1], v.pos[2]).sub(controls.target).multiplyScalar(Math.max(1, FIT / camera.aspect)).add(controls.target);
  controls.update();
}
controls.addEventListener('start', () => { lastView = null; }); // from here on the visitor holds the camera

function resize() {
  const w = Math.max(2, stage.clientWidth);
  const h = Math.max(2, stage.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (lastView && camera.aspect < FIT) setView(lastView);
}
new ResizeObserver(() => { if (!recordingBusy) resize(); }).observe(stage);

// ------------------------------------------------------------------ soft change from one clip to the next
const fade = { left: 0, time: 0.22, q: [], p: [], face: [] };
function keepPose() {
  if (!rig || !state.playing) return;
  rig.poseNodes.forEach((n, i) => {
    (fade.q[i] ||= new THREE.Quaternion()).copy(n.quaternion);
    (fade.p[i] ||= new THREE.Vector3()).copy(n.position);
  });
  fade.face = [...rig.faceWeights];
  fade.left = fade.time;
}
function blendPose(dt) {
  if (fade.left <= 0) return;
  fade.left -= dt;
  const x = clamp(fade.left / fade.time, 0, 1), k = x * x * (3 - 2 * x);
  rig.poseNodes.forEach((n, i) => {
    n.quaternion.slerp(fade.q[i], k);
    n.position.lerp(fade.p[i], k);
  });
  fade.face.forEach((w, i) => { rig.faceWeights[i] += (w - rig.faceWeights[i]) * k; });
}

// ------------------------------------------------------------------ frame evaluation
function evalFrame(dt) {
  const A = state.action;
  state.time += dt * state.speed;
  if (state.recEnd != null) {
    // recording drives its own single pass
    state.loop = false;
    if (state.time >= state.recEnd) {
      state.time = state.recEnd;
      const res = state.recResolve;
      state.recEnd = null;
      state.recResolve = null;
      if (res) res();
    }
  }
  const t = state.loop ? mod(state.time, A.dur) : Math.min(state.time, A.dur);
  const st = applyAction(A, t, rig, resetRig);
  // layered blinking
  state.blinkTime += dt;
  applyFace(rig, st, st.eyeOpen <= 0.25 ? 0 : 1 - blinkFactor(state.blinkTime, 0));
  blendPose(dt);
  state.clock += dt;
  return t;
}

function renderOnce() {
  controls.update();
  fitInk(camera, renderer.domElement.height);
  renderer.render(scene, camera);
}

let lastTs = performance.now();
function tick(ts) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  if (state.playing) evalFrame(dt);
  renderOnce();
  updateHud(dt);
}

// ------------------------------------------------------------------ static evaluation (QA / seek)
function renderStatic(t, blink = 0) {
  state.playing = false;
  state.time = t;
  state.blinkTime = 0;
  state.loop = true;
  const A = state.action;
  const tt = mod(t, A.dur);
  const st = applyAction(A, tt, rig, resetRig);
  applyFace(rig, st, blink);
  renderOnce();
}

// ------------------------------------------------------------------ UI: action list
const listEl = $('#actions');
const actionButtons = new Map();
for (const grpName of ACTION_GROUPS) {
  const head = document.createElement('div');
  head.className = 'group-head';
  head.innerHTML = `<span>${grpName}</span><i>${ACTIONS.filter((a) => a.group === grpName).length}</i>`;
  listEl.appendChild(head);
  for (const a of ACTIONS.filter((x) => x.group === grpName)) {
    const btn = document.createElement('button');
    btn.className = 'act';
    btn.dataset.id = a.id;
    btn.innerHTML = `<span class="ico">${a.icon}</span><span class="txt"><b>${a.title}</b><i>${a.dur.toFixed(2)}s · loop · sticker ${a.refs.map((r) => '#' + r).join(' ')}</i></span><span class="play-dot"></span>`;
    btn.addEventListener('click', () => {
      selectAction(a.id);
      state.playing = true;
      syncTransport();
    });
    listEl.appendChild(btn);
    actionButtons.set(a.id, btn);
  }
}

const nowIcon = $('#nowIcon');
const nowTitle = $('#nowTitle');
const nowMeta = $('#nowMeta');
const progressBar = $('#progressBar');
const timeline = $('#timeline');
const timeLabel = $('#timeLabel');

function selectAction(id, { silent = false } = {}) {
  const a = ACTIONS.find((x) => x.id === id);
  if (!a) return;
  keepPose();
  state.action = a;
  state.time = 0;
  state.blinkTime = 0;
  for (const [k, btn] of actionButtons) btn.classList.toggle('active', k === id);
  if (nowIcon) nowIcon.textContent = a.icon;
  if (nowTitle) nowTitle.textContent = a.title;
  if (nowMeta) nowMeta.textContent = `${a.dur.toFixed(2)}s · ${a.loop ? 'seamless loop' : 'one-shot'} · inspired by sticker ${a.refs.map((r) => '#' + r).join(', ')}`;
  if (!silent) {
    const el = actionButtons.get(id);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function syncTransport() {
  const btn = $('#btnPlay');
  if (btn) btn.innerHTML = state.playing ? '⏸ <span>Pause</span>' : '▶ <span>Play</span>';
}

let lastHudUpdate = 0;
function updateHud(dt) {
  const A = state.action;
  const t = state.loop ? mod(state.time, A.dur) : Math.min(state.time, A.dur);
  if (progressBar) progressBar.style.width = `${(t / A.dur) * 100}%`;
  if (timeline && !state.draggingTimeline) timeline.value = String(Math.round((t / A.dur) * 1000));
  if (timeLabel) timeLabel.textContent = `${t.toFixed(2)} / ${A.dur.toFixed(2)}s`;
}

// ------------------------------------------------------------------ UI: transport / background / camera
$('#btnPlay')?.addEventListener('click', () => {
  state.playing = !state.playing;
  syncTransport();
});
$('#btnRestart')?.addEventListener('click', () => {
  state.time = 0;
  state.blinkTime = 0;
  state.playing = true;
  syncTransport();
});
$('#btnPrev')?.addEventListener('click', () => stepAction(-1));
$('#btnNext')?.addEventListener('click', () => stepAction(+1));
function stepAction(dir) {
  const i = ACTIONS.findIndex((a) => a.id === state.action.id);
  const n = ACTIONS[(i + dir + ACTIONS.length) % ACTIONS.length];
  selectAction(n.id);
  state.playing = true;
  syncTransport();
}
$('#chkLoop')?.addEventListener('change', (e) => {
  state.loop = e.target.checked;
});
$('#chkRotate')?.addEventListener('change', (e) => {
  controls.autoRotate = e.target.checked;
});
$('#speedSel')?.addEventListener('change', (e) => {
  state.speed = parseFloat(e.target.value) || 1;
});

// background segmented control
function setBackground(mode) {
  state.bg = mode;
  document.body.dataset.bg = mode;
  document.querySelectorAll('#bgSeg button').forEach((b) => b.classList.toggle('on', b.dataset.bg === mode));
}
document.querySelectorAll('#bgSeg button').forEach((b) => {
  b.addEventListener('click', () => setBackground(b.dataset.bg));
});

// camera view menu
document.querySelectorAll('[data-view]').forEach((b) => {
  b.addEventListener('click', () => setView(b.dataset.view));
});

// timeline scrub
if (timeline) {
  timeline.addEventListener('input', () => {
    state.draggingTimeline = true;
    state.playing = false;
    const A = state.action;
    state.time = (parseInt(timeline.value, 10) / 1000) * A.dur;
    state.blinkTime = 0;
    fade.left = 0;
    if (rig) evalFrame(0); // the fox follows the handle
    syncTransport();
  });
  timeline.addEventListener('change', () => {
    state.draggingTimeline = false;
  });
}

// keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.code === 'Space') {
    e.preventDefault();
    state.playing = !state.playing;
    syncTransport();
  } else if (e.code === 'ArrowRight') stepAction(1);
  else if (e.code === 'ArrowLeft') stepAction(-1);
  else if (/^[1-9]$/.test(e.key)) {
    const a = ACTIONS[parseInt(e.key, 10) - 1];
    if (a) {
      selectAction(a.id);
      state.playing = true;
      syncTransport();
    }
  }
});

// ------------------------------------------------------------------ export: WebM & PNG
function pickMime() {
  const cands = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  for (const m of cands) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

// ---- minimal EBML helper: Chrome's MediaRecorder writes WebM without a Duration element.
// Insert/patch Segment>Info>Duration so exported clips report a proper length in players. ----
function readVint(buf, pos, isId) {
  const first = buf[pos];
  if (first === undefined || first === 0) return null;
  let len = 1;
  let mask = 0x80;
  while (mask && !(first & mask)) { mask >>= 1; len++; }
  if (len > 8 || pos + len > buf.length) return null;
  let val = isId ? first : first & (mask - 1);
  let allOnes = !isId && (first & (mask - 1)) === (mask - 1);
  for (let i = 1; i < len; i++) {
    val = val * 256 + buf[pos + i];
    if (buf[pos + i] !== 0xff) allOnes = false;
  }
  return { value: val, len, unknown: allOnes };
}
function writeVintSize(n, len) {
  const out = new Uint8Array(len);
  let v = n;
  for (let i = len - 1; i >= 0; i--) { out[i] = v % 256; v = Math.floor(v / 256); }
  out[0] |= 0x80 >> (len - 1);
  return out;
}
async function patchWebmDuration(blob, durationMs) {
  try {
    const buf = new Uint8Array(await blob.arrayBuffer());
    // EBML header
    let p = 0;
    const hdr = readVint(buf, p, true);
    if (!hdr || hdr.value !== 0x1a45dfa3) return blob;
    const hdrSize = readVint(buf, p + hdr.len, false);
    p = p + hdr.len + hdrSize.len + hdrSize.value;
    // Segment
    const seg = readVint(buf, p, true);
    if (!seg || seg.value !== 0x18538067) return blob;
    const segSize = readVint(buf, p + seg.len, false);
    if (!segSize || !segSize.unknown) return blob; // only patch streamed (unknown-size) segments
    let q = p + seg.len + segSize.len;
    while (q < buf.length) {
      const el = readVint(buf, q, true);
      if (!el) break;
      const sz = readVint(buf, q + el.len, false);
      if (!sz || sz.unknown) break;
      const dataStart = q + el.len + sz.len;
      const dataEnd = dataStart + sz.value;
      if (el.value === 0x1549a966) {
        // Info: look for existing Duration (0x4489)
        let r = dataStart;
        let durPos = -1, durLen = 0;
        while (r < dataEnd) {
          const ce = readVint(buf, r, true);
          if (!ce) break;
          const cs = readVint(buf, r + ce.len, false);
          if (!cs || cs.unknown) break;
          const cdStart = r + ce.len + cs.len;
          if (ce.value === 0x4489) { durPos = cdStart; durLen = cs.value; break; }
          r = cdStart + cs.value;
        }
        if (durPos >= 0) {
          // overwrite existing duration element payload (big-endian float)
          const copy = buf.slice();
          const dv = new DataView(copy.buffer);
          if (durLen === 8) dv.setFloat64(durPos, durationMs);
          else if (durLen === 4) dv.setFloat32(durPos, durationMs);
          return new Blob([copy], { type: blob.type });
        }
        // build a new Duration element (8-byte float) and append inside Info
        const durEl = new Uint8Array(11);
        durEl[0] = 0x44; durEl[1] = 0x89; durEl[2] = 0x88;
        new DataView(durEl.buffer).setFloat64(3, durationMs);
        const newContent = new Uint8Array(sz.value + 11);
        newContent.set(buf.subarray(dataStart, dataEnd), 0);
        newContent.set(durEl, sz.value);
        const newSizeBytes = writeVintSize(newContent.length, sz.len);
        const head = buf.subarray(0, q + el.len);
        const tailStart = dataEnd;
        const outBuf = new Uint8Array(head.length + newSizeBytes.length + newContent.length + (buf.length - tailStart));
        let o = 0;
        outBuf.set(head, o); o += head.length;
        outBuf.set(newSizeBytes, o); o += newSizeBytes.length;
        outBuf.set(newContent, o); o += newContent.length;
        outBuf.set(buf.subarray(tailStart), o);
        return new Blob([outBuf], { type: blob.type });
      }
      q = dataEnd;
    }
    return blob;
  } catch (err) {
    console.warn('WebM duration patch skipped:', err);
    return blob;
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** On a narrow stage the camera stands further back (see setView); a square picture does not need that. */
const squareStep = () => clamp(camera.aspect / FIT, 0.5, 1);

async function recordAction(actionId, opts = {}) {
  const size = opts.size || 512;
  const loops = opts.loops || 1;
  const fps = opts.fps || 30;
  const A = ACTIONS.find((a) => a.id === actionId);
  if (!A) throw new Error(`unknown action: ${actionId}`);
  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) throw new Error('MediaRecorder / captureStream not supported in this browser');

  // save state
  const save = {
    pos: camera.position.clone(),
    target: controls.target.clone(),
    aspect: camera.aspect,
    time: state.time,
    playing: state.playing,
    loop: state.loop,
    bg: state.bg,
    actionId: state.action.id,
    autoRotate: controls.autoRotate,
    pr: renderer.getPixelRatio(),
  };
  controls.autoRotate = false;
  if (opts.background) setBackground(opts.background);
  selectAction(actionId, { silent: true });

  // square framing: same height as on the stage
  camera.position.sub(controls.target).multiplyScalar(squareStep()).add(controls.target);
  camera.aspect = 1;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  controls.update();

  state.time = 0;
  state.blinkTime = 0;
  state.loop = false;
  state.playing = true;
  state.speed = 1;
  fade.left = 0; // the clip starts exactly on its first frame

  const stream = canvas.captureStream(fps);
  const mime = pickMime();
  let rec;
  try {
    rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: Math.max(3_000_000, size * size * 8) });
  } catch (err) {
    rec = new MediaRecorder(stream);
  }
  const chunks = [];
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  const stopped = new Promise((res) => (rec.onstop = res));
  rec.start(100);

  const endAt = A.dur * loops;
  await new Promise((res) => {
    state.recEnd = endAt;
    state.recResolve = res;
    state.playing = true;
  });
  // let the last frame land in the encoder
  await new Promise((r) => setTimeout(r, 80));
  rec.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  let blob = new Blob(chunks, { type: mime || 'video/webm' });
  blob = await patchWebmDuration(blob, Math.round(endAt * 1000));

  // restore
  renderer.setPixelRatio(save.pr);
  resize();
  camera.position.copy(save.pos);
  controls.target.copy(save.target);
  camera.aspect = save.aspect;
  camera.updateProjectionMatrix();
  controls.autoRotate = save.autoRotate;
  state.loop = save.loop;
  state.playing = save.playing;
  state.speed = 1;
  selectAction(save.actionId, { silent: true });
  state.time = save.time;
  if (opts.background) setBackground(save.bg);
  evalFrame(0); // back to the pose from before
  controls.update();
  return { blob, mime, bytes: blob.size, size, loops, dur: endAt, action: actionId };
}

$('#btnRecord')?.addEventListener('click', async () => {
  if (recordingBusy) return;
  const btn = $('#btnRecord');
  const sizeSel = $('#selSize');
  const size = parseInt(sizeSel?.value || '512', 10);
  const loops = parseFloat($('#selLoops')?.value || '1');
  recordingBusy = true;
  state.playing = false;
  btn.classList.add('rec');
  btn.innerHTML = '● <span>Recording…</span>';
  try {
    const r = await recordAction(state.action.id, { size, loops });
    const blob = new Blob([r.blob], { type: 'video/webm' });
    window.__mascot.lastRecord = { bytes: r.bytes, mime: r.mime, size: r.size, dur: r.dur, action: r.action };
    downloadBlob(blob, `rayu-${r.action}-${r.size}.webm`);
    flashToast(`Saved rayu-${r.action}-${r.size}.webm (${(r.bytes / 1024).toFixed(0)} KB)`);
  } catch (err) {
    console.error(err);
    flashToast(`Recording failed: ${err.message}`);
  } finally {
    recordingBusy = false;
    btn.classList.remove('rec');
    btn.innerHTML = '● <span>Record WebM</span>';
    syncTransport();
  }
});

/** The current frame as a square PNG with a transparent background: drawn twice as large, then scaled down. */
function stillPng(size = 1024) {
  const save = { pos: camera.position.clone(), aspect: camera.aspect, pr: renderer.getPixelRatio() };
  camera.position.sub(controls.target).multiplyScalar(squareStep()).add(controls.target);
  camera.lookAt(controls.target);
  camera.aspect = 1;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(2);
  renderer.setSize(size, size, false);
  fitInk(camera, size * 2);
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, size, size);
  renderer.setPixelRatio(save.pr);
  renderer.setSize(Math.max(2, stage.clientWidth), Math.max(2, stage.clientHeight), false);
  camera.aspect = save.aspect;
  camera.position.copy(save.pos);
  camera.updateProjectionMatrix();
  renderOnce();
  return new Promise((res) => out.toBlob(res, 'image/png'));
}
$('#btnPng')?.addEventListener('click', async () => {
  const blob = await stillPng();
  if (blob) downloadBlob(blob, `rayu-${state.action.id}-still.png`);
});

const toastEl = $('#toast');
let toastTimer = 0;
function flashToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
}

// ------------------------------------------------------------------ boot
setView('hero');
resize();
selectAction(state.action.id, { silent: true });
syncTransport();
setBackground('light');

const loader = $('#loading');
({ root, rig, extras } = await loadMascot(new URL('../assets/rayu.glb', import.meta.url).href, (p) => {
  if (loader) loader.style.setProperty('--p', p.toFixed(3));
}).catch((err) => {
  if (loader) loader.classList.add('failed');
  throw err;
}));
scene.add(root);
state.blinkTime = 0;
evalFrame(0);
renderOnce();
requestAnimationFrame((ts) => {
  lastTs = ts;
  tick(ts);
});
document.body.classList.add('ready');

// ------------------------------------------------------------------ QA / automation API
window.__mascot = {
  actions: () => ACTIONS.map((a) => ({ id: a.id, title: a.title, icon: a.icon, group: a.group, dur: a.dur, refs: a.refs })),
  groups: ACTION_GROUPS,
  current: () => state.action.id,
  setAction(id) {
    selectAction(id);
    state.playing = false;
    state.loop = true;
    renderStatic(0);
  },
  seek(t, blink = 0) {
    state.playing = false;
    state.loop = true;
    renderStatic(t, blink);
  },
  play() {
    state.playing = true;
    syncTransport();
  },
  pause() {
    state.playing = false;
    syncTransport();
  },
  setLoop(v) {
    state.loop = !!v;
  },
  setView(name) {
    setView(name);
    renderOnce();
  },
  setCamera(px, py, pz, tx, ty, tz) {
    camera.position.set(px, py, pz);
    controls.target.set(tx, ty, tz);
    controls.update();
    renderOnce();
  },
  setBackground(mode) {
    setBackground(mode);
    renderOnce();
  },
  setAutoRotate(v) {
    controls.autoRotate = !!v;
  },
  recordAction,
  stillPng,
  lastRecord: null,
  rendererInfo: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    programs: renderer.info.programs ? renderer.info.programs.length : 0,
  }),
  screenshot: () => canvas.toDataURL('image/png'),
  rig,
  scene,
  camera,
  renderer,
  state,
  THREE,
};
