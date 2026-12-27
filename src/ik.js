// Two-bone solvers for arms and legs. Clips say where a hand or a foot is, the joints follow.
import * as THREE from 'three';

const v = () => new THREE.Vector3();
const [S, T, E, D, U, F, X, Y, Z, W, P] = Array.from({ length: 11 }, v);
const M = new THREE.Matrix4();
const [Q, QP, QW, QE] = Array.from({ length: 4 }, () => new THREE.Quaternion());

const frame = (y, z, out) => { // orthonormal frame: y given, z as close as possible
  Y.copy(y).normalize();
  Z.copy(z).addScaledVector(Y, -z.dot(Y)).normalize();
  X.crossVectors(Y, Z);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
};
function bend(a, b, target, pole) { // S: root joint, returns E: middle joint
  D.subVectors(target, S);
  const d = Math.min(Math.max(D.length(), Math.abs(a - b) + 1e-3), (a + b) * 0.9995);
  D.normalize();
  P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
  const c = (a * a + d * d - b * b) / (2 * a * d);
  E.copy(S).addScaledVector(D, a * c).addScaledVector(P, a * Math.sqrt(Math.max(0, 1 - c * c)));
  T.copy(S).addScaledVector(D, d);
}

/**
 * Put a wrist at `target`. `space` is the node whose coordinates are used (chest, head, root …).
 * pole: where the elbow points. hand: { fingers, back } directions, or null to follow the forearm.
 */
export function reach(rig, side, target, { space = rig.chest, pole = [0, -1, 0], hand = null, roll = 0 } = {}) {
  const up = rig['shoulder' + side], el = rig['elbow' + side], fo = rig['fore' + side], wr = rig['wrist' + side];
  up.parent.updateWorldMatrix(true, false);
  space.updateWorldMatrix(true, false);
  S.setFromMatrixPosition(up.parent.matrixWorld);
  W.set(...target).applyMatrix4(space.matrixWorld);
  space.getWorldQuaternion(QP);
  bend(rig.len['upper' + side], rig.len['lower' + side], W, F.set(...pole).applyQuaternion(QP));
  U.subVectors(E, S).normalize();
  F.subVectors(T, E).normalize();
  D.copy(F).addScaledVector(U, -F.dot(U));
  if (D.lengthSq() < 1e-6) D.copy(P).negate();
  frame(U.clone().negate(), D, QW);
  up.parent.getWorldQuaternion(Q);
  setUpperArm(rig, side, Q.invert().multiply(QW));
  // forearm: same hinge axis, points at the wrist
  X.crossVectors(U, D).normalize().negate();
  Y.copy(F).negate();
  Z.crossVectors(X, Y);
  QE.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  el.quaternion.copy(QW.clone().invert().multiply(QE));
  fo.quaternion.identity();
  wr.quaternion.identity();
  if (hand) aim(rig, side, hand, QP, QE);
  if (roll) fo.quaternion.multiply(Q.setFromAxisAngle(Y.set(0, 1, 0), roll));
}

/** The shoulder only swings; its twist is spread along the sleeve by a second joint. */
export function setUpperArm(rig, side, q) {
  const t = new THREE.Quaternion(0, q.y, 0, q.w);
  if (t.lengthSq() < 1e-8) t.set(0, 0, 0, 1);
  t.normalize();
  if (t.w < 0) t.set(-t.x, -t.y, -t.z, -t.w);
  rig['twist' + side].quaternion.copy(t);
  rig['shoulder' + side].quaternion.copy(q).multiply(t.clone().invert());
}

/** Turn the hand: fingers / back-of-hand directions in the given space. The forearm takes the twist. */
function aim(rig, side, hand, space, forearm) {
  const s = side === 'L' ? 1 : -1;
  Y.set(...hand.fingers).normalize().negate();
  X.set(...hand.back).multiplyScalar(s);
  X.addScaledVector(Y, -X.dot(Y)).normalize();
  Z.crossVectors(X, Y);
  const want = new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(X, Y, Z)).premultiply(space);
  const rel = forearm.clone().invert().multiply(want); // elbow -> hand
  const inv = rel.clone().invert();
  const twist = new THREE.Quaternion(0, inv.y, 0, inv.w).normalize();
  if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w);
  rig['fore' + side].quaternion.copy(twist.invert());
  rig['wrist' + side].quaternion.copy(rig['fore' + side].quaternion.clone().invert().multiply(rel));
}

