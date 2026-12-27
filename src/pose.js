// Small vocabulary the clips are written in: joints, stance, hands, tail, ears, keyframes.
import { reach, plant } from './ik.js';
import { ease } from './util.js';

export const TAU = Math.PI * 2;
export const PI = Math.PI;
export const { sin, cos, abs, max, min, pow } = Math;
export const lerp = (a, b, k) => a + (b - a) * k;
export const mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
/** A direction that turns from a over m to b (k 0…1); m keeps it from collapsing half way. */
export const turn = (a, m, b, k) => mix3(mix3(a, m, k), mix3(m, b, k), k);
export const clamp01 = (x) => min(1, max(0, x));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Rotate / move a joint on top of what it already does. */
export const add = (n, x = 0, y = 0, z = 0) => { n.rotation.x += x; n.rotation.y += y; n.rotation.z += z; };
export const move = (n, x = 0, y = 0, z = 0) => { n.position.x += x; n.position.y += y; n.position.z += z; };

/** Keyframes [[time, value], ...]; loops when the last value equals the first. */
export function kf(t, dur, keys, fn = ease.inOut) {
  t = ((t % dur) + dur) % dur;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t <= t1) return lerp(v0, v1, fn((t - t0) / max(1e-6, t1 - t0)));
  }
  return keys[keys.length - 1][1];
}

/** Hips over planted feet. x: sideways, y: down (+), z: forward, rot: [pitch, yaw, roll] of the pelvis. */
export function stand(rig, { x = 0, dip = 0.03, z = 0, rot = [0, 0, 0], L = {}, R = {} } = {}) {
  move(rig.hips, x, -dip, z);
  add(rig.hips, ...rot);
  plant(rig, 'L', L.at, L);
  plant(rig, 'R', R.at, R);
}

/** Spread one bend over the spine so that it stays a curve. */
export function torso(rig, x = 0, y = 0, z = 0) {
  add(rig.spine, x * 0.5, y * 0.4, z * 0.5);
  add(rig.chest, x * 0.5, y * 0.6, z * 0.5);
}
/** Turn the head; the neck takes a third. */
export function look(rig, x = 0, y = 0, z = 0) {
  add(rig.neck, x * 0.3, y * 0.35, z * 0.3);
  add(rig.head, x * 0.7, y * 0.65, z * 0.7);
}
export const breathe = (rig, s, k = 1) => rig.torso.scale.set(1 + 0.014 * k * s, 1 + 0.006 * k * s, 1 + 0.022 * k * s);

// ------------------------------------------------------------------ hands
// curl: how far index, middle and little finger close (0 straight … 1 fist)
// thumb: [towards the palm, across the palm, bend]
export const HANDS = {
  relaxed: { curl: [0.24, 0.30, 0.36], spread: 0.05, thumb: [0.08, 0.10, 0.25] },
  open: { curl: [-0.03, -0.02, -0.02], spread: 0.27, thumb: [-0.24, -0.30, -0.12] },
  flat: { curl: [0.03, 0.03, 0.05], spread: 0.03, thumb: [0.04, 0.05, 0.05] },
  soft: { curl: [0.14, 0.18, 0.24], spread: 0.10, thumb: [-0.04, -0.05, 0.10] },
  fist: { curl: [1, 1, 1], spread: 0, thumb: [0.64, 0.80, 0.75] },
  point: { curl: [0.0, 1, 1], spread: 0, thumb: [0.60, 0.76, 0.70] },
  thumbUp: { curl: [1, 1, 1], spread: 0, thumb: [-0.80, 0.12, -0.10] },
  hold: { curl: [0.62, 0.66, 0.72], spread: 0.02, thumb: [0.34, 0.42, 0.35] },
};
export function hand(rig, side, pose = HANDS.relaxed, wiggle = null) {
  const s = side === 'L' ? -1 : 1;
  rig['fingers' + side].forEach(([a, b], i) => {
    const c = pose.curl[i] + (wiggle ? wiggle[i] : 0);
    a.rotation.set((i - 1) * pose.spread, 0, s * c * 1.42);
    b.rotation.set(0, 0, s * max(c, -0.05) * 1.62);
  });
  const [a, b] = rig['thumb' + side], [x, z, c] = pose.thumb;
  a.rotation.set(x, 0, s * z);
  b.rotation.set(max(0, x) * 0.35, 0, s * c * 1.1);
}
export const blendHand = (A, B, k) => ({ curl: mix3(A.curl, B.curl, k), spread: lerp(A.spread, B.spread, k), thumb: mix3(A.thumb, B.thumb, k) });

/** Arm at the side of the body, slightly bent, like in the reference picture. */
export function hang(rig, side, { out = 0.13, fwd = 0.02, bend = 0.30, turn = 0.35, pose = HANDS.relaxed } = {}) {
  const s = side === 'L' ? 1 : -1;
  rig['shoulder' + side].rotation.set(fwd, 0, s * out);
  rig['elbow' + side].rotation.set(-bend, 0, s * -0.02);
  rig['fore' + side].rotation.set(0, s * -turn, 0);
  rig['wrist' + side].rotation.set(0.04, 0, s * -0.03);
  hand(rig, side, pose);
}
/** Hand on the waist, elbow out. */
export function onHip(rig, side, lift = 0) {
  const s = side === 'L' ? 1 : -1;
  reach(rig, side, [s * 0.525, -0.235 + lift, 0.03], { pole: [s, -0.12, -0.42], hand: { fingers: [s * -0.30, -0.72, 0.62], back: [s * 0.95, -0.12, 0.30] } });
  hand(rig, side, HANDS.relaxed);
}

// ------------------------------------------------------------------ tail, ears, hair
/** Travelling wave down the tail. n: swings per loop. */
export function wag(rig, a, amp = 0.16, { lag = 0.62, lift = 0, curl = 0, side = 0 } = {}) {
  rig.tail.forEach((seg, i) => {
    seg.rotation.y += amp * (0.42 + 0.17 * i) * sin(a - i * lag) + side / 6;
    seg.rotation.x += (i === 0 ? lift : 0) + curl * (0.5 + 0.12 * i) + amp * 0.18 * sin(2 * a - i * lag);
  });
}
/** Ears: tilt > 0 outwards / down, back > 0 to the rear; the tips follow a little later. */
export function ears(rig, { L = [0, 0], R = [0, 0], tip = 0.5 } = {}) {
  add(rig.earL, -L[1], 0, -L[0]); add(rig.ear2L, -L[1] * tip, 0, -L[0] * tip);
  add(rig.earR, -R[1], 0, R[0]); add(rig.ear2R, -R[1] * tip, 0, R[0] * tip);
}
export { reach, plant, ease };
