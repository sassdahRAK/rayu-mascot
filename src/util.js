// Shared palette, toon materials, outline hulls & geometry builders for the Rayu 3D mascot.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

export const PALETTE = {
  white: 0xf7fbff,
  whiteCool: 0xe6f2fa,
  furShade: 0xc9e2f2,
  furBlue: 0x8fd0ef,
  navy: 0x1b2c64,
  navyDark: 0x111c47,
  navyMid: 0x243a7c,
  blue: 0x1d74e8,
  blueBright: 0x2f8bf4,
  blueDeep: 0x1c4faf,
  cyan: 0x30c7e8,
  teal: 0x2bd2dc,
  cyanLight: 0x86e6f5,
  silver: 0xcfdcec,
  ink: 0x0c1738,
  outline: 0x0b1537,
  eyeCyan: 0x3cc4f2,
  eyeDeep: 0x1a66c9,
  eyePupil: 0x0b1c4d,
  nose: 0x13215a,
  pink: 0xff6b9d,
  gold: 0xffd166,
};

export const BRAND = {
  navy: '#0b1238',
  blue: '#1d74e8',
  cyan: '#30c7e8',
  teal: '#2bd2dc',
  white: '#f7fbff',
  bgLight: '#eef5fb',
  bgDark: '#080d2a',
};

// ---------- toon shading ----------
let gradientMap = null;
export function getGradientMap() {
  if (gradientMap) return gradientMap;
  // 4-band cel ramp: cool shadow, mid, light, highlight
  const data = new Uint8Array([92, 152, 214, 255]);
  const tex = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  gradientMap = tex;
  return tex;
}

const matCache = new Map();
export function toon(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: getGradientMap(), ...opts });
  matCache.set(key, m);
  return m;
}

let toonVertexMat = null;
export function toonV(opts = {}) {
  if (!toonVertexMat) {
    toonVertexMat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: getGradientMap() });
  }
  return toonVertexMat;
}

// ---------- inverted-hull outlines ----------
const outlineMats = new Map();
export function outlineMaterial(thickness, colorHex = PALETTE.outline) {
  const key = `${thickness.toFixed(4)}|${colorHex}`;
  if (outlineMats.has(key)) return outlineMats.get(key);
  const r = ((colorHex >> 16) & 255) / 255;
  const g = ((colorHex >> 8) & 255) / 255;
  const b = (colorHex & 255) / 255;
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: thickness }, c: { value: new THREE.Vector3(r, g, b) } },
    vertexShader: /* glsl */ `
      uniform float t;
      void main() {
        vec3 p = position + normalize(normal) * t;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 c;
      void main() { gl_FragColor = vec4(c, 1.0); }`,
    side: THREE.BackSide,
  });
  outlineMats.set(key, m);
  return m;
}

// ---------- geometry builders ----------
export function G_ellipsoid(rx, ry, rz, w = 28, h = 20) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  return g;
}

export function G_capsule(r, len, radial = 16, capSeg = 6) {
  return new THREE.CapsuleGeometry(r, len, capSeg, radial);
}

export function G_roundedBox(w, h, d, r = 0.06, seg = 4) {
  const rr = Math.min(r, Math.min(w, h, d) / 2 - 0.002);
  return new RoundedBoxGeometry(w, h, d, seg, Math.max(0.005, rr));
}

export function G_cyl(rTop, rBottom, h, radial = 20, open = false) {
  return new THREE.CylinderGeometry(rTop, rBottom, h, radial, 1, open);
}

/** Pointy fur-spike / ear built as a lathe, base at y=0, tip at y=len. Uniform lateral normals for clean outlines. */
export function G_spike(len, rad, { flat = 1, seg = 14, tip = 0.85, bulge = 1.5 } = {}) {
  const N = 16;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const swell = Math.pow(Math.sin(Math.min(1, t * bulge) * Math.PI * 0.5), 0.85);
    const taper = Math.pow(1 - t, tip);
    pts.push(new THREE.Vector2(Math.max(0.0015, rad * swell * taper), t * len));
  }
  pts[N].set(0.0015, len);
  const g = new THREE.LatheGeometry(pts, seg);
  if (flat !== 1) g.scale(1, 1, flat);
  return g;
}