const BALL = [-0.21, 0.30], HEEL = [-0.264, -0.13]; // [y, z] of the ball and the heel seen from the ankle

/**
 * Stand on the ground: put an ankle at its rest place plus `at` (model units).
 * foot: [pitch, yaw, roll] of the shoe; pitch > 0 rolls over the ball (toes stay flat), < 0 over the heel.
 * out: how far the knee turns outwards. air: 0 the shoe rolls on the ground … 1 it hangs free.
 */
export function plant(rig, side, at = [0, 0, 0], { foot = [0, 0, 0], out = 0.18, air = 0 } = {}) {
  const s = side === 'L' ? 1 : -1, hip = rig['hip' + side], knee = rig['knee' + side], ankle = rig['ankle' + side], r = rig.legRest[side];
  const p = foot[0], [by, bz] = p > 0 ? BALL : HEEL, c = Math.cos(p), n = Math.sin(p);
  const down = 1 - air, dy = down * (by - (by * c - bz * n)), dz = down * (bz - (by * n + bz * c)), yaw = s * 0.26 + foot[1];
  hip.parent.updateWorldMatrix(true, false);
  rig.root.updateWorldMatrix(true, false);
  S.setFromMatrixPosition(hip.parent.matrixWorld);
  W.set(r.ankle.x + at[0] + dz * Math.sin(yaw), r.ankle.y + at[1] + dy, r.ankle.z + at[2] + dz * Math.cos(yaw)).applyMatrix4(rig.root.matrixWorld);
  rig.root.getWorldQuaternion(QP);
  bend(r.a, r.b, W, F.set(s * out + Math.sin(foot[1]), 0, 1).applyQuaternion(QP).clone());
  const pole = P.clone(), low = T.clone().sub(E).normalize();
  U.subVectors(E, S).normalize();
  frame(U.clone().negate(), pole, QW);
  const hinge = X.clone(); // the knee is a hinge: thigh and shin share this axis, however far it bends
  QW.multiply(r.upperInv);
  hip.parent.getWorldQuaternion(Q);
  hip.quaternion.copy(Q.invert().multiply(QW));
  low.negate();
  QE.setFromRotationMatrix(M.makeBasis(hinge, low, Z.crossVectors(hinge, low))).multiply(r.lowerInv);
  knee.quaternion.copy(QW.clone().invert().multiply(QE));
  // the shoe points `yaw` outwards at rest, so pitch and roll happen around its own axes
  const turn = new THREE.Quaternion().setFromAxisAngle(Y.set(0, 1, 0), s * 0.26);
  const f = new THREE.Quaternion().setFromEuler(new THREE.Euler(p, foot[1] + s * 0.26, foot[2], 'YXZ')).multiply(turn.clone().invert()).premultiply(QP);
  ankle.quaternion.copy(QE.clone().invert().multiply(f));
  if (p > 0) rig['toe' + side].quaternion.copy(turn).multiply(Q.setFromAxisAngle(X.set(1, 0, 0), -p * down)).multiply(turn.invert());
}

/** Rest data the solvers need, measured once on the bind pose. */
export function measure(rig) {
  rig.len = {};
  rig.legRest = {};
  const pos = (n) => new THREE.Vector3().setFromMatrixPosition(n.matrixWorld);
  for (const side of ['L', 'R']) {
    const s = pos(rig['shoulder' + side]), e = pos(rig['elbow' + side]), w = pos(rig['wrist' + side]);
    rig.len['upper' + side] = s.distanceTo(e);
    rig.len['lower' + side] = e.distanceTo(w);
    const h = pos(rig['hip' + side]), k = pos(rig['knee' + side]), a = pos(rig['ankle' + side]), fwd = new THREE.Vector3(0, 0, 1);
    rig.legRest[side] = {
      a: h.distanceTo(k), b: k.distanceTo(a), ankle: a,
      upperInv: frame(h.clone().sub(k), fwd, new THREE.Quaternion()).invert(),
      lowerInv: frame(k.clone().sub(a), fwd, new THREE.Quaternion()).invert(),
    };
  }
}
