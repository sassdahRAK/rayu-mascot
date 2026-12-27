// Action library for the Rayu 3D mascot — mirrors the reaction vocabulary of the
// Telegram sticker pack in mascot/UtyaDuck_batch_tgs.zip (110 animated stickers).
// Every clip is frame-rate independent: update(tSeconds, rig, state) mutates the rig
// after resetRig() restored the rest pose, so clips can be blended/retargeted freely.
import { ease } from './util.js';

const TAU = Math.PI * 2;
const PI = Math.PI;
const sin = Math.sin;
const cos = Math.cos;

// ---------- small rig helpers ----------
const add = (node, x = 0, y = 0, z = 0) => {
  node.rotation.x += x; node.rotation.y += y; node.rotation.z += z;
};
const move = (node, x = 0, y = 0, z = 0) => {
  node.position.x += x; node.position.y += y; node.position.z += z;
};
const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function poseArm(rig, S, sh = [0, 0, 0], el = [0, 0, 0], wr = [0, 0, 0]) {
  rig['shoulder' + S].rotation.set(sh[0], sh[1], sh[2]);
  rig['elbow' + S].rotation.set(el[0], el[1], el[2]);
  rig['wrist' + S].rotation.set(wr[0], wr[1], wr[2]);
}
function addArm(rig, S, sh = [0, 0, 0], el = [0, 0, 0], wr = [0, 0, 0]) {
  add(rig['shoulder' + S], sh[0], sh[1], sh[2]);
  add(rig['elbow' + S], el[0], el[1], el[2]);
  add(rig['wrist' + S], wr[0], wr[1], wr[2]);
}
function lerpArm(rig, S, A, B, k) {
  poseArm(rig, S, [0, 1, 2].map((i) => lerp(A[0][i], B[0][i], k)), [0, 1, 2].map((i) => lerp(A[1][i], B[1][i], k)), [0, 1, 2].map((i) => lerp(A[2][i], B[2][i], k)));
}

/** Bend one leg (thigh forward by a, knee back 2a, foot flat) — adds to current rotation. */
function bendLeg(rig, S, a) {
  if (a <= 0) return;
  add(rig['hip' + S], -a, 0, 0);
  add(rig['knee' + S], 2 * a, 0, 0);
  add(rig['ankle' + S], -a, 0, 0);
}
/** Symmetric squat: both knees bend by a, hips drop to keep feet planted. */
function squat(rig, a) {
  if (a <= 0) return;
  bendLeg(rig, 'L', a);
  bendLeg(rig, 'R', a);
  move(rig.hips, 0, -0.74 * (1 - cos(a)), 0);
  add(rig.spine, a * 0.42, 0, 0);
}
/** Keyframe interpolation: keys = [[time, value], ...] over 0..dur. */
function kf(t, dur, keys, loop = true, easeFn = ease.inOut) {
  if (loop) t = ((t % dur) + dur) % dur;
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t >= t0 && t <= t1) return lerp(v0, v1, easeFn((t - t0) / Math.max(1e-6, t1 - t0)));
  }
  return last[1];
}
/** Tail helper: wave every tail joint. */
function tailWave(rig, t, amp, speed, phase = 0, axis = 'y') {
  rig.tail.forEach((seg, i) => {
    const a = amp * (0.55 + i * 0.22);
    if (axis === 'y') add(seg, 0, a * sin(speed * t - i * 0.55 + phase), 0);
    else add(seg, a * sin(speed * t - i * 0.55 + phase), 0, 0);
  });
}

function restArms(rig, out = 0.18) {
  poseArm(rig, 'L', [0.04, 0, out + 0.02], [-0.22, 0, 0.04], [0.05, 0, 0]);
  poseArm(rig, 'R', [0.04, 0, -out - 0.02], [-0.22, 0, -0.04], [0.05, 0, 0]);
}
function handOnHip(rig, S) {
  const s = S === 'L' ? 1 : -1;
  poseArm(rig, S, [0.22, s * 0.30, s * 0.70], [-0.42, s * 0.55, s * 1.28], [-0.2, 0, s * 0.45]);
}