/** Tube through world/local points. */
export function G_tube(points, radius = 0.02, radial = 8, segs = 28) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, segs, radius, radial, false);
}

/** Capsule bar between two points (baked into geometry). */
export function G_bar(p1, p2, r, radial = 14) {
  const a = new THREE.Vector3(...p1);
  const b = new THREE.Vector3(...p2);
  const dir = b.clone().sub(a);
  const len = Math.max(0.001, dir.length() - r * 0.6);
  const g = new THREE.CapsuleGeometry(r, len, 5, radial);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return g;
}

/** Flame / fur-leaf sticker shape, base centred at origin, tip pointing +Y. Extruded thin. */
export function G_flame(w, h, depth = 0.028) {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.5, 0);
  s.quadraticCurveTo(-w * 0.64, h * 0.32, -w * 0.26, h * 0.56);
  s.quadraticCurveTo(-w * 0.42, h * 0.76, -w * 0.02, h * 0.98); // main tip
  s.quadraticCurveTo(w * 0.02, h * 0.7, w * 0.3, h * 0.86); // tongue
  s.quadraticCurveTo(w * 0.52, h * 0.5, w * 0.5, 0);
  s.quadraticCurveTo(0, -h * 0.06, -w * 0.5, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Classic heart shape, centred, width ≈ size. */
export function G_heart(size = 0.2, depth = 0.05) {
  const s = new THREE.Shape();
  const x = 0, y = 0;
  s.moveTo(x, y + size * 0.35);
  s.bezierCurveTo(x, y + size * 0.35, x - size * 0.5, y + size * 0.75, x - size * 0.5, y + size * 0.1);
  s.bezierCurveTo(x - size * 0.5, y - size * 0.2, x, y - size * 0.35, x, y - size * 0.55);
  s.bezierCurveTo(x, y - size * 0.35, x + size * 0.5, y - size * 0.2, x + size * 0.5, y + size * 0.1);
  s.bezierCurveTo(x + size * 0.5, y + size * 0.75, x, y + size * 0.35, x, y + size * 0.35);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: depth * 0.25, bevelThickness: depth * 0.25, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Paint a vertical vertex-colour gradient on a geometry.
 *  stops: [[t, hex], ...] with t in 0..1 (ascending). axis: 'x'|'y'|'z'. */
export function paintGradient(geo, stops, axis = 'y') {
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const lo = bb.min[axis];
  const hi = bb.max[axis];
  const span = Math.max(1e-6, hi - lo);
  const cols = stops.map(([t, hex]) => [t, new THREE.Color(hex)]);
  const arr = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getComponent(i, axis === 'x' ? 0 : axis === 'y' ? 1 : 2) - lo) / span));
    let a = cols[0];
    let b = cols[cols.length - 1];
    for (let k = 0; k < cols.length - 1; k++) {
      if (t >= cols[k][0] && t <= cols[k + 1][0]) {
        a = cols[k];
        b = cols[k + 1];
        break;
      }
    }
    const f = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]);
    c.copy(a[1]).lerp(b[1], f);
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// ---------- mesh helpers ----------
/** Create a Mesh, add to parent, plus an inverted-hull outline child. */
export function addMesh(parent, geo, mat, { pos, rot, scale, name, outline, outlineColor } = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  if (name) mesh.name = name;
  parent.add(mesh);
  if (outline !== 0 && outline !== false) {
    let t = outline;
    if (t === undefined) {
      geo.computeBoundingSphere();
      const r = geo.boundingSphere ? geo.boundingSphere.radius : 0.2;
      t = Math.min(0.022, Math.max(0.007, r * 0.03));
    }
    const o = new THREE.Mesh(geo, outlineMaterial(t, outlineColor ?? PALETTE.outline));
    o.name = `${name || 'mesh'}_outline`;
    o.raycast = () => {};
    o.userData.isOutline = true;
    mesh.add(o);
  }
  return mesh;
}

export function group(parent, name, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(pos[0], pos[1], pos[2]);
  g.rotation.set(rot[0], rot[1], rot[2]);
  if (parent) parent.add(g);
  return g;
}

export const ease = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  outBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2),
  sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
};
