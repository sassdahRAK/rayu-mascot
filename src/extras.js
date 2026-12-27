// Things that appear only inside a clip: sunglasses, blush, hearts, Zzz, tears, a rain cloud, stars and noodles.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from '../vendor/utils/BufferGeometryUtils.js';
import { toon, G_heart, G_roundedBox, G_bar, addMesh, PALETTE } from './util.js';

const TAU = Math.PI * 2;

/** Water drop: round below, a short tip above. r is about its radius. */
function G_drop(r) {
  const pts = Array.from({ length: 19 }, (_, i) => {
    const a = Math.PI * (1 - i / 18);
    return new THREE.Vector2(Math.max(1e-4, 1.12 * r * Math.sin(a) * Math.pow(Math.sin(a / 2), 0.9)), 1.28 * r * Math.cos(a));
  });
  return new THREE.LatheGeometry(pts, 20);
}
/** Soft five-pointed star, standing in the xy plane. */
function G_star(r, depth) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.50 : r;
    s[i ? 'lineTo' : 'moveTo'](q * Math.cos(a), q * Math.sin(a));
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: depth * 0.45, bevelThickness: depth * 0.6, bevelSegments: 3 });
  g.translate(0, 0, -depth / 2);
  return soft(g);
}
/** One normal per corner: puffy shading and an outline without gaps. */
function soft(g) {
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}
/** A few balls in one mesh, flattened below. */
function G_cloud() {
  const g = mergeGeometries([[-0.33, -0.03, 0, 0.15], [-0.14, 0.07, 0.01, 0.205], [0.12, 0.10, -0.01, 0.23], [0.34, -0.02, 0, 0.165], [0.0, -0.04, 0.08, 0.18], [-0.20, -0.05, -0.07, 0.15], [0.20, -0.04, -0.07, 0.17]]
    .map(([x, y, z, r]) => new THREE.SphereGeometry(r, 26, 18).translate(x, y, z)));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.10) p.setY(i, -0.10 + (p.getY(i) + 0.10) * 0.35);
  return g;
}