// =====================================================================================
//  ACTION LIBRARY
//  Each action: { id, title, icon, group, dur, loop, refs, update(t, rig, st) }
//  st.eyeOpen (0..1.2) lets an action override the blink layer (default 1).
// =====================================================================================
export const ACTIONS = [
  // ------------------------------------------------------------- FRIENDLY
  {
    id: 'wave', title: 'Hello · Wave', icon: '👋', group: 'Friendly', dur: 1.9, loop: true, refs: [85, 129],
    update(t, rig, st) {
      const w = TAU / this.dur;
      restArms(rig, 0.16);
      // right arm raised, palm to camera, waving from the elbow
      const wave = sin(2 * w * t);
      poseArm(rig, 'R', [-0.10, 0.10, -2.32 + 0.05 * wave], [-0.10, 0, -0.62 + 0.34 * wave], [0.10, 0.15, 0.10 + 0.16 * sin(2 * w * t + 0.7)]);
      poseArm(rig, 'L', [0.06, 0, 0.20], [-0.30, 0, 0.06], [0.05, 0, 0]);
      // friendly body language
      add(rig.hips, 0, 0, 0.025 * sin(w * t));
      add(rig.spine, 0, 0.04 * sin(w * t), -0.03 * sin(w * t));
      add(rig.head, 0.03 * sin(2 * w * t + 0.8), 0.05 * sin(w * t), 0.075 + 0.035 * sin(w * t));
      move(rig.hips, 0, 0.012 * sin(2 * w * t), 0);
      add(rig.earL, 0, 0, 0.06 * sin(2 * w * t));
      add(rig.earR, 0, 0, -0.06 * sin(2 * w * t + 0.5));
      tailWave(rig, t, 0.24, w);
      add(rig.tail[0], 0.05 * sin(w * t), 0, 0);
    },
  },
  {
    id: 'idle', title: 'Idle · Breathe', icon: '🧍', group: 'Friendly', dur: 3.6, loop: true, refs: [91, 119],
    update(t, rig) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      const c = sin(w * t + 0.7);
      restArms(rig, 0.19);
      // breathing
      move(rig.spine, 0, 0.010 * s, 0);
      rig.torso.scale.set(1 + 0.012 * s, 1 + 0.006 * s, 1 + 0.016 * s);
      move(rig.shoulderL, 0, 0.007 * s, 0);
      move(rig.shoulderR, 0, 0.007 * s, 0);
      // relaxed sway
      add(rig.hips, 0, 0, 0.014 * sin(w * t + 0.4));
      move(rig.hips, 0.012 * sin(w * t + 0.4), 0, 0);
      add(rig.spine, 0.012 * sin(w * t), 0, -0.012 * sin(w * t + 0.4));
      add(rig.head, 0.02 * sin(w * t + 1.1), 0.07 * sin(w * t + 0.2), 0.02 * sin(w * t + 0.9));
      addArm(rig, 'L', [0.03 * c, 0, 0.025 * s], [-0.03 * c, 0, 0], [0, 0, 0]);
      addArm(rig, 'R', [0.03 * c, 0, -0.025 * s], [-0.03 * c, 0, 0], [0, 0, 0]);
      add(rig.earL, 0, 0, 0.035 * sin(2 * w * t + 1.2));
      add(rig.earR, 0, 0, -0.035 * sin(2 * w * t + 2.0));
      tailWave(rig, t, 0.13, w, 0.5);
      add(rig.tail[0], 0.035 * sin(w * t + 1), 0, 0);
    },
  },
  {
    id: 'nod', title: 'Yes · Nod', icon: '✅', group: 'Friendly', dur: 0.95, loop: true, refs: [91],
    update(t, rig) {
      const w = TAU / this.dur;
      restArms(rig, 0.19);
      const nod = 0.5 - 0.5 * cos(2 * w * t); // two nods per loop
      add(rig.head, 0.30 * nod, 0, 0);
      add(rig.neck, 0.10 * nod, 0, 0);
      add(rig.spine, 0.05 * nod, 0, 0);
      move(rig.hips, 0, -0.018 * nod, 0);
      bendLeg(rig, 'L', 0.05 * nod);
      bendLeg(rig, 'R', 0.05 * nod);
      add(rig.browL, 0, 0, 0.05 * nod);
      add(rig.browR, 0, 0, -0.05 * nod);
      move(rig.browL, 0, 0.015 * nod, 0);
      move(rig.browR, 0, 0.015 * nod, 0);
      addArm(rig, 'L', [0.10 * nod, 0, 0.02], [-0.06 * nod, 0, 0]);
      addArm(rig, 'R', [0.10 * nod, 0, -0.02], [-0.06 * nod, 0, 0]);
      tailWave(rig, t, 0.14, w);
    },
  },
  {
    id: 'shake', title: 'No · Shake', icon: '🙅', group: 'Friendly', dur: 0.95, loop: true, refs: [91],
    update(t, rig, st) {
      const w = TAU / this.dur;
      restArms(rig, 0.19);
      const sh = sin(2 * w * t);
      add(rig.head, 0, 0.46 * sh, 0.05 * sh);
      add(rig.neck, 0, 0.12 * sh, 0);
      add(rig.spine, 0, 0.08 * sh, 0.02 * sh);
      // stop palm up, wagging
      poseArm(rig, 'R', [-0.55, 0.15, -0.55], [-1.65, 0.10, 0.55 + 0.28 * sh], [0.1, 0.2, 0.15]);
      // stern brows
      add(rig.browL, 0, 0, -0.16);
      add(rig.browR, 0, 0, 0.16);
      move(rig.browL, 0, -0.02, 0);
      move(rig.browR, 0, -0.02, 0);
      add(rig.earL, 0, 0, 0.05);
      add(rig.earR, 0, 0, -0.05);
      tailWave(rig, t, 0.10, 2 * w, PI);
    },
  },
  {
    id: 'thumbsup', title: 'OK · Thumbs Up', icon: '👍', group: 'Friendly', dur: 1.6, loop: true, refs: [85],
    update(t, rig) {
      const w = TAU / this.dur;
      restArms(rig, 0.18);
      const pump = 0.5 - 0.5 * cos(2 * w * t);
      const sway = sin(w * t);
      // right fist up in front of the chest, pumping twice; left hand on hip
      poseArm(rig, 'R', [-1.168 - 0.08 * pump, 0.251, -1.084], [-2.011 - 0.12 * pump, -0.372, 1.03], [0.49, 0.534, 0.241 + 0.25 * sway]);
      handOnHip(rig, 'L');
      add(rig.spine, -0.05 - 0.03 * pump, -0.08, 0.055 * sway);
      add(rig.head, 0.10 * pump - 0.03, -0.06, 0.06 * sway + 0.05);
      move(rig.hips, 0.03 * sway, 0.012 * pump, 0);
      bendLeg(rig, 'R', 0.06 + 0.06 * pump);
      add(rig.browL, 0, 0, 0.04 * pump + 0.05 * sway);
      add(rig.browR, 0, 0, -0.04 * pump + 0.05 * sway);
      tailWave(rig, t, 0.18, w);
      add(rig.tail[0], 0.06 * sway, 0, 0);
    },
  },
  {
    id: 'clap', title: 'Clap', icon: '👏', group: 'Friendly', dur: 0.9, loop: true, refs: [91, 160],
    update(t, rig, st) {
      const w = TAU / 0.45; // one clap per 0.45 s → two per loop
      restArms(rig, 0.16);
      const sep = 0.5 + 0.5 * cos(w * t); // 1 = open, 0 = clap
      // solved arm path at chest height: open → mid → closed
      const Popen = [[-0.564, -0.221, 0.43], [-1.785, 0.109, -0.64], [0.287, 0.133, -0.574]];
      const Pmid = [[-0.807, -0.147, 0.39], [-2.3, -0.167, -1.194], [0.183, 0.247, 0.087]];
      const Pclose = [[-1.754, 0.137, 0.004], [-0.443, -0.554, -1.653], [0.452, -0.296, -0.201]];
      const mirror = (p) => p.map((v) => [v[0], -v[1], -v[2]]);
      if (sep > 0.5) {
        const k = (sep - 0.5) * 2;
        lerpArm(rig, 'L', Pmid, Popen, k);
        lerpArm(rig, 'R', mirror(Pmid), mirror(Popen), k);
      } else {
        const k = sep * 2;
        lerpArm(rig, 'L', Pclose, Pmid, k);
        lerpArm(rig, 'R', mirror(Pclose), mirror(Pmid), k);
      }
      // bouncy delight
      move(rig.hips, 0, 0.022 * sep, 0);
      add(rig.spine, 0.04 + 0.05 * sep, 0, 0);
      add(rig.head, 0.05 + 0.07 * sep, 0, 0.05 * sin(w * t + 0.8));
      add(rig.hips, 0, 0, 0.03 * sin(w * t + 0.8));
      bendLeg(rig, 'L', 0.06 + 0.05 * sep);
      bendLeg(rig, 'R', 0.06 + 0.05 * sep);
      st.eyeOpen = 0.62 + 0.15 * sep;
      add(rig.earL, 0, 0, 0.08 * sep);
      add(rig.earR, 0, 0, -0.08 * sep);
      tailWave(rig, t, 0.20, 2 * w, 0.4);
    },
  },
  {
    id: 'cheer', title: 'Cheer · Hooray', icon: '🙌', group: 'Friendly', dur: 1.1, loop: true, refs: [160],
    update(t, rig, st) {
      const w = TAU / 0.55; // two pumps / hops per loop
      const p = w * t;
      const hop = Math.pow(Math.abs(sin(p)), 0.8);
      const pump = sin(p);
      restArms(rig, 0.2);
      // both arms overhead, pumping alternately
      poseArm(rig, 'L', [-0.18, 0.1, 2.32 + 0.26 * pump], [-0.12, 0, 0.12 + 0.12 * pump], [0, 0, 0.1]);
      poseArm(rig, 'R', [-0.18, -0.1, -2.32 + 0.26 * pump], [-0.12, 0, -0.12 + 0.12 * pump], [0, 0, -0.1]);
      move(rig.root, 0, 0.075 * hop, 0);
      squat(rig, 0.22 * (1 - hop));
      add(rig.spine, -0.08 + 0.04 * sin(2 * p), 0.06 * pump, 0);
      add(rig.head, -0.16 + 0.05 * sin(2 * p), 0.05 * pump, 0.04 * sin(p));
      add(rig.earL, 0, 0, 0.10 * sin(2 * p));
      add(rig.earR, 0, 0, -0.10 * sin(2 * p));
      st.eyeOpen = 1.06;
      move(rig.browL, 0, 0.03, 0); move(rig.browR, 0, 0.03, 0);
      tailWave(rig, t, 0.30, 2 * w, 0.3);
      add(rig.tail[0], 0.12 * hop, 0, 0);
    },
  },
  {
    id: 'love', title: 'Send Love', icon: '💖', group: 'Friendly', dur: 2.6, loop: true, refs: [72, 134],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      const pat = 0.5 - 0.5 * cos(4 * w * t);
      restArms(rig, 0.18);
      // both paws up beside the cheeks + hearts floating away
      const L = [[-1.978, -0.565, 0.281], [-1.102 + 0.06 * pat, 0.402, 0.196 + 0.10 * pat], [-0.069, 0.565, -0.063]];
      poseArm(rig, 'L', L[0], L[1], L[2]);
      poseArm(rig, 'R', [L[0][0], -L[0][1], -L[0][2]], [L[1][0], -L[1][1], -L[1][2] + 0.10 * pat], [L[2][0], -L[2][1], -L[2][2]]);
      add(rig.hips, 0, 0, 0.05 * s);
      move(rig.hips, 0.025 * s, 0.012 * sin(2 * w * t), 0);
      add(rig.spine, 0, 0, -0.07 * s);
      add(rig.head, -0.06 + 0.03 * pat, 0.08 * s, -0.10 * s + 0.05);
      bendLeg(rig, 'L', 0.05 + 0.04 * Math.max(0, s));
      bendLeg(rig, 'R', 0.05 + 0.04 * Math.max(0, -s));
      add(rig.earL, 0, 0, 0.05 * sin(2 * w * t));
      add(rig.earR, 0, 0, -0.05 * sin(2 * w * t));
      st.eyeOpen = 0.94;
      tailWave(rig, t, 0.22, w);
      // floating hearts
      const hearts = rig.extras.hearts;
      rig.extras.heartsGroup.visible = true;
      const xs = [-0.72, 0.72, -1.05, 1.05, 0.30];
      for (let i = 0; i < hearts.length; i++) {
        const h = hearts[i];
        const ph = ((t / this.dur) + i / hearts.length) % 1;
        h.visible = true;
        const sway = sin(TAU * ph * 1.5 + i * 1.7);
        h.position.set(xs[i] * (1 + 0.30 * ph) + 0.07 * sway, 2.92 + ph * 1.0, 0.55 + 0.1 * cos(i * 2.2));
        const sc = (0.32 + 0.68 * sin(PI * Math.min(1, ph * 1.25))) * (i % 2 ? 0.75 : 1.0);
        h.scale.setScalar(Math.max(0.001, sc));
        h.rotation.set(0, 0.25 * sway, 0.30 * sin(TAU * ph + i));
      }
    },
  },

  // ------------------------------------------------------------- MOTION
  {
    id: 'jump', title: 'Jump for Joy', icon: '🦘', group: 'Motion', dur: 1.25, loop: true, refs: [160],
    update(t, rig, st) {
      const D = this.dur;
      restArms(rig, 0.18);
      // phases: 0–0.22 crouch, 0.22–0.80 airborne, 0.80–1.25 land & recover
      const airT = clamp01((t - 0.26) / 0.50);
      const air = t >= 0.26 && t <= 0.76 ? 4 * airT * (1 - airT) : 0;
      const crouch = kf(t, D, [[0, 0], [0.2, 0.62], [0.28, 0.04], [0.76, 0.03], [0.86, 0.58], [1.05, 0.06], [D, 0]]);
      const up = kf(t, D, [[0, 0.12], [0.2, -0.22], [0.32, 1], [0.70, 1], [0.86, 0.05], [D, 0.12]]);
      squat(rig, Math.max(0, crouch));
      move(rig.root, 0, 0.58 * air, 0);
      // arms: swing back then throw up in a V
      rig.shoulderL.rotation.z = 0.20 + up * 2.35;
      rig.shoulderR.rotation.z = -0.20 - up * 2.35;
      add(rig.shoulderL, -0.15 - 0.25 * up, 0, 0);
      add(rig.shoulderR, -0.15 - 0.25 * up, 0, 0);
      add(rig.elbowL, -0.1, 0, 0.15 * up);
      add(rig.elbowR, -0.1, 0, -0.15 * up);
      // legs tuck in the air, toes point
      add(rig.hipL, -0.42 * air, 0, 0.10 * air);
      add(rig.hipR, -0.42 * air, 0, -0.10 * air);
      add(rig.kneeL, 0.75 * air, 0, 0);
      add(rig.kneeR, 0.75 * air, 0, 0);
      add(rig.ankleL, 0.45 * air, 0, 0);
      add(rig.ankleR, 0.45 * air, 0, 0);
      add(rig.spine, -0.05 * air, 0, 0);
      add(rig.head, -0.16 * air + 0.03, 0, 0);
      st.eyeOpen = 1 + 0.06 * air;
      add(rig.earL, 0.10 * air, 0, 0.05 + 0.16 * air);
      add(rig.earR, 0.10 * air, 0, -0.05 - 0.16 * air);
      // tail whips up in the air
      add(rig.tail[0], 0.35 * air + 0.1 * crouch, 0, 0);
      rig.tail.forEach((seg, i) => { if (i > 0) add(seg, -0.12 * air, 0, 0); });
      tailWave(rig, t, 0.10, 8);
    },
  },
  {
    id: 'dance', title: 'Dance', icon: '🕺', group: 'Motion', dur: 2.4, loop: true, refs: [160, 87],
    update(t, rig, st) {
      const w = TAU / 1.2; // one sway per 1.2 s (two per loop)
      const sw = sin(w * t);
      const beat = Math.abs(sin(TAU * t / 0.6)); // bounce every 0.6 s
      restArms(rig, 0.18);
      // hip sway & bounce
      add(rig.hips, 0, 0.10 * sw, 0.11 * sw);
      move(rig.hips, 0.055 * sw, -0.055 + 0.05 * beat, 0);
      add(rig.spine, 0.03, -0.12 * sw, -0.15 * sw);
      add(rig.head, 0.04 * sin(2 * w * t), 0.16 * sw, 0.12 * sw);
      // alternating arm pumps
      rig.shoulderL.rotation.set(-0.15 - 0.35 * sw, 0, 1.20 + 1.25 * sw);
      rig.elbowL.rotation.set(-0.35 - 0.35 * sw, 0, -0.55 - 0.55 * sw);
      rig.wristL.rotation.set(0, 0, 0.2 * sin(TAU * t / 0.6));
      rig.shoulderR.rotation.set(-0.15 + 0.35 * sw, 0, -1.20 + 1.25 * sw);
      rig.elbowR.rotation.set(-0.35 + 0.35 * sw, 0, 0.55 - 0.55 * sw);
      rig.wristR.rotation.set(0, 0, -0.2 * sin(TAU * t / 0.6));
      // leg bounce, weight on the sway side
      const aL = 0.06 + 0.22 * Math.max(0, sw) + 0.10 * (1 - beat);
      const aR = 0.06 + 0.22 * Math.max(0, -sw) + 0.10 * (1 - beat);
      bendLeg(rig, 'L', aL);
      bendLeg(rig, 'R', aR);
      add(rig.hipL, 0, 0, 0.05); add(rig.hipR, 0, 0, -0.05);
      st.eyeOpen = 0.82 + 0.16 * beat;
      add(rig.earL, 0, 0, 0.12 * sin(2 * w * t + 0.4));
      add(rig.earR, 0, 0, -0.12 * sin(2 * w * t + 0.4));
      tailWave(rig, t, 0.34, w, 0.2);
      add(rig.tail[0], 0.10 * sin(2 * w * t), 0, 0.10 * sw);
    },
  },
  {
    id: 'run', title: 'Run', icon: '🏃', group: 'Motion', dur: 0.72, loop: true, refs: [80],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const ph = w * t;
      restArms(rig, 0.18);
      // legs
      rig.hipL.rotation.set(-0.22 - 0.80 * sin(ph), 0, 0.03);
      rig.kneeL.rotation.set(0.42 + 0.85 * (0.5 + 0.5 * cos(ph - 0.7)), 0, 0);
      rig.ankleL.rotation.set(-0.20 + 0.28 * sin(ph), 0.06, 0);
      const pr = ph + PI;
      rig.hipR.rotation.set(-0.22 - 0.80 * sin(pr), 0, -0.03);
      rig.kneeR.rotation.set(0.42 + 0.85 * (0.5 + 0.5 * cos(pr - 0.7)), 0, 0);
      rig.ankleR.rotation.set(-0.20 + 0.28 * sin(pr), -0.06, 0);
      // body bob & lean
      add(rig.hips, 0.14, 0, 0.05 * sin(ph));
      move(rig.hips, 0, -0.03 + 0.055 * cos(2 * ph), 0);
      add(rig.spine, 0.16, 0.10 * sin(ph), 0);
      add(rig.head, -0.16, -0.06 * sin(ph), 0.03 * sin(ph));
      // opposite arm swing, elbows bent
      rig.shoulderL.rotation.set(0.10 + 0.95 * sin(ph), 0, 0.26);
      rig.elbowL.rotation.set(-1.25 - 0.30 * sin(ph), 0, 0.05);
      rig.wristL.rotation.set(0.05, 0, 0);
      rig.shoulderR.rotation.set(0.10 - 0.95 * sin(ph), 0, -0.26);
      rig.elbowR.rotation.set(-1.25 + 0.30 * sin(ph), 0, -0.05);
      rig.wristR.rotation.set(0.05, 0, 0);
      // ears & tail stream behind
      add(rig.earL, 0.16, 0, -0.08); add(rig.earR, 0.16, 0, 0.08);
      add(rig.tail[0], 0.26, 0.15 * sin(ph), 0);
      rig.tail.forEach((seg, i) => { if (i > 0) add(seg, 0.16, 0.14 * sin(2 * ph - i * 0.7), 0); });
      st.eyeOpen = 1;
    },
  },
  {
    id: 'walk', title: 'Walk', icon: '🚶', group: 'Motion', dur: 1.15, loop: true, refs: [80],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const ph = w * t;
      restArms(rig, 0.18);
      rig.hipL.rotation.set(-0.10 - 0.42 * sin(ph), 0, 0.04);
      rig.kneeL.rotation.set(0.16 + 0.42 * Math.max(0, cos(ph - 0.5)), 0, 0);
      rig.ankleL.rotation.set(-0.10 + 0.16 * sin(ph), 0.06, 0);
      const pr = ph + PI;
      rig.hipR.rotation.set(-0.10 - 0.42 * sin(pr), 0, -0.04);
      rig.kneeR.rotation.set(0.16 + 0.42 * Math.max(0, cos(pr - 0.5)), 0, 0);
      rig.ankleR.rotation.set(-0.10 + 0.16 * sin(pr), -0.06, 0);
      move(rig.hips, 0.028 * sin(ph), 0.022 * Math.abs(sin(ph)) - 0.012, 0);
      add(rig.hips, 0.04, 0.06 * sin(ph), 0.05 * sin(ph));
      add(rig.spine, 0.05, -0.10 * sin(ph), -0.04 * sin(ph));
      add(rig.head, -0.03, 0.04 * sin(ph), 0.03 * sin(ph));
      rig.shoulderL.rotation.set(0.05 + 0.48 * sin(ph), 0, 0.22);
      rig.elbowL.rotation.set(-0.38 - 0.18 * sin(ph), 0, 0.04);
      rig.shoulderR.rotation.set(0.05 - 0.48 * sin(ph), 0, -0.22);
      rig.elbowR.rotation.set(-0.38 + 0.18 * sin(ph), 0, -0.04);
      add(rig.earL, 0, 0, 0.05 * sin(2 * ph)); add(rig.earR, 0, 0, -0.05 * sin(2 * ph));
      tailWave(rig, t, 0.20, w, 0.2);
      add(rig.tail[0], 0.08, 0, 0.08 * sin(ph));
    },
  },
  {
    id: 'spin', title: 'Spin', icon: '🌀', group: 'Motion', dur: 1.5, loop: true, refs: [160],
    update(t, rig, st) {
      const D = this.dur;
      const u = (t % D) / D;
      const k = ease.inOut(u);
      const lift = sin(PI * u);
      restArms(rig, 0.18);
      rig.root.rotation.y = TAU * k;
      move(rig.root, 0, 0.06 * lift, 0);
      // arms out then gathered
      rig.shoulderL.rotation.set(-0.10, 0, 0.55 + 0.95 * lift);
      rig.elbowL.rotation.set(-0.15, 0, 0.25 - 0.15 * lift);
      rig.shoulderR.rotation.set(-0.10, 0, -0.55 - 0.95 * lift);
      rig.elbowR.rotation.set(-0.15, 0, -0.25 + 0.15 * lift);
      add(rig.spine, -0.05 * lift, 0, 0.06 * sin(TAU * u));
      add(rig.head, -0.05 * lift, 0.20 * sin(TAU * u), 0.05 * sin(TAU * u));
      // tiptoe
      add(rig.ankleL, 0.22 * lift, 0, 0); add(rig.ankleR, 0.22 * lift, 0, 0);
      add(rig.kneeL, 0.10 * lift, 0, 0); add(rig.kneeR, 0.10 * lift, 0, 0);
      add(rig.hipL, -0.15 * lift, 0, 0.02); add(rig.hipR, -0.15 * lift, 0, -0.02);
      // tail swings out with the spin
      add(rig.tail[0], 0.25 * lift, 0.55 * sin(TAU * u), 0);
      rig.tail.forEach((seg, i) => { if (i > 0) add(seg, 0, 0.20 * sin(TAU * u - i * 0.6), 0.12 * lift); });
      add(rig.earL, 0, 0, 0.10 * lift); add(rig.earR, 0, 0, -0.10 * lift);
    },
  },
  {
    id: 'stretch', title: 'Wake-Up Stretch', icon: '🙆', group: 'Motion', dur: 2.8, loop: true, refs: [119],
    update(t, rig, st) {
      const D = this.dur;
      restArms(rig, 0.18);
      const up = kf(t, D, [[0, 0], [0.55, 1], [1.55, 1.04], [2.1, 0.02], [D, 0]]);
      const sway = sin((TAU / D) * t) * up;
      rig.shoulderL.rotation.set(-0.2 * up, 0.12 * up, 0.20 + up * 2.55);
      rig.shoulderR.rotation.set(-0.2 * up, -0.12 * up, -0.20 - up * 2.55);
      rig.elbowL.rotation.set(-0.15 * up, 0, 0.12 * up);
      rig.elbowR.rotation.set(-0.15 * up, 0, -0.12 * up);
      rig.wristL.rotation.set(0, 0, 0.15 * up);
      rig.wristR.rotation.set(0, 0, -0.15 * up);
      add(rig.spine, -0.20 * up, 0, 0.10 * sway);
      add(rig.hips, 0, 0, -0.07 * sway);
      move(rig.hips, 0, 0.028 * up, 0);
      add(rig.head, -0.26 * up, 0, 0.08 * sway);
      add(rig.ankleL, 0.16 * up, 0, 0);
      add(rig.ankleR, 0.16 * up, 0, 0);
      st.eyeOpen = 1 - 0.88 * Math.min(1, up * 1.3);
      add(rig.browL, 0, 0, 0.10 * up); add(rig.browR, 0, 0, -0.10 * up);
      add(rig.tail[0], 0.32 * up, 0.16 * sway, 0);
      tailWave(rig, t, 0.12, TAU / 1.4, 0.2);
      add(rig.earL, 0, 0, 0.10 * up); add(rig.earR, 0, 0, -0.10 * up);
    },
  },
  {
    id: 'peek', title: 'Peek-a-Boo', icon: '🙈', group: 'Motion', dur: 2.2, loop: true, refs: [129, 130],
    update(t, rig, st) {
      const D = this.dur;
      restArms(rig, 0.18);
      const cover = kf(t, D, [[0, 1], [0.50, 1], [0.82, 0.02], [1.45, 0.02], [1.8, 1], [D, 1]]);
      const open = 1 - cover;
      // hands over eyes → arms flung wide
      const A = [[-2.0, -0.688, 0.0], [-0.861, 0.002, 0.007], [0.133, -0.322, 0.016]];
      const B = [[-0.20, 0.0, 1.60], [-0.25, 0, 0.30], [0, 0, 0.15]];
      const mirror = (p) => p.map((v) => [v[0], -v[1], -v[2]]);
      lerpArm(rig, 'L', A, B, open);
      lerpArm(rig, 'R', mirror(A), mirror(B), open);
      add(rig.hips, 0, 0, 0.09 * open * sin(TAU * t / 0.45));
      move(rig.hips, 0, 0.035 * open + 0.012 * cover * sin(TAU * t * 2), 0);
      add(rig.spine, 0.06 * cover - 0.05 * open, 0.10 * open * sin(TAU * t / 1.1), 0.08 * open * sin(TAU * t / 0.45));
      add(rig.head, 0.14 * cover - 0.05 * open, 0.12 * open * sin(TAU * t / 1.1), 0.14 * open * sin(TAU * t / 0.45));
      add(rig.earL, 0, 0, 0.10 * open); add(rig.earR, 0, 0, -0.10 * open);
      bendLeg(rig, 'L', 0.06 + 0.12 * cover); bendLeg(rig, 'R', 0.06 + 0.12 * cover);
      st.eyeOpen = 0.10 + 1.02 * open;
      move(rig.browL, 0, 0.03 * open, 0); move(rig.browR, 0, 0.03 * open, 0);
      tailWave(rig, t, 0.16 + 0.16 * open, TAU / 0.9, 0.3);
    },
  },
  {
    id: 'sit', title: 'Sit & Rest', icon: '🛋️', group: 'Motion', dur: 3.2, loop: true, refs: [152, 145, 156],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      restArms(rig, 0.18);
      // drop onto the floor, legs stretched forward
      rig.hips.position.y = 0.455;
      rig.hips.position.z = -0.12;
      rig.hipL.rotation.set(-1.42, 0, 0.20);
      rig.hipR.rotation.set(-1.42, 0, -0.20);
      rig.kneeL.rotation.set(0.30 + 0.03 * s, 0, 0);
      rig.kneeR.rotation.set(0.30 - 0.03 * s, 0, 0);
      rig.ankleL.rotation.set(0.30, 0.10, 0.12);
      rig.ankleR.rotation.set(0.30, -0.10, -0.12);
      // arms rest on the ground beside the hips
      poseArm(rig, 'L', [0.30, 0.15, 0.52], [-0.18, 0, 0.10], [0.25, 0, 0.0]);
      poseArm(rig, 'R', [0.30, -0.15, -0.52], [-0.18, 0, -0.10], [0.25, 0, 0.0]);
      add(rig.spine, -0.12 + 0.03 * s, 0, 0.025 * s);
      add(rig.head, 0.04 + 0.02 * s, 0.06 * sin(w * t + 1), 0.04 * sin(w * t + 0.5));
      rig.torso.scale.set(1 + 0.012 * s, 1 + 0.006 * s, 1 + 0.016 * s);
      // tail curls around to the side on the floor
      rig.tail[0].rotation.set(0.55, 0.35 + 0.10 * s, 0);
      rig.tail[1].rotation.set(-0.15, 0.25 + 0.10 * sin(w * t - 0.5), 0);
      rig.tail[2].rotation.set(0.10, 0.20 + 0.10 * sin(w * t - 1.0), 0);
      rig.tail[3].rotation.set(-0.25, 0.10 + 0.08 * sin(w * t - 1.5), 0);
      rig.tail[4].rotation.set(-0.20, 0.08 * sin(w * t - 2.0), 0);
      add(rig.earL, 0, 0, 0.03 * sin(2 * w * t)); add(rig.earR, 0, 0, -0.03 * sin(2 * w * t + 0.6));
    },
  },

  // ------------------------------------------------------------- MOOD / REACTION
  {
    id: 'laugh', title: 'LOL · Laugh', icon: '😂', group: 'Mood', dur: 1.2, loop: true, refs: [96, 157],
    update(t, rig, st) {
      const w = TAU / 0.3; // 4 belly bounces per loop
      const p = w * t;
      const bounce = 0.5 - 0.5 * cos(p);
      restArms(rig, 0.18);
      // hands on belly, doubled over laughing
      const BL = [[-0.585, 0.023, 0.531], [-1.377 - 0.10 * bounce, 0.123, -1.637], [-0.439, 0.402, 0.6]];
      poseArm(rig, 'L', BL[0], BL[1], BL[2]);
      poseArm(rig, 'R', [BL[0][0], -BL[0][1], -BL[0][2]], [BL[1][0], -BL[1][1], -BL[1][2]], [BL[2][0], -BL[2][1], -BL[2][2]]);
      add(rig.spine, -0.20 - 0.07 * bounce, 0, 0.04 * sin(p * 0.5));
      move(rig.hips, 0, 0.035 * bounce - 0.02, 0);
      add(rig.hips, 0, 0, 0.02 * sin(p * 0.5));
      add(rig.head, -0.27 - 0.10 * bounce, 0, 0.05 * sin(p * 0.5));
      move(rig.shoulderL, 0, 0.022 + 0.02 * bounce, 0);
      move(rig.shoulderR, 0, 0.022 + 0.02 * bounce, 0);
      bendLeg(rig, 'L', 0.10 + 0.10 * bounce);
      bendLeg(rig, 'R', 0.10 + 0.10 * bounce);
      st.eyeOpen = 0.16;
      move(rig.browL, 0, 0.03, 0); move(rig.browR, 0, 0.03, 0);
      add(rig.earL, 0, 0, 0.10 * sin(p + 0.5)); add(rig.earR, 0, 0, -0.10 * sin(p + 0.5));
      tailWave(rig, t, 0.26, 2 * w, 0.3);
    },
  },
  {
    id: 'cool', title: 'Cool Shades', icon: '😎', group: 'Mood', dur: 2.8, loop: true, refs: [114],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      const groove = Math.abs(sin(TAU * t / 0.7));
      restArms(rig, 0.18);
      rig.extras.shades.visible = true;
      // right hand adjusts the shades, left hand on hip
      const SH = [-2.0, -0.485, -0.007];
      const EL = [-0.821 - 0.07 * groove, 0.34, 0.601];
      const WR = [0.279, 0.438, 0.278];
      poseArm(rig, 'R', SH, EL, WR);
      handOnHip(rig, 'L');
      move(rig.hips, 0.04 * s, -0.02 + 0.022 * groove, 0);
      add(rig.hips, 0, 0.06 * s, 0.07 * s);
      add(rig.spine, -0.06 + 0.03 * groove, -0.10 * s, -0.08 * s);
      add(rig.head, -0.10 + 0.07 * groove, 0.10 * s, -0.07 - 0.05 * s);
      bendLeg(rig, 'L', 0.06 + 0.08 * (1 - groove));
      bendLeg(rig, 'R', 0.06 + 0.08 * (1 - groove));
      st.eyeOpen = 0.001; // hidden behind the shades
      tailWave(rig, t, 0.18, w, 0.2);
      add(rig.tail[0], 0.10, 0.1 * s, 0);
    },
  },
  {
    id: 'dizzy', title: 'Dizzy', icon: '😵‍💫', group: 'Mood', dur: 2.0, loop: true, refs: [115],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const a = w * t;
      restArms(rig, 0.18);
      // head & torso roll in circles
      add(rig.head, 0.20 * cos(a), 0.16 * sin(a + 0.5), 0.32 * sin(a));
      add(rig.neck, 0.08 * cos(a), 0, 0.10 * sin(a));
      add(rig.spine, 0.10 * cos(a - 0.4), 0, 0.15 * sin(a - 0.4));
      add(rig.hips, 0, 0.06 * sin(a - 0.2), 0.07 * sin(a - 0.4));
      move(rig.hips, 0.07 * sin(a - 0.4), -0.03 + 0.02 * cos(2 * a), 0);
      // loose flailing arms
      rig.shoulderL.rotation.set(-0.15 + 0.25 * sin(2 * a), 0, 0.85 + 0.38 * sin(2 * a + 0.4));
      rig.elbowL.rotation.set(-0.55 + 0.35 * sin(2 * a + 1.0), 0, 0.25 + 0.25 * sin(2 * a));
      rig.shoulderR.rotation.set(-0.15 - 0.25 * sin(2 * a), 0, -0.85 + 0.38 * sin(2 * a + 0.4));
      rig.elbowR.rotation.set(-0.55 - 0.35 * sin(2 * a + 1.0), 0, -0.25 - 0.25 * sin(2 * a));
      // wobbly knees
      bendLeg(rig, 'L', 0.16 + 0.12 * Math.max(0, sin(a)));
      bendLeg(rig, 'R', 0.16 + 0.12 * Math.max(0, -sin(a)));
      add(rig.hipL, 0, 0, 0.06); add(rig.hipR, 0, 0, -0.06);
      // spinning eyes + confused brows
      add(rig.eyeL, 0, 0, 0.30 * sin(2 * a));
      add(rig.eyeR, 0, 0, 0.30 * sin(2 * a + 1.2));
      add(rig.browL, 0, 0, 0.22 * cos(a));
      add(rig.browR, 0, 0, 0.22 * cos(a));
      add(rig.earL, 0, 0, 0.12 * sin(2 * a + 0.8)); add(rig.earR, 0, 0, -0.12 * sin(2 * a + 0.2));
      // tail spirals
      rig.tail.forEach((seg, i) => add(seg, 0.12 * sin(a - i * 0.7), 0.24 * cos(a - i * 0.7), 0));
    },
  },
  {
    id: 'sad', title: 'Sad · Rain', icon: '🌧️', group: 'Mood', dur: 2.8, loop: true, refs: [118],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      restArms(rig, 0.18);
      // drooping posture
      poseArm(rig, 'L', [0.04, 0.10, 0.09], [-0.10, 0, 0.02], [0.1, 0, 0]);
      poseArm(rig, 'R', [0.04, -0.10, -0.09], [-0.10, 0, -0.02], [0.1, 0, 0]);
      move(rig.shoulderL, 0, -0.022 + 0.006 * sin(2 * w * t), 0);
      move(rig.shoulderR, 0, -0.022 + 0.006 * sin(2 * w * t), 0);
      add(rig.spine, 0.16 + 0.03 * sin(2 * w * t), 0, 0.035 * s);
      add(rig.head, 0.30 + 0.04 * sin(2 * w * t), 0, -0.06 * s);
      add(rig.neck, 0.10, 0, 0);
      move(rig.hips, 0.012 * s, -0.035, 0);
      add(rig.hips, 0, 0, 0.03 * s);
      bendLeg(rig, 'L', 0.12); bendLeg(rig, 'R', 0.12);
      // sad face
      add(rig.browL, 0, 0, -0.34); add(rig.browR, 0, 0, 0.34);
      move(rig.browL, 0, 0.012, 0); move(rig.browR, 0, 0.012, 0);
      add(rig.eyeL, 0.22, 0, 0); add(rig.eyeR, 0.22, 0, 0);
      st.eyeOpen = 0.78;
      // drooping ears & tail
      add(rig.earL, 0.05, 0, -0.42); add(rig.earR, 0.05, 0, 0.42);
      rig.tail[0].rotation.set(0.22 - 0.32, -0.52, 0);
      rig.tail[1].rotation.set(-0.42 - 0.12, -0.46, 0);
      rig.tail[2].rotation.set(-0.72 - 0.10, -0.10, 0);
      rig.tail[3].rotation.set(0.78 - 0.15, 0.12, 0);
      rig.tail[4].rotation.set(0.78 - 0.20, 0.08, 0);
      tailWave(rig, t, 0.05, w, 0.4);
    },
  },
  {
    id: 'cry', title: 'Cry', icon: '😭', group: 'Mood', dur: 1.5, loop: true, refs: [132, 136],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const sob = 0.5 - 0.5 * cos(2 * w * t); // 2 sobs per loop
      const rub = sin(2 * w * t);
      restArms(rig, 0.18);
      // both fists up at the eyes, rubbing
      const CL = [[-2.0, -0.079, 0.0], [-0.371 - 0.07 * rub, 0.552, -0.514], [0.22, 0.599, -0.321]];
      poseArm(rig, 'L', CL[0], CL[1], CL[2]);
      poseArm(rig, 'R', [CL[0][0], -CL[0][1], -CL[0][2]], [CL[1][0], -CL[1][1], -CL[1][2]], [CL[2][0], -CL[2][1], -CL[2][2]]);
      add(rig.spine, 0.14 + 0.05 * sob, 0.10 * sin(w * t), 0);
      add(rig.head, 0.12 + 0.07 * sob, 0.20 * sin(w * t), 0.05 * sin(2 * w * t));
      move(rig.hips, 0, -0.02 - 0.03 * sob, 0);
      bendLeg(rig, 'L', 0.10 + 0.06 * sob); bendLeg(rig, 'R', 0.10 + 0.06 * sob);
      move(rig.shoulderL, 0, 0.015 * sob, 0); move(rig.shoulderR, 0, 0.015 * sob, 0);
      st.eyeOpen = 0.06;
      add(rig.browL, 0, 0, -0.34 + 0.05 * sob); add(rig.browR, 0, 0, 0.34 - 0.05 * sob);
      move(rig.browL, 0, 0.02, 0); move(rig.browR, 0, 0.02, 0);
      add(rig.earL, 0, 0, -0.32); add(rig.earR, 0, 0, 0.32);
      rig.tail[0].rotation.set(0.0, -0.52, 0);
      tailWave(rig, t, 0.07, 2 * w, 0.2);
    },
  },
  {
    id: 'panic', title: 'Shock · Panic', icon: '😱', group: 'Mood', dur: 1.2, loop: true, refs: [136, 103],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const tremble = sin(8 * w * t);
      const hop = Math.abs(sin(2 * w * t));
      restArms(rig, 0.18);
      // arms thrown up, fingers splayed, trembling
      rig.shoulderL.rotation.set(-0.25, 0.15, 2.55 + 0.12 * tremble);
      rig.elbowL.rotation.set(-0.25, 0, 0.35 + 0.10 * tremble);
      rig.wristL.rotation.set(0, 0, 0.25 * sin(4 * w * t));
      rig.shoulderR.rotation.set(-0.25, -0.15, -2.55 + 0.12 * tremble);
      rig.elbowR.rotation.set(-0.25, 0, -0.35 + 0.10 * tremble);
      rig.wristR.rotation.set(0, 0, -0.25 * sin(4 * w * t));
      move(rig.root, 0.012 * tremble, 0.055 * hop, 0);
      squat(rig, 0.26 + 0.12 * (1 - hop));
      add(rig.spine, -0.14, 0, 0.03 * tremble);
      // head shakes & quivers
      add(rig.head, -0.10 + 0.05 * tremble, 0.20 * sin(3 * w * t), 0.05 * tremble);
      // wide eyes, high brows
      st.eyeOpen = 1.18;
      move(rig.browL, 0, 0.055, 0); move(rig.browR, 0, 0.055, 0);
      add(rig.browL, 0, 0, 0.26 - 0.06 * tremble); add(rig.browR, 0, 0, -0.26 + 0.06 * tremble);
      // ears bolt upright, tail bristles
      add(rig.earL, 0.12, 0, 0.20 + 0.04 * tremble); add(rig.earR, 0.12, 0, -0.20 - 0.04 * tremble);
      rig.tail[0].rotation.set(0.22 + 0.48, -0.52 + 0.03 * tremble, 0);
      rig.tail[1].rotation.set(-0.42 + 0.30, -0.46, 0.04 * tremble);
      rig.tail[2].rotation.set(-0.72 + 0.40, -0.10, 0);
      rig.tail[3].rotation.set(0.78 - 0.30, 0.12, 0);
      rig.tail[4].rotation.set(0.78 - 0.15, 0.08, 0);
      add(rig.hipL, 0, 0, 0.08); add(rig.hipR, 0, 0, -0.08);
    },
  },
  {
    id: 'sleep', title: 'Sleep', icon: '😴', group: 'Mood', dur: 3.2, loop: true, refs: [171, 177],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      restArms(rig, 0.18);
      // dozing on the spot — head heavy, slow deep breaths
      poseArm(rig, 'L', [0.10, 0.05, 0.11], [-0.06, 0, 0.02], [0.08, 0, 0]);
      poseArm(rig, 'R', [0.10, -0.05, -0.11], [-0.06, 0, -0.02], [0.08, 0, 0]);
      move(rig.spine, 0, 0.008 * s, 0);
      rig.torso.scale.set(1 + 0.020 * s, 1 + 0.010 * s, 1 + 0.026 * s);
      add(rig.spine, 0.10 + 0.035 * s, 0, 0.05 * sin(w * t + 0.6));
      add(rig.head, 0.36 + 0.06 * s, -0.10, 0.20 + 0.05 * sin(w * t + 0.6));
      add(rig.neck, 0.10, 0, 0.05);
      move(rig.hips, 0.015 * sin(w * t + 0.6), -0.028 + 0.008 * s, 0);
      add(rig.hips, 0, 0, 0.035 * sin(w * t + 0.6));
      bendLeg(rig, 'L', 0.10 + 0.05 * s); bendLeg(rig, 'R', 0.10 + 0.05 * s);
      st.eyeOpen = 0.04;
      add(rig.browL, 0, 0, -0.08); add(rig.browR, 0, 0, 0.08);
      move(rig.browL, 0, -0.015, 0); move(rig.browR, 0, -0.015, 0);
      add(rig.earL, 0.06, 0, -0.34); add(rig.earR, 0.06, 0, 0.34);
      tailWave(rig, t, 0.10, w, 0.2);
      add(rig.tail[0], 0.05 * s, 0, 0);
      // floating Zzz
      const zzz = rig.extras.zzz;
      if (zzz) {
        rig.extras.zzzGroup.visible = true;
        zzz.forEach((z, i) => {
          const ph = ((t / this.dur) + i / zzz.length) % 1;
          z.visible = true;
          z.position.set(0.48 + ph * 0.55 + 0.08 * sin(TAU * ph + i), 2.72 + ph * 0.75, 0.25);
          z.material.opacity = Math.sin(PI * Math.min(1, ph * 1.08)) * 0.95;
          z.scale.setScalar(0.55 + ph * 0.75);
        });
      }
    },
  },
  {
    id: 'shy', title: 'Shy', icon: '😳', group: 'Mood', dur: 2.4, loop: true, refs: [153, 134],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      const tw = sin(2 * w * t);
      restArms(rig, 0.18);
      rig.extras.blush.visible = true;
      // hands clasped together in front, shy toe-tapping
      const SL = [[-0.375, -0.053, 0.02], [-1.137 + 0.05 * tw, -0.21, -0.847], [-0.379, 0.188, -0.469]];
      poseArm(rig, 'L', SL[0], SL[1], SL[2]);
      poseArm(rig, 'R', [SL[0][0], -SL[0][1], -SL[0][2]], [SL[1][0], -SL[1][1], -SL[1][2]], [SL[2][0], -SL[2][1], -SL[2][2]]);
      add(rig.spine, 0.10 + 0.02 * tw, 0.08 * s, 0.05 * s);
      add(rig.head, 0.24, 0.10 + 0.06 * s, 0.14 - 0.05 * s);
      move(rig.hips, 0.022 * s, -0.025, 0);
      add(rig.hips, 0, 0, 0.06 * s);
      bendLeg(rig, 'L', 0.08 + 0.06 * Math.max(0, s));
      bendLeg(rig, 'R', 0.08 + 0.06 * Math.max(0, -s));
      add(rig.ankleL, 0, 0.25, 0); add(rig.ankleR, 0, -0.25, 0);
      add(rig.eyeL, 0.18, 0, 0); add(rig.eyeR, 0.18, 0, 0);
      st.eyeOpen = 0.72;
      add(rig.browL, 0, 0, -0.18); add(rig.browR, 0, 0, 0.18);
      move(rig.browL, 0, 0.015, 0); move(rig.browR, 0, 0.015, 0);
      add(rig.earL, 0.05, 0, -0.26 - 0.04 * s); add(rig.earR, 0.05, 0, 0.26 - 0.04 * s);
      rig.tail[0].rotation.set(0.22 - 0.10, -0.52 + 0.30, 0);
      tailWave(rig, t, 0.10, w, 0.4);
    },
  },
  {
    id: 'think', title: 'Hmm… Think', icon: '🤔', group: 'Mood', dur: 2.6, loop: true, refs: [114],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      const tap2 = 0.5 - 0.5 * cos(2 * w * t);
      restArms(rig, 0.18);
      // right hand taps the chin, left arm folded across supporting the elbow
      poseArm(rig, 'R', [-1.996, -0.285, -0.146], [-1.859 + 0.07 * tap2, 0.282, 1.565], [0.491, -0.541, 0.385]);
      poseArm(rig, 'L', [-0.55, 0.35, 0.20], [-1.75, -0.15, 1.0], [0.15, 0.25, 0.2]);
      add(rig.spine, 0.04 + 0.02 * s, -0.06, 0.05);
      add(rig.hips, 0, 0, 0.04 + 0.03 * s);
      move(rig.hips, 0.02 * s, -0.015, 0);
      add(rig.head, -0.10 + 0.05 * sin(2 * w * t), 0.16 + 0.10 * s, 0.14);
      // eyes glance up & to the side
      add(rig.eyeL, -0.14, 0.10 * s, 0);
      add(rig.eyeR, -0.14, 0.10 * s, 0);
      add(rig.browL, 0, 0, 0.06);
      add(rig.browR, 0, 0, -0.22 - 0.08 * s);
      move(rig.browR, 0, 0.03 + 0.015 * s, 0);
      // toe tap
      const tap = 0.5 + 0.5 * sin(3 * w * t);
      add(rig.hipR, 0, 0, -0.02);
      add(rig.kneeR, 0.10 + 0.14 * tap, 0, 0);
      add(rig.ankleR, -0.22 * tap, 0, 0);
      bendLeg(rig, 'L', 0.08);
      add(rig.earL, 0, 0, 0.04 * sin(2 * w * t)); add(rig.earR, 0, 0, -0.06);
      tailWave(rig, t, 0.10, w, 0.6, 'x');
    },
  },
  {
    id: 'eat', title: 'Eat Noodles', icon: '🍜', group: 'Mood', dur: 1.6, loop: true, refs: [90, 104, 135],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const lift = 0.5 - 0.5 * cos(2 * w * t); // two slurps per loop
      const s = sin(w * t);
      restArms(rig, 0.18);
      // right hand travels between the bowl at the belly and the mouth
      const lo = [[-1.062, 0.676, -0.57], [-2.168, 0.544, 0.93], [-0.002, -0.204, -0.521]];
      const hi = [[-2.0, 0.648, -0.149], [-2.288, 0.6, 1.586], [0.492, -0.035, -0.409]];
      lerpArm(rig, 'R', lo, hi, lift);
      // left hand cradles the bowl at the belly
      poseArm(rig, 'L', [-0.585, 0.023, 0.531], [-1.377, 0.123, -1.637], [-0.439, 0.402, 0.6]);
      add(rig.spine, 0.07 + 0.04 * lift, 0, 0.045 * s);
      add(rig.head, 0.10 + 0.13 * lift, 0.05 * s, 0.06 + 0.04 * s);
      add(rig.neck, 0.04 + 0.05 * lift, 0, 0);
      move(rig.hips, 0.02 * s, 0.012 * lift - 0.02, 0);
      add(rig.hips, 0, 0, 0.045 * s);
      bendLeg(rig, 'L', 0.08 + 0.04 * lift); bendLeg(rig, 'R', 0.08 + 0.04 * lift);
      // chewing
      st.eyeOpen = 0.86 - 0.10 * lift;
      add(rig.browL, 0, 0, 0.06 * lift); add(rig.browR, 0, 0, -0.06 * lift);
      move(rig.shoulderL, 0, 0.012 * lift, 0); move(rig.shoulderR, 0, 0.012 * lift, 0);
      add(rig.earL, 0, 0, 0.05 * sin(2 * w * t + 0.6)); add(rig.earR, 0, 0, -0.05 * sin(2 * w * t + 0.6));
      tailWave(rig, t, 0.16, w, 0.2);
      add(rig.tail[0], 0.06 * lift, 0, 0);
    },
  },
  {
    id: 'point', title: 'Look · Point', icon: '👉', group: 'Mood', dur: 2.0, loop: true, refs: [85],
    update(t, rig, st) {
      const w = TAU / this.dur;
      const s = sin(w * t);
      const jab = 0.5 - 0.5 * cos(2 * w * t);
      restArms(rig, 0.18);
      // right arm points straight out toward the viewer & jabs twice
      poseArm(rig, 'R', [-1.28 - 0.10 * jab, 0.16, -0.52], [-0.16 - 0.10 * jab, 0.0, -0.12], [0.30, 0.18, 0.0]);
      handOnHip(rig, 'L');
      add(rig.hips, 0, 0.08 * s, 0.04 * s);
      move(rig.hips, 0.035 * s, -0.02 + 0.012 * jab, 0);
      add(rig.spine, 0.10 + 0.04 * jab, -0.16 + 0.05 * s, -0.05 * s);
      add(rig.head, -0.08 - 0.04 * jab, -0.18 + 0.06 * s, 0.06 * s);
      bendLeg(rig, 'L', 0.05); bendLeg(rig, 'R', 0.05 + 0.05 * jab);
      move(rig.root, 0, 0, 0.03 * jab);
      st.eyeOpen = 1.04;
      move(rig.browL, 0, 0.025, 0); move(rig.browR, 0, 0.025, 0);
      add(rig.earL, 0, 0, 0.06 * s); add(rig.earR, 0, 0, -0.06 * s);
      add(rig.tail[0], 0.18, 0.10 * s, 0);
      tailWave(rig, t, 0.20, w, 0.2);
    },
  },
];

export const ACTION_GROUPS = ['Friendly', 'Motion', 'Mood'];

/** Reset the rig, run the clip at time t, return per-frame state (eyeOpen…). */
export function applyAction(action, t, rig, resetRig) {
  resetRig(rig);
  const st = { eyeOpen: 1 };
  action.update(t, rig, st);
  return st;
}

/** Blink overlay: returns eye scale factor (0.05..1) for the given clip time. */
export function blinkFactor(time, seed = 0) {
  const period = 3.3 + ((seed * 37) % 17) * 0.06;
  const p = (time + seed * 1.37) % period;
  const closedFor = 0.14;
  if (p < period - closedFor) return 1;
  const u = (p - (period - closedFor)) / closedFor; // 0..1
  return 1 - Math.sin(PI * u) * 0.93;
}
