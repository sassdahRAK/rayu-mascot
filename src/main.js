// Rayu 3D Mascot — scene bootstrap, action playback, UI wiring, WebM/PNG export, QA hooks.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/controls/OrbitControls.js';
import { buildMascot, resetRig } from './model.js';
import { ACTIONS, ACTION_GROUPS, applyAction, blinkFactor } from './actions.js';

const $ = (sel) => document.querySelector(sel);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = (n, m) => ((n % m) + m) % m;

// ------------------------------------------------------------------ renderer
const stage = $('#stage');
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
  hero: { pos: [0.55, 2.02, 6.95], target: [0, 1.62, 0] },
  front: { pos: [0, 1.72, 7.1], target: [0, 1.62, 0] },
  back: { pos: [-0.4, 2.0, -7.1], target: [0, 1.62, 0] },
  left: { pos: [6.9, 1.9, 0.9], target: [0, 1.62, 0] },
  right: { pos: [-6.9, 1.9, 0.9], target: [0, 1.62, 0] },
  closeup: { pos: [0.55, 2.42, 3.35], target: [0, 2.28, 0.02] },
  torso: { pos: [0.5, 1.72, 3.3], target: [0, 1.55, 0.05] },
  q34: { pos: [4.4, 2.1, 5.4], target: [0, 1.62, 0] },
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

// ------------------------------------------------------------------ soft blob shadow
{
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 124);
  grad.addColorStop(0, 'rgba(10,22,60,0.55)');
  grad.addColorStop(0.55, 'rgba(10,22,60,0.28)');
  grad.addColorStop(1, 'rgba(10,22,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), mat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(0.12, 0.006, -0.05);
  blob.renderOrder = -1;
  scene.add(blob);
}

// ------------------------------------------------------------------ mascot
const { root, rig, extras } = buildMascot();
scene.add(root);

// "Zzz" sprites for the sleep clip
{
  const grp = new THREE.Group();
  grp.name = 'zzz';
  grp.visible = false;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.font = '900 92px "Arial Rounded MT Bold", "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#0b1638';
  ctx.strokeText('Z', 64, 68);
  ctx.fillStyle = '#8fe8f8';
  ctx.fillText('Z', 64, 68);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprites = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0 });
    const s = new THREE.Sprite(m);
    s.visible = false;
    s.renderOrder = 10;
    grp.add(s);
    sprites.push(s);
  }
  root.add(grp);
  rig.extras.zzzGroup = grp;
  rig.extras.zzz = sprites;
}

// ------------------------------------------------------------------ state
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

function setView(name) {
  const v = VIEWS[name] || VIEWS.hero;
  camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
  controls.target.set(v.target[0], v.target[1], v.target[2]);
  controls.update();
}

function resize() {
  const w = Math.max(2, stage.clientWidth);
  const h = Math.max(2, stage.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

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
  // layered breathing on top of every clip
  rig.spine.position.y += 0.004 * Math.sin(state.clock * 2.1);
  // layered blinking
  state.blinkTime += dt;
  const bf = st.eyeOpen <= 0.25 ? 1 : blinkFactor(state.blinkTime, 0);
  const eye = st.eyeOpen <= 0.25 ? st.eyeOpen : st.eyeOpen * bf;
  rig.eyeL.scale.y = eye;
  rig.eyeR.scale.y = eye;
  if (bf < 1 && st.eyeOpen > 0.25) {
    rig.browL.position.y -= (1 - bf) * 0.022;
    rig.browR.position.y -= (1 - bf) * 0.022;
  }
  state.clock += dt;
  return t;
}

function renderOnce() {
  controls.update();
  renderer.render(scene, camera);
}

let lastTs = performance.now();
function tick(ts) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  if (state.playing) evalFrame(dt);
  else if (state.forceEval) {
    state.forceEval = false;
  }
  renderOnce();
  updateHud(dt);
}

// ------------------------------------------------------------------ static evaluation (QA / seek)
function renderStatic(t) {
  state.playing = false;
  state.time = t;
  state.blinkTime = 0;
  state.loop = true;
  const A = state.action;
  const tt = mod(t, A.dur);
  const st = applyAction(A, tt, rig, resetRig);
  rig.eyeL.scale.y = st.eyeOpen;
  rig.eyeR.scale.y = st.eyeOpen;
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

  // square framing (pull back so the whole silhouette fits in 1:1)
  const stageAspect = Math.max(0.4, stage.clientWidth / Math.max(1, stage.clientHeight));
  const dir = camera.position.clone().sub(controls.target);
  const k = stageAspect > 1 ? Math.sqrt(stageAspect) * 0.97 : 1;
  camera.position.copy(controls.target).add(dir.multiplyScalar(k));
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
  controls.update();
  return { blob, mime, bytes: blob.size, size, loops, dur: endAt, action: actionId };
}

let recordingBusy = false;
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

$('#btnPng')?.addEventListener('click', () => {
  // re-render at 1024×1024 for a crisp still, then restore
  const savePr = renderer.getPixelRatio();
  const saveW = stage.clientWidth;
  const saveH = stage.clientHeight;
  const saveAspect = camera.aspect;
  const dir = camera.position.clone().sub(controls.target);
  const sa = saveW / Math.max(1, saveH);
  if (sa > 1) camera.position.copy(controls.target).add(dir.multiplyScalar(Math.sqrt(sa)));
  camera.aspect = 1;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(1);
  renderer.setSize(1024, 1024, false);
  controls.update();
  renderer.render(scene, camera);
  canvas.toBlob((blob) => {
    if (blob) downloadBlob(blob, `rayu-${state.action.id}-still.png`);
    renderer.setPixelRatio(savePr);
    resize();
    camera.aspect = saveAspect;
    camera.updateProjectionMatrix();
    camera.position.copy(controls.target).add(dir.multiplyScalar(sa > 1 ? 1 / Math.sqrt(sa) : 1));
    controls.update();
  }, 'image/png');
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
state.blinkTime = 0;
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
  seek(t) {
    state.playing = false;
    state.loop = true;
    renderStatic(t);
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