export function buildExtras(root, rig, look) {
  const x = {};

  // ---- sunglasses: sit on the muzzle bridge, temples run back to the ears
  const shades = new THREE.Group();
  shades.name = 'shades';
  const frame = toon(0x101a40), glint = new THREE.MeshBasicMaterial({ color: 0x9fdcff });
  const lens = new THREE.MeshBasicMaterial({ color: 0x1b3273 });
  for (const s of [1, -1]) {
    const g = new THREE.Group();
    g.position.set(s * 0.232, 0.0, 0.0);
    g.rotation.set(-0.05, s * 0.50, s * 0.04);
    shades.add(g);
    addMesh(g, G_roundedBox(0.36, 0.25, 0.05, 0.075, 5), frame, { outline: 0.016 });
    addMesh(g, G_roundedBox(0.305, 0.195, 0.05, 0.06, 5), lens, { pos: [0, -0.002, 0.008], outline: 0 });
    addMesh(g, G_roundedBox(0.035, 0.12, 0.012, 0.005, 2), glint, { pos: [-0.075, 0.018, 0.032], rot: [0, 0, -0.5], outline: 0 });
    addMesh(g, G_roundedBox(0.014, 0.08, 0.012, 0.005, 2), glint, { pos: [-0.03, 0.005, 0.032], rot: [0, 0, -0.5], outline: 0 });
    addMesh(shades, G_bar([s * 0.385, 0.05, -0.09], [s * 0.50, 0.07, -0.44], 0.017), frame, { outline: 0 });
  }
  addMesh(shades, G_bar([-0.085, 0.045, 0.085], [0.085, 0.045, 0.085], 0.022), frame, { outline: 0.012 });
  shades.position.set(0, 0.405, 0.475);
  rig.head.add(shades);
  x.shades = shades;

  // ---- blush lives in the paint shader
  x.blush = { get visible() { return look.uBlush.value > 0; }, set visible(v) { look.uBlush.value = v ? 1 : 0; } };

  // ---- hearts for "love"
  const hearts = new THREE.Group();
  hearts.name = 'hearts';
  root.add(hearts);
  const heartGeo = soft(G_heart(0.30, 0.07));
  x.hearts = Array.from({ length: 5 }, (_, i) => addMesh(hearts, heartGeo, toon(i % 2 ? 0xff7fae : PALETTE.pink), { outline: 0.016, outlineColor: 0x7a1440 }));
  x.heartsGroup = hearts;

  // ---- "Zzz" for the sleep clip
  const zzz = new THREE.Group();
  zzz.name = 'zzz';
  root.add(zzz);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.font = '900 92px "Arial Rounded MT Bold", "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#13214a';
  ctx.strokeText('Z', 64, 68);
  ctx.fillStyle = '#8fe8f8';
  ctx.fillText('Z', 64, 68);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  x.zzz = Array.from({ length: 3 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
    s.renderOrder = 10;
    zzz.add(s);
    return s;
  });
  x.zzzGroup = zzz;

  // ---- tears: x.tears(phase 0…1) lets round drops spring off both cheeks
  const water = toon(0x86e2fb), WET = 0x1c4f96;
  const tearGroup = new THREE.Group();
  tearGroup.name = 'tears';
  rig.head.add(tearGroup);
  const tearGeo = G_drop(0.062), dir = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const tears = Array.from({ length: 8 }, () => addMesh(tearGroup, tearGeo, water, { outline: 0.013, outlineColor: WET }));
  x.tears = (phase) => {
    tearGroup.visible = true;
    tears.forEach((d, i) => {
      const s = i % 2 ? 1 : -1, p = (phase * 2 + (i >> 1) / 4 + (i % 2) * 0.12) % 1;
      d.position.set(s * (0.40 + 0.56 * p), 0.33 + 1.02 * p - 1.95 * p * p, 0.46 - 0.22 * p);
      d.quaternion.setFromUnitVectors(UP, dir.set(s * -0.56, -(1.02 - 3.90 * p), 0.22).normalize()); // the tip trails behind
      d.scale.setScalar(Math.max(0.001, Math.min(1, p * 7) * (1 - 0.25 * p) * Math.min(1, (1 - p) * 9)));
    });
  };

  // ---- rain for "sad": x.rain(phase 0…1) a small cloud follows the head, drops fall around it
  const rain = new THREE.Group();
  rain.name = 'rain';
  root.add(rain);
  const cloud = addMesh(rain, G_cloud(), toon(0xc3d8f0), { outline: 0.020, outlineColor: 0x13214a });
  const rainGeo = G_drop(0.050);
  const FALL = [[-0.44, 0.30], [0.38, 0.42], [-0.12, 0.66], [0.17, -0.15], [-0.60, 0.05], [0.58, 0.10], [0.05, 0.74], [-0.34, 0.60], [0.47, 0.62], [-0.22, -0.05], [-0.52, 0.55], [0.26, 0.70], [0.62, 0.40], [-0.05, 0.10]];
  const drops = FALL.map(() => addMesh(rain, rainGeo, water, { outline: 0.010, outlineColor: WET }));
  x.rain = (phase) => {
    rain.visible = true;
    const a = TAU * phase, cx = 0.05 * Math.sin(a);
    cloud.position.set(cx, 3.40 + 0.025 * Math.sin(2 * a), 0.12);
    cloud.scale.set(1 + 0.025 * Math.sin(2 * a), 1 - 0.035 * Math.sin(2 * a), 1);
    drops.forEach((d, i) => {
      const [dx, dz] = FALL[i], p = (2 * phase + i * 0.381966) % 1, onHead = Math.abs(dx) < 0.32 && dz < 0.5;
      const end = onHead ? 2.86 : 0.05, y = 3.24 - (3.24 - 0.05) * Math.pow(p, 1.25);
      d.position.set(cx * (1 - p) + dx, y, dz);
      d.scale.setScalar(Math.max(0.001, Math.min(1, p * 12) * Math.min(1, Math.max(0, (y - end) * 9))));
    });
  };

  // ---- stars for "dizzy": x.stars(turns) three of them circle the head
  const stars = new THREE.Group();
  stars.name = 'stars';
  rig.head.add(stars);
  const starGeo = G_star(0.115, 0.045), gold = toon(PALETTE.gold);
  const ring = [0, 1, 2].map(() => addMesh(stars, starGeo, gold, { outline: 0.017, outlineColor: 0x13214a }));
  x.stars = (turns) => {
    stars.visible = true;
    ring.forEach((d, i) => {
      const a = TAU * (turns + i / 3);
      d.position.set(0.62 * Math.sin(a), 0.80 + 0.05 * Math.sin(2 * a + 1), 0.02 + 0.56 * Math.cos(a));
      d.rotation.set(0, 0.55 * Math.sin(a), -a * 2);
    });
  };

  // ---- noodles: x.noodles([bowl position in chest space], how far the chopsticks are up 0…1, time)
  const meal = new THREE.Group();
  meal.name = 'noodles';
  rig.chest.add(meal);
  const bowl = new THREE.Group();
  meal.add(bowl);
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 32);
  addMesh(bowl, lathe([[0, -0.115], [0.075, -0.115], [0.085, -0.095], [0.145, -0.055], [0.182, 0.0], [0.196, 0.062], [0.184, 0.066], [0.168, 0.02]]), toon(0x2f6fc4), { outline: 0.014 });
  addMesh(bowl, lathe([[0.1805, 0.036], [0.200, 0.066], [0.192, 0.076], [0.178, 0.066], [0.17, 0.03]]), toon(0xf4f9fd), { outline: 0.008 });
  addMesh(bowl, new THREE.CircleGeometry(0.182, 28), toon(0xf2b765), { pos: [0, 0.044, 0], rot: [-Math.PI / 2, 0, 0], outline: 0 });
  const dough = toon(0xffdf8e);
  for (let i = 0; i < 7; i++) addMesh(bowl, new THREE.TorusGeometry(0.052 + 0.013 * (i % 4), 0.013, 7, 20), dough, { pos: [0.075 * Math.cos(i * 2.4), 0.055, 0.075 * Math.sin(i * 2.4)], rot: [Math.PI / 2 + 0.25 * Math.sin(i), 0.2 * Math.cos(i), 0], outline: 0.004 });
  const sticks = new THREE.Group();
  meal.add(sticks);
  for (const s of [1, -1]) addMesh(sticks, new THREE.CylinderGeometry(0.0095, 0.0165, 0.84, 10), toon(0xe8924a), { pos: [s * 0.024, 0, 0.40], rot: [-Math.PI / 2, 0, s * -0.045], outline: 0.008, outlineColor: 0x13214a });
  const lift = new THREE.Group();
  meal.add(lift);
  const strands = [-0.024, -0.008, 0.009, 0.025].map((dx, i) => {
    const c = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((u, k) => new THREE.Vector3(dx + 0.012 * Math.sin(k * 2 + i), -u, 0.010 * Math.cos(k * 1.7 + i * 2))));
    return addMesh(lift, new THREE.TubeGeometry(c, 14, 0.0115, 7, false), dough, { outline: 0.004 });
  });
  const tip = new THREE.Vector3(), from = new THREE.Vector3(), rest = new THREE.Vector3();
  x.noodles = ([bx, by, bz], up, t) => {
    meal.visible = true;
    bowl.position.set(bx, by, bz);
    bowl.rotation.z = 0.02 * Math.sin(t * 9);
    rig.chest.updateWorldMatrix(true, true);
    from.set(0.035, -0.29, 0.115).applyMatrix4(rig.wristR.matrixWorld);
    rig.chest.worldToLocal(from);
    tip.set(-0.03, 0.045, 0.735).applyMatrix4(rig.head.matrixWorld);
    rig.chest.worldToLocal(tip);
    rest.set(bx - 0.02, by + 0.07, bz);
    tip.lerpVectors(rest, tip, up);
    sticks.position.copy(tip); // the thin ends hold the noodles, the rest runs back through the hand
    sticks.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), from.sub(tip).normalize());
    const len = tip.y - rest.y;
    lift.visible = len > 0.03;
    lift.position.copy(tip);
    lift.scale.set(1, Math.max(0.03, len + 0.02), 1);
    strands.forEach((m, i) => { m.rotation.z = 0.05 * Math.sin(t * 14 + i); });
  };

  x.hide = () => {
    x.blush.visible = false;
    shades.visible = hearts.visible = zzz.visible = tearGroup.visible = rain.visible = stars.visible = meal.visible = false;
  };
  x.hide();
  return x;
}
