// Procedural 3D model of the Rayu fox mascot, matched to mascot/rayu-mascot.png.
// Characters face +Z. Character-left is +X (viewer's right when viewed from the front).
import * as THREE from 'three';
import {
  PALETTE, toon, toonV, addMesh, group,
  G_ellipsoid, G_capsule, G_roundedBox, G_cyl, G_spike, G_tube, G_bar, G_flame, G_heart, paintGradient,
} from './util.js';

function extrudePoly(pts, depth = 0.02) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
}

function shieldShape(scale = 1) {
  const s = new THREE.Shape();
  const k = scale;
  s.moveTo(-0.105 * k, 0.125 * k);
  s.lineTo(0.105 * k, 0.125 * k);
  s.lineTo(0.105 * k, -0.005 * k);
  s.quadraticCurveTo(0.10 * k, -0.085 * k, 0, -0.14 * k);
  s.quadraticCurveTo(-0.10 * k, -0.085 * k, -0.105 * k, -0.005 * k);
  s.closePath();
  return s;
}

function capTube(parent, pts, r, mat, name) {
  // tube with spherical end caps so open ends are hidden
  const m = addMesh(parent, G_tube(pts, r, 8, 26), mat, { name });
  const a = new THREE.Vector3(...pts[0]);
  const b = new THREE.Vector3(...pts[pts.length - 1]);
  for (const p of [a, b]) {
    addMesh(parent, G_ellipsoid(r, r, r, 12, 10), mat, { pos: [p.x, p.y, p.z], outline: false });
  }
  return m;
}

/** Small ear/tuft ring helper: attaches spikes around a circle on the Y plane. */
function ringSpikes(parent, { y, radius, count, len, rad, gradStops, phase = 0, span = Math.PI * 2, tilt = 0.25, flat = 0.55 }) {
  for (let i = 0; i < count; i++) {
    const a = phase + (i / count) * span;
    const g = G_spike(len, rad, { flat });
    if (gradStops) paintGradient(g, gradStops, 'y');
    const m = addMesh(parent, g, gradStops ? toonV() : toon(PALETTE.blueDeep), {
      pos: [Math.sin(a) * radius, y, Math.cos(a) * radius],
      rot: [Math.cos(a) * tilt * 0.4, a, -Math.sin(a) * tilt],
      outline: 0.014,
    });
    m.userData.ring = true;
  }
}

