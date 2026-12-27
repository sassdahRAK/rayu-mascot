// Toon material, outline hulls and small shapes for the things the fox uses (sunglasses, hearts, noodles …).
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

export const PALETTE = {
  pink: 0xff6b9d,
  gold: 0xffd166,
  outline: 0x13214a, // the ink of the fox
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
export function G_roundedBox(w, h, d, r = 0.06, seg = 4) {
  const rr = Math.min(r, Math.min(w, h, d) / 2 - 0.002);
  return new RoundedBoxGeometry(w, h, d, seg, Math.max(0.005, rr));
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

export const ease = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  outBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2),
  sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
};