export function buildMascot() {
  const rig = {};
  const extras = {};

  const root = group(null, 'root');
  rig.root = root;

  // ======================= HIPS =======================
  const hips = group(root, 'hips', [0, 1.04, 0]);
  rig.hips = hips;

  // pelvis block (white pants top, hidden partly by hoodie hem)
  addMesh(hips, G_roundedBox(0.50, 0.30, 0.36, 0.14, 4), toon(PALETTE.white), { pos: [0, -0.035, 0], name: 'pelvis' });

  // ======================= SPINE / TORSO =======================
  const spine = group(hips, 'spine', [0, 0, 0]);
  rig.spine = spine;

  const torso = group(spine, 'torso', [0, 0.46, 0]); // world y 1.50
  rig.torso = torso;

  const mNavy = toon(PALETTE.navy);
  const mNavyDark = toon(PALETTE.navyDark);
  const mWhite = toon(PALETTE.white);
  const mTeal = toon(PALETTE.teal);
  const mCyan = toon(PALETTE.cyan);
  const mBlue = toon(PALETTE.blue);
  const mSilver = toon(PALETTE.silver);

  // hoodie body
  addMesh(torso, G_roundedBox(0.78, 0.72, 0.46, 0.13, 5), mNavy, { name: 'hoodie_body' });

  // bright-blue upper chest chevron (two mirrored panels)
  {
    const ptsR = [[0.017, 0.30], [0.33, 0.30], [0.355, 0.215], [0.355, 0.075], [0.02, -0.075]];
    const ptsL = ptsR.map(([x, y]) => [-x, y]).reverse();
    const gR = extrudePoly(ptsR, 0.03);
    paintGradient(gR, [[0, 0x1663d8], [0.55, 0x2277ea], [1, 0x3b97f8]], 'y');
    addMesh(torso, gR, toonV(), { pos: [0, 0, 0.236], name: 'chest_panel_L', outline: 0 });
    const gL = extrudePoly(ptsL, 0.03);
    paintGradient(gL, [[0, 0x1663d8], [0.55, 0x2277ea], [1, 0x3b97f8]], 'y');
    addMesh(torso, gL, toonV(), { pos: [0, 0, 0.236], name: 'chest_panel_R', outline: 0 });
  }

  // zipper + pull
  addMesh(torso, G_roundedBox(0.036, 0.655, 0.035, 0.012, 2), mSilver, { pos: [0, 0.0, 0.263], name: 'zipper', outline: 0 });
  addMesh(torso, G_roundedBox(0.052, 0.095, 0.03, 0.012, 2), mSilver, { pos: [0, 0.235, 0.282], name: 'zipper_pull' });
  addMesh(torso, G_roundedBox(0.02, 0.05, 0.014, 0.006, 2), mNavyDark, { pos: [0, 0.235, 0.30], name: 'zipper_pull_hole', outline: 0 });

  // ribbed hem band
  addMesh(torso, G_roundedBox(0.83, 0.125, 0.50, 0.05, 3), mTeal, { pos: [0, -0.375, 0], name: 'hem_band' });
  for (const x of [-0.21, 0.21]) {
    addMesh(torso, G_roundedBox(0.078, 0.13, 0.035, 0.012, 2), mNavy, { pos: [x, -0.375, 0.243], outline: 0.01 });
  }
  for (const x of [-0.415, 0.415]) {
    addMesh(torso, G_roundedBox(0.03, 0.13, 0.10, 0.012, 2), mNavy, { pos: [x, -0.375, 0.0], outline: 0.01 });
  }

  // pocket welts
  addMesh(torso, G_roundedBox(0.036, 0.205, 0.032, 0.012, 2), mWhite, { pos: [-0.245, -0.17, 0.24], rot: [0, 0, 0.42], outline: 0.01 });
  addMesh(torso, G_roundedBox(0.036, 0.205, 0.032, 0.012, 2), mWhite, { pos: [0.245, -0.17, 0.24], rot: [0, 0, -0.42], outline: 0.01 });

  // ---- fox badge (character-left chest, +X) ----
  {
    const badge = group(torso, 'badge', [0.175, 0.115, 0.257], [0, 0.10, 0]);
    const outer = new THREE.ExtrudeGeometry(shieldShape(1), { depth: 0.024, bevelEnabled: false, curveSegments: 10 });
    outer.translate(0, 0, -0.006);
    addMesh(badge, outer, toon(0xeef5fc), { name: 'badge_border', outline: 0 });
    const inner = new THREE.ExtrudeGeometry(shieldShape(0.83), { depth: 0.024, bevelEnabled: false, curveSegments: 10 });
    inner.translate(0, 0, 0.004);
    addMesh(badge, inner, toon(0x1c46a0), { name: 'badge_field', outline: 0 });
    // cyan swoosh at the shield foot
    addMesh(badge, G_ellipsoid(0.062, 0.03, 0.012, 14, 10), mCyan, { pos: [-0.018, -0.075, 0.032], rot: [0, 0, -0.35], outline: 0 });
    // white fox silhouette (facing right)
    addMesh(badge, G_ellipsoid(0.045, 0.036, 0.014, 14, 10), mWhite, { pos: [0.004, 0.024, 0.038], outline: 0 });
    addMesh(badge, G_spike(0.075, 0.024, { flat: 0.35 }), mWhite, { pos: [-0.05, 0.04, 0.038], rot: [0, 0, 0.42], outline: 0 });
    addMesh(badge, G_spike(0.075, 0.024, { flat: 0.35 }), mWhite, { pos: [0.018, 0.045, 0.038], rot: [0, 0, -0.12], outline: 0 });
    addMesh(badge, G_ellipsoid(0.03, 0.017, 0.012, 10, 8), mWhite, { pos: [0.056, 0.0, 0.038], rot: [0, 0, -0.45], outline: 0 });
    addMesh(badge, G_ellipsoid(0.008, 0.008, 0.008, 8, 6), toon(0x11215a), { pos: [0.03, 0.03, 0.05], outline: 0 });
  }

  // ---- collar / hood ----
  addMesh(torso, G_bar([0.25, 0.355, -0.02], [0.06, 0.288, 0.16], 0.082), mNavy, { name: 'collar_L', outline: 0.02 });
  addMesh(torso, G_bar([-0.25, 0.355, -0.02], [-0.06, 0.288, 0.16], 0.082), mNavy, { name: 'collar_R', outline: 0.02 });
  addMesh(torso, G_bar([0.175, 0.372, 0.02], [0.034, 0.31, 0.14], 0.048), mTeal, { name: 'collar_inner_L', outline: 0.012 });
  addMesh(torso, G_bar([-0.175, 0.372, 0.02], [-0.034, 0.31, 0.14], 0.048), mTeal, { name: 'collar_inner_R', outline: 0.012 });
  addMesh(torso, G_ellipsoid(0.30, 0.15, 0.17), mNavy, { pos: [0, 0.315, -0.165], name: 'hood_back' });
  addMesh(torso, G_ellipsoid(0.23, 0.10, 0.12), mTeal, { pos: [0, 0.37, -0.09], name: 'hood_lining' });

  // white chest fur poking out of the collar
  {
    const g = G_spike(0.24, 0.08, { flat: 0.8 });
    addMesh(torso, g, mWhite, { pos: [0, 0.325, 0.175], rot: [2.72, 0, 0.06], name: 'chest_fur_c', outline: 0.015 });
    addMesh(torso, G_spike(0.19, 0.07, { flat: 0.8 }), mWhite, { pos: [0.092, 0.335, 0.155], rot: [2.7, 0, 0.32], outline: 0.014 });
    addMesh(torso, G_spike(0.19, 0.07, { flat: 0.8 }), mWhite, { pos: [-0.092, 0.335, 0.155], rot: [2.7, 0, -0.32], outline: 0.014 });
  }

  // white shoulder panels
  addMesh(torso, G_ellipsoid(0.132, 0.085, 0.15), mWhite, { pos: [0.382, 0.318, 0.0], rot: [0, 0, -0.42], name: 'shoulder_panel_L' });
  addMesh(torso, G_ellipsoid(0.132, 0.085, 0.15), mWhite, { pos: [-0.382, 0.318, 0.0], rot: [0, 0, 0.42], name: 'shoulder_panel_R' });
  // navy stripe over the shoulder panels
  addMesh(torso, G_roundedBox(0.2, 0.03, 0.05, 0.014, 2), mNavy, { pos: [0.385, 0.355, 0.045], rot: [0, 0, -0.5], outline: 0.01 });
  addMesh(torso, G_roundedBox(0.2, 0.03, 0.05, 0.014, 2), mNavy, { pos: [-0.385, 0.355, 0.045], rot: [0, 0, 0.5], outline: 0.01 });

  // neck
  const neck = group(spine, 'neck', [0, 0.86, 0.01]); // world 1.90
  rig.neck = neck;
  addMesh(neck, G_capsule(0.155, 0.16, 16), mWhite, { pos: [0, 0.10, 0], name: 'neck_mesh' });

  // ======================= HEAD =======================
  const head = group(neck, 'head', [0, 0.44, 0.03]); // world (0, 2.34, 0.04)
  rig.head = head;

  addMesh(head, G_ellipsoid(0.50, 0.455, 0.46, 36, 26), mWhite, { name: 'skull' });

  // ---- cheek fur tufts (white -> cyan -> blue tips, swept outwards like the art) ----
  const cheekStops = [[0, 0xf8fcff], [0.45, 0xe4f3fc], [0.75, 0x7ad4f1], [1, 0x2f93e8]];
  for (const s of [1, -1]) {
    const g1 = G_spike(0.30, 0.125, { flat: 0.5, bulge: 1.3 }); paintGradient(g1, cheekStops, 'y');
    addMesh(head, g1, toonV(), { pos: [s * 0.375, 0.01, 0.055], rot: [0.06, s * 0.28, -s * 0.88], outline: 0.017 });
    const g2 = G_spike(0.38, 0.14, { flat: 0.5, bulge: 1.3 }); paintGradient(g2, cheekStops, 'y');
    addMesh(head, g2, toonV(), { pos: [s * 0.405, -0.105, 0.04], rot: [0.06, s * 0.28, -s * 1.30], outline: 0.017 });
    const g3 = G_spike(0.32, 0.125, { flat: 0.5, bulge: 1.3 }); paintGradient(g3, cheekStops, 'y');
    addMesh(head, g3, toonV(), { pos: [s * 0.345, -0.235, 0.035], rot: [0.06, s * 0.28, -s * 1.78], outline: 0.017 });
  }

  // ---- top hair tuft (swoosh leaning to character-left) ----
  {
    const stops = [[0, 0xf8fcff], [0.6, 0xeaf6fd], [1, 0x7fd2f0]];
    const g0 = G_spike(0.27, 0.078, { flat: 0.75, tip: 0.95 }); paintGradient(g0, stops, 'y');
    addMesh(head, g0, toonV(), { pos: [-0.005, 0.412, 0.10], rot: [0.42, 0, -0.42], outline: 0.015 });
    const g1 = G_spike(0.21, 0.064, { flat: 0.75 }); paintGradient(g1, stops, 'y');
    addMesh(head, g1, toonV(), { pos: [0.07, 0.412, 0.075], rot: [0.38, 0, -0.80], outline: 0.013 });
    const g2 = G_spike(0.19, 0.06, { flat: 0.75 }); paintGradient(g2, stops, 'y');
    addMesh(head, g2, toonV(), { pos: [-0.075, 0.418, 0.075], rot: [0.34, 0, 0.16], outline: 0.013 });
  }

  // ---- ears (pivot at ear base so they can twitch) ----
  const earL = group(head, 'earL', [0.265, 0.315, -0.03], [-0.06, 0.10, -0.29]);
  const earR = group(head, 'earR', [-0.265, 0.315, -0.03], [-0.06, -0.10, 0.29]);
  rig.earL = earL;
  rig.earR = earR;
  buildEar(earL, +1, false);
  buildEar(earR, -1, true);

  function buildEar(ear, side, paleInner) {
    // deep blue back / rim shell (wider & taller than the white front so the blue rim reads)
    const back = G_spike(0.60, 0.235, { flat: 0.42, tip: 0.82, bulge: 1.35 });
    paintGradient(back, [[0, 0x3f95ea], [0.4, 0x1e66da], [0.75, 0x1844aa], [1, 0x10296f]], 'y');
    addMesh(ear, back, toonV(), { pos: [0, 0.0, -0.03], outline: 0.023 });
    // white front shell
    const front = G_spike(0.50, 0.182, { flat: 0.40, tip: 0.86, bulge: 1.35 });
    paintGradient(front, [[0, 0xf6fbff], [0.65, 0xf2f9fe], [1, 0xa9dcf4]], 'y');
    addMesh(ear, front, toonV(), { pos: [0, 0.038, 0.024], outline: 0.014 });
    // inner ear blade
    const inner = G_spike(0.36, 0.118, { flat: 0.30, tip: 0.95, bulge: 1.35 });
    paintGradient(inner, paleInner
      ? [[0, 0xe2f0f9], [0.6, 0xc6ddee], [1, 0x9cc4e4]]
      : [[0, 0x7fe6f8], [0.45, 0x3cc4ee], [0.8, 0x1e8fe4], [1, 0x1c5bc8]], 'y');
    addMesh(ear, inner, toonV(), { pos: [0, 0.09, 0.07], outline: 0.012 });
    // inner tuft wisps
    const tuftMat = toon(paleInner ? 0xf2f9fe : 0xe6f7fd);
    addMesh(ear, G_spike(0.15, 0.045, { flat: 0.6 }), tuftMat, { pos: [0.0, 0.085, 0.088], rot: [0.1, 0, 0.38], outline: 0.01 });
    addMesh(ear, G_spike(0.12, 0.04, { flat: 0.6 }), tuftMat, { pos: [side * 0.03, 0.085, 0.088], rot: [0.1, 0, -0.25], outline: 0.01 });
  }

  // ---- eyes (pivot groups allow blinking & looking) ----
  const eyeL = group(head, 'eyeL', [0.185, 0.065, 0.382], [0, 0.26, 0.05]);
  const eyeR = group(head, 'eyeR', [-0.185, 0.065, 0.382], [0, -0.26, -0.05]);
  rig.eyeL = eyeL;
  rig.eyeR = eyeR;
  buildEye(eyeL);
  buildEye(eyeR);
  function buildEye(eye) {
    addMesh(eye, G_ellipsoid(0.128, 0.16, 0.034, 26, 18), mNavyDark, { pos: [0, 0, -0.03], outline: 0 });
    addMesh(eye, G_ellipsoid(0.115, 0.147, 0.05, 26, 18), mWhite, { pos: [0, 0, 0.0], outline: 0 });
    addMesh(eye, G_ellipsoid(0.09, 0.122, 0.045, 24, 16), toon(PALETTE.eyeDeep), { pos: [0, -0.004, 0.02], outline: 0 });
    addMesh(eye, G_ellipsoid(0.068, 0.096, 0.04, 22, 14), toon(PALETTE.eyeCyan), { pos: [0, -0.008, 0.035], outline: 0 });
    addMesh(eye, G_ellipsoid(0.042, 0.07, 0.03, 18, 12), toon(PALETTE.eyePupil), { pos: [0, -0.008, 0.05], outline: 0 });
    addMesh(eye, G_ellipsoid(0.028, 0.036, 0.018, 12, 10), toon(0xffffff), { pos: [0.034, 0.048, 0.062], outline: 0 });
    addMesh(eye, G_ellipsoid(0.015, 0.02, 0.012, 10, 8), toon(0xffffff), { pos: [-0.03, -0.036, 0.058], outline: 0 });
    // tiny lower lash hint
    addMesh(eye, G_ellipsoid(0.095, 0.014, 0.02, 14, 8), mNavyDark, { pos: [0, -0.142, 0.006], rot: [0, 0, 0.0], outline: 0 });
  }

  // ---- eyebrows ----
  const browL = group(head, 'browL', [0.19, 0.292, 0.352], [0, 0.28, 0.04]);
  const browR = group(head, 'browR', [-0.19, 0.292, 0.352], [0, -0.28, -0.04]);
  rig.browL = browL;
  rig.browR = browR;
  for (const b of [browL, browR]) {
    capTube(b, [[-0.125, -0.032, 0.0], [-0.035, 0.032, 0.018], [0.06, 0.03, 0.012], [0.13, 0.0, -0.006]], 0.029, mNavyDark, 'brow');
  }

  // ---- muzzle / nose / smile ----
  addMesh(head, G_ellipsoid(0.235, 0.15, 0.20, 28, 20), mWhite, { pos: [0, -0.115, 0.335], name: 'muzzle' });
  addMesh(head, G_ellipsoid(0.185, 0.105, 0.16, 24, 18), toon(0xf2f9fe), { pos: [0, -0.205, 0.30], name: 'jaw' });
  addMesh(head, G_ellipsoid(0.07, 0.054, 0.06, 18, 14), toon(PALETTE.nose), { pos: [0, -0.048, 0.548], name: 'nose', outline: 0.012 });
  addMesh(head, G_ellipsoid(0.026, 0.017, 0.02, 12, 8), toon(0x5f7fd0), { pos: [0.016, -0.03, 0.596], outline: 0 });
  capTube(head, [[-0.158, -0.13, 0.488], [-0.09, -0.19, 0.52], [0, -0.216, 0.536], [0.09, -0.19, 0.52], [0.158, -0.13, 0.488]], 0.0115, mNavyDark, 'smile');
  capTube(head, [[0, -0.085, 0.54], [0, -0.12, 0.548], [0, -0.175, 0.542]], 0.0105, mNavyDark, 'philtrum');

  // ---- blush (shy) ----
  const blush = group(head, 'blush');
  addMesh(blush, G_ellipsoid(0.065, 0.034, 0.02, 14, 10), toon(0xff9fb6), { pos: [0.315, -0.075, 0.33], rot: [0, 0.62, 0.08], outline: 0 });
  addMesh(blush, G_ellipsoid(0.065, 0.034, 0.02, 14, 10), toon(0xff9fb6), { pos: [-0.315, -0.075, 0.33], rot: [0, -0.62, -0.08], outline: 0 });
  blush.visible = false;
  extras.blush = blush;

  // ---- sunglasses (cool action) ----
  const shades = group(head, 'shades');
  {
    const mFrame = toon(0x10193f);
    const mLens = new THREE.MeshBasicMaterial({ color: 0x1a2f6e });
    const mGlint = new THREE.MeshBasicMaterial({ color: 0x9fd8ff });
    for (const s of [1, -1]) {
      addMesh(shades, G_roundedBox(0.185, 0.115, 0.035, 0.045, 3), mFrame, { pos: [s * 0.175, 0.085, 0.455], rot: [0, s * 0.24, 0], outline: 0 });
      addMesh(shades, G_roundedBox(0.15, 0.082, 0.03, 0.03, 2), mLens, { pos: [s * 0.178, 0.085, 0.468], rot: [0, s * 0.24, 0], outline: 0 });
      addMesh(shades, G_roundedBox(0.05, 0.02, 0.02, 0.008, 2), mGlint, { pos: [s * 0.178 - 0.035, 0.11, 0.482], rot: [0, s * 0.24, 0.5], outline: 0 });
      // temple arms
      addMesh(shades, G_bar([s * 0.255, 0.09, 0.45], [s * 0.47, 0.10, 0.02], 0.016), mFrame, { outline: 0 });
    }
    addMesh(shades, G_roundedBox(0.075, 0.028, 0.03, 0.01, 2), mFrame, { pos: [0, 0.105, 0.47], outline: 0 });
  }
  shades.visible = false;
  extras.shades = shades;

  // ======================= ARMS =======================
  for (const side of [1, -1]) {
    const S = side === 1 ? 'L' : 'R';
    const shoulder = group(spine, `shoulder${S}`, [side * 0.435, 0.735, 0], [0, 0, side * 0.14]);
    const elbow = group(shoulder, `elbow${S}`, [0, -0.32, 0], [-0.10, 0, 0]);
    const wrist = group(elbow, `wrist${S}`, [0, -0.33, 0], [0.06, 0, 0]);
    rig[`shoulder${S}`] = shoulder;
    rig[`elbow${S}`] = elbow;
    rig[`wrist${S}`] = wrist;

    // shoulder ball + upper sleeve
    addMesh(shoulder, G_ellipsoid(0.128, 0.125, 0.128), mNavy, { name: `shoulder_ball_${S}` });
    addMesh(shoulder, G_capsule(0.115, 0.19), mNavy, { pos: [0, -0.155, 0], name: `upper_sleeve_${S}` });
    // cyan bicep band with navy patch
    addMesh(shoulder, G_cyl(0.126, 0.126, 0.075, 20), mTeal, { pos: [0, -0.085, 0], name: `bicep_band_${S}`, outline: 0.016 });
    addMesh(shoulder, G_roundedBox(0.03, 0.05, 0.085, 0.012, 2), mNavy, { pos: [side * 0.122, -0.085, 0], outline: 0 });
    // white shoulder stripe on the sleeve top
    addMesh(shoulder, G_roundedBox(0.07, 0.16, 0.03, 0.015, 2), mWhite, { pos: [side * 0.06, -0.05, 0.10], rot: [0.15, side * -0.3, side * -0.75], outline: 0.01 });

    // forearm sleeve
    addMesh(elbow, G_ellipsoid(0.108, 0.108, 0.108), mNavy, { name: `elbow_ball_${S}` });
    addMesh(elbow, G_capsule(0.105, 0.16), mNavy, { pos: [0, -0.145, 0], name: `forearm_sleeve_${S}` });
    addMesh(elbow, G_roundedBox(0.03, 0.115, 0.085, 0.014, 2), mTeal, { pos: [side * 0.102, -0.06, 0.0], outline: 0.01 });
    // ribbed cuff
    addMesh(elbow, G_cyl(0.12, 0.112, 0.105, 20), mTeal, { pos: [0, -0.288, 0], name: `cuff_${S}`, outline: 0.016 });
    addMesh(elbow, G_cyl(0.123, 0.123, 0.024, 20), toon(0x1fb8cf), { pos: [0, -0.268, 0], outline: 0 });
    addMesh(elbow, G_cyl(0.116, 0.116, 0.022, 20), toon(0x1fb8cf), { pos: [0, -0.315, 0], outline: 0 });
    // white forearm fur
    addMesh(elbow, G_capsule(0.082, 0.05), mWhite, { pos: [0, -0.365, 0], name: `forearm_fur_${S}` });

    // glove / hand
    addMesh(wrist, G_cyl(0.098, 0.102, 0.08, 18), mNavyDark, { pos: [0, -0.0, 0], name: `wristband_${S}`, outline: 0.016 });
    addMesh(wrist, G_roundedBox(0.09, 0.056, 0.028, 0.014, 2), mTeal, { pos: [0, 0.0, 0.088], outline: 0.01 });
    addMesh(wrist, G_roundedBox(0.028, 0.056, 0.09, 0.014, 2), mTeal, { pos: [side * 0.092, 0.0, 0.0], outline: 0.01 });
    addMesh(wrist, G_ellipsoid(0.105, 0.115, 0.068), mNavy, { pos: [0, -0.115, 0.004], name: `palm_${S}` });
    addMesh(wrist, G_roundedBox(0.14, 0.064, 0.04, 0.02, 3), mTeal, { pos: [0, -0.108, 0.058], name: `knuckle_${S}`, outline: 0.012 });
    // fingers (exposed white fingertips of fingerless gloves)
    const fingerXs = [-0.073, -0.025, 0.025, 0.073];
    const fingerLens = [0.058, 0.075, 0.072, 0.056];
    fingerXs.forEach((fx, i) => {
      addMesh(wrist, G_capsule(0.029, fingerLens[i], 12, 4), mWhite, {
        pos: [fx, -0.237 - fingerLens[i] * 0.35, 0.012],
        rot: [-0.10, 0, -fx * 0.9],
        name: `finger_${S}${i}`,
        outline: 0.011,
      });
    });
    // thumb
    addMesh(wrist, G_capsule(0.031, 0.058, 12, 4), mWhite, {
      pos: [-side * 0.112, -0.138, 0.04],
      rot: [0.25, 0, side * 0.95],
      name: `thumb_${S}`,
      outline: 0.011,
    });
  }

  // ======================= LEGS =======================
  for (const side of [1, -1]) {
    const S = side === 1 ? 'L' : 'R';
    const hip = group(hips, `hip${S}`, [side * 0.19, -0.04, 0], [0, 0, side * 0.035]); // world 1.00
    const knee = group(hip, `knee${S}`, [0, -0.40, 0], [0.02, 0, 0]); // world 0.60
    const ankle = group(knee, `ankle${S}`, [0, -0.34, 0], [0, side * 0.10, 0]); // world 0.26
    rig[`hip${S}`] = hip;
    rig[`knee${S}`] = knee;
    rig[`ankle${S}`] = ankle;

    // thigh (baggy white pants)
    addMesh(hip, G_ellipsoid(0.17, 0.17, 0.17), mWhite, { pos: [0, -0.02, 0], name: `hip_ball_${S}` });
    addMesh(hip, G_capsule(0.16, 0.21), mWhite, { pos: [0, -0.185, 0.006], name: `thigh_${S}` });
    // hip flames (cyan -> blue, pointing down)
    const flameStops = [[0, 0x5fe0f4], [0.45, 0x2eb4ee], [1, 0x1c62d8]];
    {
      const g = G_flame(0.19, 0.40, 0.03); paintGradient(g, flameStops, 'y');
      addMesh(hip, g, toonV(), { pos: [side * 0.108, -0.015, 0.158], rot: [0.10, side * 0.64, Math.PI + 0.05 * side], outline: 0.012 });
      const g2 = G_flame(0.14, 0.29, 0.03); paintGradient(g2, flameStops, 'y');
      addMesh(hip, g2, toonV(), { pos: [side * 0.178, 0.0, 0.045], rot: [0.05, side * 1.22, Math.PI + 0.18 * side], outline: 0.012 });
      const g3 = G_flame(0.10, 0.19, 0.028); paintGradient(g3, flameStops, 'y');
      addMesh(hip, g3, toonV(), { pos: [side * 0.152, -0.135, 0.118], rot: [0.02, side * 0.85, Math.PI - 0.15 * side], outline: 0.01 });
    }

    // shin
    addMesh(knee, G_ellipsoid(0.14, 0.14, 0.14), mWhite, { pos: [0, 0.0, 0], name: `knee_ball_${S}` });
    addMesh(knee, G_capsule(0.134, 0.16), mWhite, { pos: [0, -0.15, 0.004], name: `shin_${S}` });
    // blue "sock" zone with jagged cyan flame top (like the art's shin markings)
    addMesh(knee, G_cyl(0.146, 0.132, 0.165, 20), toon(0x1f66d8), { pos: [0, -0.262, 0.004], name: `sock_${S}`, outline: 0.014 });
    ringSpikes(knee, {
      y: -0.185, radius: 0.112, count: 7, len: 0.19, rad: 0.058,
      gradStops: [[0, 0x6fe4f6], [0.5, 0x2aa8ea], [1, 0x1c62d8]], phase: 0.35, tilt: 0.45,
    });
    // ankle joint
    addMesh(ankle, G_ellipsoid(0.108, 0.115, 0.108), mWhite, { pos: [0, 0.0, 0], name: `ankle_ball_${S}` });

    // ---------- sneaker ----------
    const shoe = group(ankle, `shoe${S}`, [0, 0, 0.02]);
    // sole
    addMesh(shoe, G_roundedBox(0.30, 0.085, 0.55, 0.042, 4), mWhite, { pos: [0, -0.2175, 0.085], name: `sole_${S}` });
    addMesh(shoe, G_roundedBox(0.303, 0.03, 0.553, 0.015, 2), mTeal, { pos: [0, -0.246, 0.085], name: `outsole_${S}`, outline: 0.012 });
    // heel counter + cyan heel tab
    addMesh(shoe, G_roundedBox(0.25, 0.16, 0.11, 0.05, 3), mWhite, { pos: [0, -0.115, -0.155], name: `heel_${S}` });
    addMesh(shoe, G_roundedBox(0.19, 0.075, 0.06, 0.03, 2), mTeal, { pos: [0, -0.102, -0.196], name: `heel_tab_${S}`, outline: 0.012 });
    // upper
    addMesh(shoe, G_roundedBox(0.265, 0.155, 0.40, 0.075, 4), mWhite, { pos: [0, -0.10, 0.075], name: `upper_${S}` });
    addMesh(shoe, G_ellipsoid(0.125, 0.095, 0.16), mWhite, { pos: [0, -0.075, 0.215], name: `toe_box_${S}` });
    // cyan toe bumper
    addMesh(shoe, G_roundedBox(0.24, 0.08, 0.14, 0.045, 3), mTeal, { pos: [0, -0.158, 0.30], name: `toe_bumper_${S}`, outline: 0.014 });
    // padded navy collar
    addMesh(shoe, new THREE.TorusGeometry(0.115, 0.05, 10, 22), mNavy, { pos: [0, 0.015, -0.06], rot: [Math.PI / 2 - 0.12, 0, 0], name: `collar_${S}` });
    // tongue + laces
    addMesh(shoe, G_roundedBox(0.16, 0.05, 0.22, 0.045, 3), mWhite, { pos: [0, 0.012, 0.075], rot: [-0.44, 0, 0], name: `tongue_${S}` });
    const lacePos = [[0, 0.008, 0.004], [0, 0.038, 0.062], [0, 0.068, 0.12]];
    lacePos.forEach((p, i) => {
      addMesh(shoe, G_capsule(0.023, 0.145, 10, 4), mWhite, { pos: p, rot: [-0.44, 0, Math.PI / 2], name: `lace_${S}${i}`, outline: 0.01 });
    });
    // blue side swoosh panels
    for (const sx of [1, -1]) {
      addMesh(shoe, G_roundedBox(0.024, 0.075, 0.30, 0.012, 2), mBlue, { pos: [sx * 0.132, -0.075, 0.06], rot: [-0.06, 0, 0], outline: 0 });
      addMesh(shoe, G_roundedBox(0.026, 0.07, 0.09, 0.012, 2), mCyan, { pos: [sx * 0.127, -0.13, -0.045], rot: [0, 0, 0], outline: 0 });
    }
    addMesh(shoe, G_roundedBox(0.275, 0.035, 0.055, 0.016, 2), mBlue, { pos: [0, -0.035, 0.02], name: `strap_${S}`, outline: 0.01 });
  }

  // ======================= TAIL =======================
  // chain layout solved so the big fluffy tail sweeps back, to character-left (+X) and curls up,
  // with the white tip ending around shoulder height like the reference art.
  const tailBase = group(hips, 'tail1', [0, 0.05, -0.205], [-0.515, -0.581, 0.0]);
  const tail2 = group(tailBase, 'tail2', [0, 0, -0.364], [0.182, -0.431, 0]);
  const tail3 = group(tail2, 'tail3', [0, 0, -0.357], [0.476, -0.585, 0]);
  const tail4 = group(tail3, 'tail4', [0, 0, -0.387], [0.617, -0.302, 0]);
  const tail5 = group(tail4, 'tail5', [0, 0, -0.454], [0.442, -0.194, 0]);
  rig.tail = [tailBase, tail2, tail3, tail4, tail5];

  const capZ = (r, len, radial = 20) => {
    const g = G_capsule(r, len, radial, 6);
    g.rotateX(Math.PI / 2);
    return g;
  };
  // s1
  addMesh(tailBase, capZ(0.165, 0.16), toon(0x1a49a8), { pos: [0, 0, -0.16], name: 'tail_s1' });
  // s2
  addMesh(tail2, capZ(0.25, 0.14), toon(0x1b5bc4), { pos: [0, 0, -0.165], name: 'tail_s2' });
  // s3 big mid (blue -> cyan towards tip)
  {
    const g = capZ(0.325, 0.15, 22);
    paintGradient(g, [[0, 0x2fb6e8], [0.5, 0x1f74da], [1, 0x1b55bd]], 'z'); // z min = far end
    addMesh(tail3, g, toonV(), { pos: [0, 0, -0.175], name: 'tail_s3' });
  }
  // s4 cyan
  {
    const g = capZ(0.30, 0.22, 22);
    paintGradient(g, [[0, 0x7fe8f8], [0.45, 0x36c6ea], [1, 0x249fdf]], 'z');
    addMesh(tail4, g, toonV(), { pos: [0, 0, -0.20], name: 'tail_s4' });
  }
  // s5 white fluffy tip
  {
    const g = G_spike(0.64, 0.27, { flat: 1.0, tip: 0.95, bulge: 1.3, seg: 20 });
    g.rotateX(-Math.PI / 2); // tip towards -Z, base at z=0
    paintGradient(g, [[0, 0xffffff], [0.30, 0xf4fbff], [0.52, 0xa5e6f6], [0.75, 0x3ec8ec], [1, 0x27abe2]], 'z');
    addMesh(tail5, g, toonV(), { pos: [0, 0, -0.06], outline: 0.026, name: 'tail_tip' });
  }
  // fluffy tufts along the outer edge
  const tuft = (parent, pos, rot, len, rad, stops, outline = 0.018) => {
    const g = G_spike(len, rad, { flat: 0.75, tip: 0.95, bulge: 1.35 });
    paintGradient(g, stops, 'y');
    addMesh(parent, g, toonV(), { pos, rot, outline });
  };
  const blueStops = [[0, 0x2e8fe4], [1, 0x1a4fb4]];
  const cyanStops = [[0, 0x8feaf9], [0.6, 0x30c2e8], [1, 0x2187dc]];
  const whiteStops = [[0, 0xffffff], [0.55, 0xf0faff], [1, 0xbfeaf8]];
  tuft(tail2, [0.17, 0.10, -0.12], [-0.5, 0.25, -1.15], 0.32, 0.125, blueStops);
  tuft(tail2, [0.05, 0.21, -0.20], [-0.85, 0.05, -0.4], 0.30, 0.12, blueStops);
  tuft(tail3, [0.26, 0.16, -0.15], [-0.3, 0.2, -1.15], 0.38, 0.14, cyanStops);
  tuft(tail3, [0.10, 0.30, -0.24], [-0.8, 0.0, -0.45], 0.36, 0.13, cyanStops);
  tuft(tail3, [0.24, -0.13, -0.18], [0.3, 0.2, -1.5], 0.30, 0.12, blueStops);
  tuft(tail4, [0.25, 0.12, -0.15], [-0.2, 0.2, -1.1], 0.38, 0.135, cyanStops);
  tuft(tail4, [0.06, 0.27, -0.20], [-0.7, 0.0, -0.35], 0.34, 0.125, cyanStops);
  tuft(tail5, [0.19, 0.11, -0.12], [-0.2, 0.2, -1.15], 0.34, 0.115, whiteStops);
  tuft(tail5, [0.0, 0.19, -0.19], [-0.7, 0.0, -0.5], 0.31, 0.11, whiteStops);
  tuft(tail5, [-0.15, 0.11, -0.14], [-0.3, -0.2, 1.25], 0.27, 0.105, whiteStops);

  // ======================= EXTRAS (floating hearts for "love") =======================
  const hearts = group(root, 'hearts');
  extras.hearts = [];
  for (let i = 0; i < 5; i++) {
    const h = addMesh(hearts, G_heart(0.30, 0.07), toon(i % 2 ? 0xff7fae : PALETTE.pink), { outline: 0.016, outlineColor: 0x7a1440 });
    h.visible = false;
    extras.hearts.push(h);
  }
  hearts.visible = true;
  extras.heartsGroup = hearts;

  // ======================= rest pose snapshot =======================
  const poseNodes = [];
  root.traverse((o) => {
    if (o.isMesh) return;
    o.userData.rest = { pos: o.position.clone(), rot: o.rotation.clone(), scale: o.scale.clone() };
    poseNodes.push(o);
  });
  rig.poseNodes = poseNodes;
  rig.extras = extras;

  return { root, rig, extras };
}

/** Restore every joint to its rest transform (called before each action update). */
export function resetRig(rig) {
  for (const n of rig.poseNodes) {
    const r = n.userData.rest;
    n.position.copy(r.pos);
    n.rotation.copy(r.rot);
    n.scale.copy(r.scale);
  }
  rig.extras.blush.visible = false;
  rig.extras.shades.visible = false;
  rig.extras.heartsGroup.visible = false;
  if (rig.extras.zzzGroup) rig.extras.zzzGroup.visible = false;
}
