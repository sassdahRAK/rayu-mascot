// The 27 clips. Every clip is a function of time: update(t, rig, st) runs after resetRig() put all joints
// to zero, so clips never leak into each other and loop without a seam (all motion is periodic in `dur`).
// Order inside a clip: stance → spine → head → arms → hands → ears, hair, tail → face.
//   st.face  weights of the face shapes (smile, mouthSad, eyeHappy, eyeWide, browUp, jaw, …)
//   st.look  gaze [left, up] in radians      st.eyeOpen  0 closed … 1 open … 1.2 wide
import {
  TAU, PI, sin, cos, abs, max, min, pow, lerp, mix3, turn, clamp01, smooth, add, move, kf, stand, torso, look, breathe,
  HANDS, hand, blendHand, hang, onHip, wag, ears, reach, plant, ease,
} from './pose.js';

const both = (f) => { f('L', 1); f('R', -1); };
const bump = (x) => pow(max(0, x), 6);           // a short pulse out of a sine: flicks and twitches

/** One foot of a walk or run cycle. ph 0…1: first the foot carries, then it swings. */
function step(ph, { stride, lift, duty, heel = 0.25, push = 0.6 }) {
  ph = ((ph % 1) + 1) % 1;
  if (ph < duty) {
    const u = ph / duty;
    return { at: [0, 0, lerp(stride / 2, -stride / 2, u)], foot: [-heel * (1 - smooth(0, 0.25, u)) + push * smooth(0.62, 1, u), 0, 0] };
  }
  const u = (ph - duty) / (1 - duty);
  // the toes leave the ground softly and the heel finds it again softly
  return { at: [0, lift * pow(sin(PI * u), 1.2), lerp(-stride / 2, stride / 2, ease.sine(u))], foot: [lerp(push, -heel, smooth(0.1, 1, u)), 0, 0], air: smooth(0, 0.45, u) * (1 - smooth(0.75, 1, u)) };
}

export const ACTIONS = [
  // ------------------------------------------------------------- FRIENDLY
  {
    id: 'wave', title: 'Hello · Wave', icon: '👋', group: 'Friendly', dur: 1.9, loop: true, refs: [85, 129],
    update(t, rig, st) {
      const w = TAU / this.dur, a = 2 * w * t;               // two waves per loop
      const slow = sin(w * t), s = sin(a + 0.22 * sin(a));   // a touch quicker on the way out
      stand(rig, { x: 0.045 + 0.012 * slow, dip: 0.035 + 0.008 * cos(a), rot: [0, 0.03 * slow, -0.035 - 0.010 * slow] });
      torso(rig, -0.03 + 0.01 * cos(a), -0.06 + 0.025 * sin(a - 0.5), 0.075 + 0.022 * slow);
      breathe(rig, sin(a - 0.8), 0.6);
      look(rig, 0.02 + 0.020 * sin(a - 1.1), -0.05 + 0.03 * sin(w * t - 0.5), 0.085 + 0.045 * sin(a - 0.9));
      // the elbow stays low, the forearm swings, the hand follows late
      add(rig.clavR, 0, 0, -0.16 - 0.03 * s);
      const th = 0.72 + 0.33 * s, hp = 0.62 + 0.50 * sin(a - 0.62 + 0.22 * sin(a - 0.62));
      const el = [-0.625 - 0.02 * s, 0.02 + 0.015 * s, 0.10];
      reach(rig, 'R', [el[0] - 0.40 * sin(th), el[1] + 0.40 * cos(th), el[2] + 0.12], {
        pole: [-0.42, -1, 0.10], hand: { fingers: [-sin(hp), cos(hp), 0.10], back: [0.10, -0.08, -1] },
      });
      const drag = (d) => 0.07 + 0.10 * sin(a - 1.5 - d);
      hand(rig, 'R', HANDS.open, [drag(0), drag(0.25), drag(0.5)]);
      hang(rig, 'L', { out: 0.20 + 0.012 * slow, fwd: 0.03 * sin(a - 0.7), bend: 0.34 + 0.03 * sin(a - 1.2) });
      const flick = bump(sin(w * t - 2.2));                  // one ear flick per loop
      ears(rig, { L: [0.05 + 0.08 * sin(a - 1.5) + 0.24 * flick, 0.02 + 0.10 * flick], R: [0.02 + 0.11 * sin(a - 1.2), 0.05 * sin(a - 1.7)], tip: 0.8 });
      add(rig.hair, 0.05 * sin(a - 1.4), 0, 0.13 * sin(a - 1.6));
      wag(rig, a - 0.9, 0.30, { lift: 0.06 * slow });
      st.face = { smile: 0.40 + 0.15 * sin(w * t - 0.4), browUp: 0.30 + 0.15 * slow };
    },
  },
  {
    id: 'idle', title: 'Idle · Breathe', icon: '🧍', group: 'Friendly', dur: 3.6, loop: true, refs: [91, 119],
    update(t, rig, st) {
      const w = TAU / this.dur, s = sin(w * t), b = sin(w * t - 0.6), l = sin(w * t - 1.3);
      stand(rig, { x: 0.050 * s, dip: 0.030 + 0.006 * cos(2 * w * t), rot: [0, 0.03 * s, -0.035 * s] });
      torso(rig, 0.012 * b, -0.02 * s, 0.045 * b);
      breathe(rig, sin(2 * w * t), 1.1);
      both((S, q) => add(rig['clav' + S], 0, 0, q * 0.025 * sin(2 * w * t - 0.4)));
      look(rig, 0.02 * sin(2 * w * t - 0.9), 0.20 * sin(w * t - 0.5), -0.03 * l);
      hang(rig, 'L', { out: 0.20 + 0.02 * b, fwd: 0.03 * l, bend: 0.30 + 0.04 * l });
      hang(rig, 'R', { out: 0.20 - 0.02 * b, fwd: -0.03 * l, bend: 0.30 - 0.04 * l });
      const tw = bump(sin(w * t + 2.6)), tw2 = bump(sin(w * t - 0.4));
      ears(rig, { L: [0.03 + 0.26 * tw, 0.10 * tw], R: [0.03 + 0.22 * tw2, 0.08 * tw2], tip: 0.7 });
      add(rig.hair, 0, 0, 0.05 * l);
      wag(rig, w * t - 0.4, 0.26, { lift: 0.05 * s, curl: 0.015 * l });
      st.face = { smile: 0.12 + 0.10 * s };
      st.look = [0.10 * sin(w * t - 0.1), 0.02 * l];
    },
  },
  {
    id: 'nod', title: 'Yes · Nod', icon: '✅', group: 'Friendly', dur: 0.95, loop: true, refs: [91],
    update(t, rig, st) {
      const w = TAU / this.dur, a = 2 * w * t, n = 0.5 - 0.5 * cos(a), late = 0.5 - 0.5 * cos(a - 0.8);
      stand(rig, { x: 0.012 * sin(w * t), dip: 0.030 + 0.045 * n, rot: [0.03 * n, 0, 0] });
      torso(rig, 0.06 * n - 0.02, 0, 0.02 * sin(w * t));
      look(rig, 0.36 * n - 0.14, 0, 0.05 * sin(w * t));
      both((S, q) => hang(rig, S, { out: 0.21 + 0.05 * late, fwd: -0.10 * late, bend: 0.42 + 0.20 * late, pose: HANDS.soft }));
      ears(rig, { L: [0.10 * late, 0.18 * late - 0.06], R: [0.10 * late, 0.18 * late - 0.06], tip: 0.9 });
      add(rig.hair, 0.22 * late - 0.08, 0, 0);
      wag(rig, w * t, 0.34, { lift: 0.06 * n });
      st.face = { smile: 0.95, browUp: 0.75 + 0.25 * n, eyeWide: 0.30 + 0.45 * n, jaw: 0.22 * n }; // eyes stay on you
      st.look = [0, 0.20 * n];
    },
  },
  {
    id: 'shake', title: 'No · Shake', icon: '🙅', group: 'Friendly', dur: 0.95, loop: true, refs: [91],
    update(t, rig, st) {
      const w = TAU / this.dur, a = 2 * w * t, s = sin(a), l = sin(a - 0.7);
      stand(rig, { x: -0.02 + 0.012 * l, dip: 0.035, rot: [0, 0.05 * l, 0.02] });
      torso(rig, -0.03, 0.12 * l, 0.02 * s);
      look(rig, 0.05, 0.52 * s, 0.05 * s);
      // stop palm, wagging against the head
      add(rig.clavR, 0, 0, -0.06);
      reach(rig, 'R', [-0.72 - 0.055 * l, 0.17, 0.40], { pole: [-0.8, -1, -0.1], hand: { fingers: [-0.06 - 0.32 * l, 1, 0.02], back: [0.12, -0.02, -1] } });
      hand(rig, 'R', { ...HANDS.flat, spread: 0.10 });
      hang(rig, 'L', { out: 0.20, fwd: 0.05 * l, bend: 0.45, pose: HANDS.soft });
      ears(rig, { L: [0.16 + 0.10 * l, 0.14], R: [0.16 - 0.10 * l, 0.14], tip: 1 });
      add(rig.hair, 0, 0, 0.16 * sin(a - 1.1));
      wag(rig, w * t, 0.16, { lift: -0.10 });
      st.face = { eyeStern: 0.75, browStern: 0.85, mouthSad: 0.42 };
      st.look = [-0.12 * s, 0];
    },
  },
  {
    id: 'thumbsup', title: 'OK · Thumbs Up', icon: '👍', group: 'Friendly', dur: 1.6, loop: true, refs: [85],
    update(t, rig, st) {
      const w = TAU / this.dur, a = 2 * w * t, p = 0.5 - 0.5 * cos(a), s = sin(w * t), l = sin(a - 0.8);
      stand(rig, { x: 0.050 + 0.018 * s, dip: 0.035 + 0.025 * (1 - p), rot: [0, 0.06, -0.045] });
      torso(rig, -0.04 - 0.03 * p, 0.10, 0.07 + 0.015 * s);
      look(rig, 0.05 - 0.10 * p, -0.08, 0.10 + 0.05 * s);
      add(rig.clavR, 0, 0, -0.05 - 0.05 * p);
      reach(rig, 'R', [-0.46, 0.05 + 0.07 * p, 0.56 + 0.04 * p], { pole: [-0.75, -1, -0.35], hand: { fingers: [0.42, 0.02 - 0.10 * l, 1], back: [-1, 0.06, 0.38] } });
      hand(rig, 'R', HANDS.thumbUp);
      onHip(rig, 'L', 0.01 * s);
      const wink = smooth(0.30, 0.42, t / this.dur) * (1 - smooth(0.60, 0.70, t / this.dur));
      ears(rig, { L: [0.10 + 0.06 * l, 0.04], R: [-0.02 + 0.06 * l, 0], tip: 0.8 });
      add(rig.hair, 0.05 * l, 0, 0.05 * s);
      wag(rig, a - 0.5, 0.22, { lift: 0.10 });
      st.face = { smile: 0.75, browUp: 0.35 + 0.25 * p, blinkR: wink };
    },
  },
  {
    id: 'clap', title: 'Clap', icon: '👏', group: 'Friendly', dur: 0.9, loop: true, refs: [91, 160],
    update(t, rig, st) {
      const w = TAU / 0.45, a = w * t, sep = pow(0.5 + 0.5 * cos(a), 0.75), l = sin(a - 0.7), sw = sin(TAU * t / this.dur);
      stand(rig, { x: 0.020 * sw, dip: 0.030 + 0.035 * (1 - sep), rot: [0, 0, -0.02 * sw] });
      torso(rig, 0.05 - 0.05 * sep, 0, 0.03 * sw);
      look(rig, 0.02 + 0.05 * sin(a - 1), 0.05 * sw, 0.06 * sw);
      both((S, q) => {
        add(rig['clav' + S], 0, q * -0.10 * (1 - sep), q * 0.05);
        reach(rig, S, [q * (0.105 + 0.24 * sep), 0.02 + 0.03 * sep, 0.60 - 0.03 * sep], { pole: [q, -0.75, -0.15], hand: { fingers: [q * -0.10 * (1 - sep) + q * 0.16 * sep, 0.86, 0.62], back: [q, 0.02, q * 0] } });
        hand(rig, S, HANDS.flat, [0.05 * l, 0.05 * l, 0.05 * l]);
      });
      ears(rig, { L: [0.05 + 0.09 * l, 0], R: [0.05 + 0.09 * l, 0], tip: 1 });
      add(rig.hair, 0.10 * l, 0, 0);
      wag(rig, a - 0.4, 0.26, { lift: 0.10 });
      st.face = { smile: 1, eyeHappy: 1, browUp: 0.5, jaw: 0.42 + 0.10 * l };
    },
  },
  {
    id: 'cheer', title: 'Cheer · Hooray', icon: '🙌', group: 'Friendly', dur: 1.1, loop: true, refs: [160],
    update(t, rig, st) {
      const w = TAU / 0.55, a = w * t, hop = pow(abs(sin(a / 1)), 0.8) * (sin(a) > 0 ? 1 : 0), land = pow(max(0, -sin(a)), 1.5), up = max(0, sin(a)), side = sin(TAU * t / this.dur);
      move(rig.root, 0, 0.20 * hop, 0);
      const air = smooth(0.05, 0.5, up), tip = 0.55 * smooth(0, 0.35, up);
      const foot = { foot: [tip, 0, 0], at: [0, -0.03 * air, 0], air };
      stand(rig, { x: 0.02 * side, dip: 0.030 + 0.17 * land, rot: [0, 0, 0.02 * side], L: foot, R: foot });
      torso(rig, -0.10 + 0.20 * land, 0.05 * side, 0.03 * side);
      look(rig, -0.14 + 0.18 * land, 0.05 * side, 0.08 * side);
      both((S, q) => {
        const k = 0.5 + 0.5 * sin(a - 0.5 + (q > 0 ? 0 : 0.35));
        add(rig['clav' + S], 0, 0, q * 0.42);
        reach(rig, S, [q * (0.80 - 0.03 * k), 0.78 + 0.16 * k, 0.12], { pole: [q, -0.5, -0.4], hand: { fingers: [q * 0.35, 1, 0.05], back: [q * -0.15, 0, -1] } });
        hand(rig, S, HANDS.open, [0.12 * (1 - k), 0.10 * (1 - k), 0.12 * (1 - k)]);
      });
      ears(rig, { L: [0.05 + 0.22 * land, 0.10 * hop], R: [0.05 + 0.22 * land, 0.10 * hop], tip: 1 });
      add(rig.hair, -0.16 * hop + 0.18 * land, 0, 0);
      wag(rig, a, 0.30, { lift: 0.18 * hop - 0.05 });
      st.face = { smile: 1, browUp: 0.8, eyeHappy: smooth(-0.2, 0.4, sin(a)), jaw: 0.75 + 0.15 * up };
    },
  },
  {
    id: 'love', title: 'Send Love', icon: '💖', group: 'Friendly', dur: 2.6, loop: true, refs: [72, 134],
    update(t, rig, st) {
      const w = TAU / this.dur, s = sin(w * t), l = sin(w * t - 0.7), q2 = sin(2 * w * t);
      stand(rig, { x: 0.060 * s, dip: 0.035 + 0.012 * cos(2 * w * t), rot: [0, 0, -0.045 * s] });
      torso(rig, -0.02, 0.03 * s, 0.075 * l);
      look(rig, 0.02 + 0.02 * q2, 0.05 * s, -0.13 * l);
      both((S, q) => {
        add(rig['clav' + S], 0, 0, q * 0.12);
        reach(rig, S, [q * 0.425, -0.17 + 0.012 * q2, 0.495], { space: rig.head, pole: [q * 0.8, -1, 0], hand: { fingers: [q * 0.10, 1, -0.22], back: [q * 0.80, 0.05, 0.62] } });
        hand(rig, S, HANDS.soft, [0.04 * q2, 0.04 * q2, 0.04 * q2]);
      });
      ears(rig, { L: [0.08 + 0.05 * q2, 0.05], R: [0.08 - 0.05 * q2, 0.05], tip: 1 });
      add(rig.hair, 0, 0, 0.08 * l);
      wag(rig, 2 * w * t, 0.22, { lift: 0.08 });
      rig.extras.blush.visible = true;
      st.face = { smile: 0.9, eyeHappy: smooth(-0.35, 0.25, sin(w * t + 0.6)), browUp: 0.45 };
      // hearts rise beside the head and drift outwards
      rig.extras.heartsGroup.visible = true;
      const xs = [-0.78, 0.82, -1.05, 1.08, 0.40];
      rig.extras.hearts.forEach((h, i) => {
        const p = (t / this.dur + i / 5) % 1, sway = sin(TAU * p * 1.5 + i * 1.7);
        h.visible = true;
        h.position.set(xs[i] * (0.92 + 0.30 * p) + 0.07 * sway, 2.30 + p * 1.30, 0.55 + 0.1 * cos(i * 2.2));
        h.scale.setScalar(max(0.001, sin(PI * min(1, p * 1.02)) * (i % 2 ? 0.72 : 0.95)));
        h.rotation.set(0, 0.25 * sway, 0.30 * sin(TAU * p + i));
      });
    },
  },

  // ------------------------------------------------------------- MOTION
  {
    id: 'jump', title: 'Jump for Joy', icon: '🦘', group: 'Motion', dur: 1.25, loop: true, refs: [160],
    update(t, rig, st) {
      const D = this.dur, k = clamp01((t - 0.27) / 0.54), fly = t > 0.27 && t < 0.81, air = fly ? 4 * k * (1 - k) : 0;
      const crouch = kf(t, D, [[0, 0.05], [0.18, 1], [0.27, 0], [0.80, 0], [0.90, 0.85], [1.12, 0.05], [D, 0.05]], ease.sine);
      const arms = kf(t, D, [[0, 0], [0.15, -0.35], [0.42, 1], [0.70, 1], [0.95, 0.05], [D, 0]], ease.sine);
      const open = kf(t, D, [[0, 0.2], [0.20, 0], [0.36, 1], [0.78, 1], [0.92, 0.3], [D, 0.2]]);
      move(rig.root, 0, 0.46 * air, 0);
      const tuck = smooth(0.15, 0.7, air), tip = kf(t, D, [[0, 0], [0.19, 0], [0.28, 0.75], [0.44, 0.30], [0.66, 0.30], [0.80, 0.35], [0.88, 0], [D, 0]]);
      const free = smooth(0, 0.22, k) * (1 - smooth(0.86, 1, k));
      const f = (q) => ({ at: [q * 0.05 * tuck, 0.26 * tuck, -0.20 * tuck], foot: [tip, 0, 0], air: free, out: 0.3 });
      stand(rig, { dip: 0.030 + 0.26 * crouch, z: -0.05 * crouch, rot: [0.18 * crouch, 0, 0], L: f(1), R: f(-1) });
      torso(rig, 0.34 * crouch - 0.12 * tuck, 0, 0);
      look(rig, -0.24 * crouch - 0.10 * tuck, 0, 0);
      both((S, q) => {
        const u = max(0, arms), back = max(0, -arms);
        add(rig['clav' + S], 0, 0, q * 0.36 * u);
        const lo = [q * (0.58 + 0.10 * back), -0.48 + 0.14 * back, 0.05 - 0.45 * back], hi = [q * 0.86, 0.80, 0.12], mid = [q * 0.95, 0.10, 0.15];
        const p = mix3(mix3(lo, mid, u), mix3(mid, hi, u), u);
        reach(rig, S, p, { pole: [q, -0.5, -0.6], hand: { fingers: turn([q * 0.1, -1, 0.12], [q * 1.3, 0, 0.3], [q * 0.45, 1, 0.12], u), back: turn([q, 0, 0.05], [q * 0.2, 1, -0.4], [q * -0.1, 0, -1], u) } });
        hand(rig, S, blendHand(HANDS.soft, HANDS.open, open));
      });
      ears(rig, { L: [0.05 + 0.35 * crouch - 0.05 * tuck, 0.28 * (fly ? 1 - k : 0)], R: [0.05 + 0.35 * crouch - 0.05 * tuck, 0.28 * (fly ? 1 - k : 0)], tip: 1 });
      add(rig.hair, 0.25 * crouch - 0.25 * tuck, 0, 0);
      wag(rig, TAU * t / D, 0.10, { lift: -0.42 * tuck + 0.25 * crouch, curl: 0.10 * tuck });
      st.face = { smile: 1, browUp: 0.3 + 0.6 * tuck, eyeHappy: smooth(0.3, 0.7, tuck), eyeSquint: 0.5 * crouch, jaw: 0.25 + 0.65 * tuck };
    },
  },
  {
    id: 'dance', title: 'Dance', icon: '🕺', group: 'Motion', dur: 2.4, loop: true, refs: [160, 87],
    update(t, rig, st) {
      const w = TAU / 1.2, a = w * t, s = sin(a), beat = 0.5 - 0.5 * cos(2 * a), l = sin(a - 0.6), l2 = sin(a - 1.1), big = sin(a / 2);
      const heel = (q) => 0.45 * smooth(0.15, 0.9, -q * s);  // the free heel lifts
      stand(rig, { x: 0.115 * s, dip: 0.060 + 0.060 * beat, rot: [0.02, 0.16 * s, -0.13 * s], L: { foot: [heel(1), 0.10, 0], out: 0.35 }, R: { foot: [heel(-1), -0.10, 0], out: 0.35 } });
      torso(rig, 0.02, -0.26 * l, 0.20 * l);
      breathe(rig, beat, 0.6);
      look(rig, 0.05 * sin(2 * a - 0.5), 0.16 * s, -0.14 * l2);
      both((S, q) => {
        const u = 0.5 + 0.5 * q * l;                         // one arm up, the other down, swapping
        add(rig['clav' + S], 0, 0, q * (0.02 + 0.30 * u));
        reach(rig, S, [q * lerp(0.52, 0.80, u), lerp(-0.22, 0.66, u), lerp(0.42, 0.22, u)], { pole: [q, -0.8, -0.35], hand: { fingers: [q * lerp(-0.45, 0.25, u), lerp(0.35, 1, u), lerp(0.8, 0.1, u)], back: [q * lerp(1, 0.2, u), lerp(0.2, 0, u), lerp(0.3, -1, u)] } });
        hand(rig, S, blendHand(HANDS.hold, HANDS.point, smooth(0.45, 0.85, u)));
      });
      ears(rig, { L: [0.06 + 0.12 * l2, 0.06 * beat], R: [0.06 - 0.12 * l2, 0.06 * beat], tip: 1 });
      add(rig.hair, 0.06 * sin(2 * a - 1), 0, 0.14 * l2);
      wag(rig, a + PI - 0.3, 0.34, { lift: 0.10 * beat });
      st.face = { smile: 0.95, browUp: 0.3 + 0.4 * beat, eyeHappy: smooth(0.2, 0.7, big), jaw: 0.18 + 0.22 * beat };
    },
  },
  {
    id: 'run', title: 'Run', icon: '🏃', group: 'Motion', dur: 0.72, loop: true, refs: [80],
    update(t, rig, st) {
      const u = t / this.dur, a = TAU * u, g = { stride: 0.95, lift: 0.40, duty: 0.36, heel: 0.10, push: 0.95 }, L = step(u, g), R = step(u + 0.5, g);
      const bob = cos(2 * a - 0.9), s = sin(a), l = sin(a - 0.5);
      move(rig.root, 0, 0.045 + 0.055 * -bob, 0);
      L.at[0] = -0.10; R.at[0] = 0.10;
      stand(rig, { dip: 0.085 - 0.02 * bob, z: 0.02, rot: [0.16, -0.16 * cos(a), 0.04 * s], L, R });
      torso(rig, 0.24 + 0.03 * bob, 0.34 * cos(a), -0.04 * s);
      look(rig, -0.30 + 0.05 * sin(2 * a), -0.18 * cos(a), 0.03 * s);
      both((S, q) => {
        const k = q * cos(a);                                // opposite to the leg of the same side
        reach(rig, S, [q * lerp(0.66, 0.38, smooth(0.35, 1, -k)), lerp(-0.10, 0.12, 0.5 - 0.5 * k), 0.16 - 0.44 * k], { pole: [q * 0.75, -0.35, -1], hand: { fingers: [q * -0.35, 0.45 - 0.35 * k, 0.8], back: [q, 0.1, 0.15] } });
        hand(rig, S, HANDS.fist);
      });
      ears(rig, { L: [0.10, 0.36 + 0.08 * bob], R: [0.10, 0.36 + 0.08 * bob], tip: 0.7 });
      add(rig.hair, 0.22 + 0.10 * sin(2 * a - 1), 0, 0);
      wag(rig, a - 0.4, 0.20, { lift: 0.22 + 0.10 * bob, curl: 0.06, side: 0.85 }); // it trails behind
      st.face = { smile: 0.55, browStern: 0.25, browUp: 0.2, jaw: 0.30 + 0.08 * bob };
    },
  },
  {
    id: 'walk', title: 'Walk', icon: '🚶', group: 'Motion', dur: 1.15, loop: true, refs: [80],
    update(t, rig, st) {
      const u = t / this.dur, a = TAU * u, g = { stride: 0.56, lift: 0.13, duty: 0.58, heel: 0.32, push: 0.55 }, L = step(u, g), R = step(u + 0.5, g);
      const s = sin(a), c = cos(a), bob = cos(2 * a - 0.35);
      L.at[0] = -0.07; R.at[0] = 0.07;
      stand(rig, { x: 0.045 * sin(a - 0.3), dip: 0.050 + 0.018 * bob, rot: [0.02, -0.12 * c, -0.05 * s], L, R });
      torso(rig, 0.03, 0.22 * c, 0.055 * s);
      look(rig, 0.01 + 0.02 * bob, -0.10 * c, -0.025 * s);
      both((S, q) => {
        const k = q * cos(a - 0.15);
        const f = k > 0 && q > 0 ? 0.26 : 0.50;              // the left hand stays clear of the tail
        hang(rig, S, { out: 0.24, fwd: f * k - 0.05, bend: 0.42 - 0.26 * k, turn: 0.45, pose: HANDS.soft });
      });
      ears(rig, { L: [0.04 + 0.05 * bob, 0.05], R: [0.04 + 0.05 * bob, 0.05], tip: 1 });
      add(rig.hair, 0.06 * sin(2 * a - 1.2), 0, 0.04 * s);
      wag(rig, a - 0.6, 0.26, { lift: 0.04 * bob, side: 0.78 });
      st.face = { smile: 0.35, browUp: 0.15 };
      st.look = [0.05 * s, 0];
    },
  },
  {
    id: 'spin', title: 'Spin', icon: '🌀', group: 'Motion', dur: 1.5, loop: true, refs: [160],
    update(t, rig, st) {
      const u = (t % this.dur) / this.dur, k = smooth(0.16, 0.86, u), v = sin(PI * clamp01((u - 0.16) / 0.70)), wind = kf(u, 1, [[0, 0], [0.13, 1], [0.24, 0], [0.86, 0], [0.93, -0.6], [1, 0]]);
      rig.root.rotation.y = TAU * k;
      const lift = smooth(0.05, 0.6, v), foot = { foot: [0.75 * lift, 0, 0] };
      stand(rig, { dip: 0.035 + 0.10 * abs(wind) - 0.028 * lift, rot: [0, -0.25 * wind, 0], L: { ...foot, at: [-0.13 * lift, 0, 0] }, R: { ...foot, at: [0.13 * lift, 0, -0.03 * lift] } });
      torso(rig, 0.05 * abs(wind) - 0.05 * lift, -0.45 * wind, 0);
      look(rig, -0.05 * lift, -0.20 * wind + 0.35 * v * (0.5 - k), 0.05 * v);
      both((S, q) => {
        const o = kf(u, 1, [[0, 0], [0.24, 1], [0.48, 0.82], [0.74, 1], [1, 0]], ease.sine);
        add(rig['clav' + S], 0, 0, q * 0.10 * o);
        reach(rig, S, mix3([q * 0.60, -0.42, 0.14], [q * 1.02, 0.30, 0.05], o), { pole: [q * 0.9, -0.8, -0.5], hand: { fingers: [q * lerp(0.15, 1, o), lerp(-1, 0.12, o), 0.12], back: [q * lerp(1, 0.05, o), lerp(0.1, 1, o), 0] } });
        hand(rig, S, blendHand(HANDS.soft, HANDS.open, o));
      });
      ears(rig, { L: [0.05 + 0.24 * v, 0.05], R: [0.05 + 0.24 * v, 0.05], tip: 1 });
      add(rig.hair, 0, 0, -0.35 * v);
      rig.tail.forEach((g, i) => { g.rotation.y += 0.06 - 0.15 * v - 0.10 * wind; g.rotation.x += (i === 0 ? 0.20 : 0.02) * v; });
      st.face = { smile: 0.9, eyeHappy: smooth(0.35, 0.75, v), browUp: 0.4, jaw: 0.35 * v };
    },
  },
  {
    id: 'stretch', title: 'Wake-Up Stretch', icon: '🙆', group: 'Motion', dur: 2.8, loop: true, refs: [119],
    update(t, rig, st) {
      const D = this.dur, up = kf(t, D, [[0, 0], [0.75, 1], [1.75, 1], [2.35, 0], [D, 0]], ease.sine), sway = sin(TAU * (t - 0.55) / 1.4) * smooth(0.6, 1, up), after = bump(sin(TAU * (t - 1.95) / D));
      stand(rig, { x: 0.05 * sway, dip: 0.035 - 0.030 * up + 0.05 * after, rot: [-0.05 * up, 0, -0.05 * sway], L: { foot: [0.45 * up, 0, 0] }, R: { foot: [0.45 * up, 0, 0] } });
      torso(rig, -0.26 * up + 0.10 * after, 0, 0.16 * sway);
      breathe(rig, up, 2);
      look(rig, -0.28 * up + 0.14 * after, 0, 0.10 * sway);
      both((S, q) => {
        add(rig['clav' + S], 0, 0, q * 0.52 * up);
        const lo = [q * 0.50, -0.45, 0.08], mid = [q * 0.80, 0.25, 0.35], hi = [q * 0.80, 1.00, 0.02];
        reach(rig, S, mix3(mix3(lo, mid, up), mix3(mid, hi, up), up), { pole: [q, -0.2, -0.3], hand: { fingers: turn([q * 0.1, -1, 0.1], [q * 1.1, 0, 0.6], [q * -0.15, 1, 0.1], up), back: turn([q, 0, 0], [q * 0.2, 1, -0.4], [q * -0.35, 0, -1], up) } });
        hand(rig, S, blendHand(HANDS.soft, HANDS.fist, smooth(0.3, 0.9, up)));
      });
      ears(rig, { L: [0.04 + 0.30 * up, 0.18 * up], R: [0.04 + 0.30 * up, 0.18 * up], tip: 1 });
      add(rig.hair, -0.10 * up, 0, 0.10 * sway);
      wag(rig, TAU * t / 1.4, 0.10, { lift: -0.30 * up, curl: -0.10 * up });
      st.eyeOpen = 1 - smooth(0.25, 0.7, up);
      st.face = { smile: 0.25 + 0.5 * (1 - up), browUp: 0.7 * up, jaw: 0.95 * smooth(0.45, 0.95, up) * (1 - smooth(1.45, 2.0, t)) };
    },
  },
  {
    id: 'peek', title: 'Peek-a-Boo', icon: '🙈', group: 'Motion', dur: 2.2, loop: true, refs: [129, 130],
    update(t, rig, st) {
      const D = this.dur, o = kf(t, D, [[0, 0], [0.55, 0], [0.80, 1.08], [0.95, 1], [1.52, 1], [1.86, 0], [D, 0]], ease.sine), c = clamp01(1 - o), w = sin(TAU * t / 0.44) * smooth(0.7, 1, o), hum = sin(TAU * t / 0.55) * c;
      stand(rig, { x: 0.03 * w, dip: 0.035 + 0.11 * c, rot: [0.05 * c, 0, -0.03 * w] });
      torso(rig, 0.12 * c - 0.09 * o, 0, 0.05 * w);
      look(rig, 0.10 * c - 0.08 * o, 0.03 * hum, 0.08 * w + 0.03 * hum);
      both((S, q) => {
        add(rig['clav' + S], 0, q * -0.10 * c, q * (0.22 * c + 0.12 * o));
        reach(rig, S, mix3([q * 0.245, 0.10, 0.70], [q * 0.98, 0.26, 0.42], o), { space: rig.head, pole: [q, -1.1, -0.1], hand: { fingers: [q * lerp(-0.10, 0.75, o), 1, lerp(-0.12, 0.10, o)], back: turn([q * 0.35, 0.05, 1], [q * 1.5, 0.1, 0], [q * 0.05, 0.05, -1], clamp01(o)) } });
        hand(rig, S, blendHand(HANDS.flat, HANDS.open, clamp01(o)));
      });
      ears(rig, { L: [0.16 * c + 0.05 * w, 0.18 * c], R: [0.16 * c - 0.05 * w, 0.18 * c], tip: 1 });
      add(rig.hair, -0.14 * o + 0.10 * c, 0, 0.08 * w);
      wag(rig, TAU * t / 0.55, 0.18 + 0.12 * o, { lift: 0.10 * o });
      st.eyeOpen = o > 0.5 ? 1 + 0.2 * smooth(0.5, 1, o) : 1;
      st.face = { smile: 0.55 + 0.45 * o, browUp: 0.25 + 0.75 * o, jaw: 0.65 * smooth(0.45, 1, o), eyeHappy: c > 0.8 ? 1 : smooth(0.55, 0.8, c) };
    },
  },
  {
    id: 'sit', title: 'Sit & Rest', icon: '🛋️', group: 'Motion', dur: 3.2, loop: true, refs: [152, 145, 156],
    update(t, rig, st) {
      const w = TAU / this.dur, s = sin(w * t), l = sin(w * t - 0.8), tap = sin(2 * w * t);
      move(rig.hips, 0, -0.665, -0.20);
      add(rig.hips, -0.10, 0, 0.015 * s);
      both((S, q) => {
        rig['hip' + S].rotation.set(-1.30, q * 0.22, q * 0.05);
        rig['knee' + S].rotation.set(0.34 + 0.02 * q * s, 0, 0);
        rig['ankle' + S].rotation.set(-0.34 + 0.10 * tap * (q > 0 ? 1 : 0.4), q * 0.10, 0);
      });
      torso(rig, 0.02 + 0.02 * s, 0.04 * s, 0.03 * s);
      breathe(rig, s, 1.4);
      look(rig, 0.05 + 0.02 * l, 0.14 * sin(w * t - 0.4), 0.05 * l);
      both((S, q) => {
        reach(rig, S, [q * 0.60, -0.50, -0.02], { pole: [q * 0.7, 0.2, -1], hand: { fingers: [q * 0.35, -0.45, 0.85], back: [q * 0.25, 1, 0.35] } });
        hand(rig, S, { ...HANDS.flat, spread: 0.16 });
      });
      ears(rig, { L: [0.06 + 0.05 * l + 0.2 * bump(sin(w * t + 2)), 0.02], R: [0.06 - 0.05 * l, 0.02], tip: 1 });
      add(rig.hair, 0, 0, 0.05 * l);
      // the tail lies on the floor and curls round to the side, only its tip beats
      rig.tail.forEach((g, i) => { g.rotation.set([0.62, -0.18, -0.22, -0.26, -0.20, -0.06][i], [0.22, 0.14, 0.10, 0.10, 0.12, 0.16][i] + 0.035 * i * sin(w * t - 0.5 * i), 0); });
      st.face = { smile: 0.35 + 0.15 * s, browUp: 0.10 };
      st.eyeOpen = 0.86;
      st.look = [0.06 * sin(w * t), 0];
    },
  },

  // ------------------------------------------------------------- MOOD / REACTION
  {
    id: 'laugh', title: 'LOL · Laugh', icon: '😂', group: 'Mood', dur: 1.2, loop: true, refs: [96, 157],
    update(t, rig, st) {
      const w = TAU / 0.3, a = w * t, b = 0.5 - 0.5 * cos(a), l = 0.5 - 0.5 * cos(a - 0.9), sw = sin(TAU * t / this.dur), roll = 0.5 + 0.5 * sin(TAU * t / this.dur - 0.6);
      stand(rig, { x: 0.02 * sw, dip: 0.085 + 0.035 * b, z: -0.04, rot: [0.08 + 0.10 * roll, 0, -0.02 * sw] });
      torso(rig, 0.10 + 0.22 * roll + 0.05 * b, 0.03 * sw, 0.05 * sw);
      look(rig, 0.02 - 0.26 * (1 - roll) - 0.06 * b, 0, 0.10 * sw);
      both((S, q) => {
        add(rig['clav' + S], 0, q * -0.12, q * (0.05 + 0.05 * b));
        reach(rig, S, [q * 0.32, -0.34 + 0.02 * b, 0.46], { pole: [q, -0.35, 0.05], hand: { fingers: [q * -1, -0.22, 0.10], back: [q * 0.15, 0.08, 1] } });
        hand(rig, S, { ...HANDS.soft, spread: 0.14 });
      });
      ears(rig, { L: [0.14 + 0.10 * l, 0.12], R: [0.14 + 0.10 * l, 0.12], tip: 1 });
      add(rig.hair, 0.14 * l, 0, 0.05 * sw);
      wag(rig, TAU * t / 0.6, 0.24, { lift: 0.06 * b });
      st.face = { smile: 1, eyeHappy: 1, browUp: 0.75, jaw: 0.80 + 0.25 * b };
    },
  },
  {
    id: 'cool', title: 'Cool Shades', icon: '😎', group: 'Mood', dur: 2.8, loop: true, refs: [114],
    update(t, rig, st) {
      const D = this.dur, w = TAU / D, s = sin(w * t), g = 0.5 - 0.5 * cos(TAU * t / 0.7), hold = kf(t, D, [[0, 1], [1.0, 1], [1.45, 0], [2.3, 0], [D, 1]], ease.sine), l = sin(w * t - 0.7);
      rig.extras.shades.visible = true;
      stand(rig, { x: 0.065 + 0.012 * s, dip: 0.040 + 0.025 * g, rot: [0, -0.10, -0.055], R: { at: [-0.05, 0, 0.06], foot: [0, -0.15, 0] } });
      torso(rig, -0.05 + 0.02 * g, -0.10 + 0.05 * s, 0.10);
      look(rig, -0.04 + 0.06 * g, 0.12 + 0.10 * s, 0.06 + 0.05 * l);
      onHip(rig, 'L', 0.008 * g);
      add(rig.clavR, 0, 0, -0.16 * hold);
      // index finger and thumb nudge the frame, then the arm relaxes with a finger gun
      const near = [-0.575, 0.185, 0.555];
      reach(rig, 'R', near, { space: rig.head, pole: [-1, -1.1, 0], hand: { fingers: [0.40, 0.80, -0.36], back: [-0.80, 0.30, 0.52] } });
      const A = ['shoulderR', 'twistR', 'elbowR', 'foreR', 'wristR'].map((n) => rig[n].quaternion.clone());
      reach(rig, 'R', [-0.52, 0.08 + 0.02 * g, 0.55], { pole: [-0.8, -1, -0.2], hand: { fingers: [-0.10, 0.62, 0.85], back: [-0.95, 0.20, -0.10] } });
      const k = ease.sine(hold);
      ['shoulderR', 'twistR', 'elbowR', 'foreR', 'wristR'].forEach((n, i) => rig[n].quaternion.slerp(A[i], k));
      hand(rig, 'R', blendHand({ curl: [0.05, 0.95, 1], spread: 0, thumb: [-0.75, 0.05, -0.1] }, { curl: [0.22, 0.75, 0.9], spread: 0.03, thumb: [0.10, 0.12, 0.30] }, k));
      ears(rig, { L: [0.06 + 0.05 * g, 0.04], R: [0.02 + 0.05 * g, 0.04], tip: 1 });
      add(rig.hair, 0.05 * g, 0, 0.06 * l);
      wag(rig, TAU * t / 1.4, 0.20, { lift: 0.06 });
      st.face = { smile: 0.55 + 0.25 * s, browUp: 0.55, eyeSquint: 0.4 };
    },
  },
  {
    id: 'dizzy', title: 'Dizzy', icon: '😵‍💫', group: 'Mood', dur: 2.0, loop: true, refs: [115],
    update(t, rig, st) {
      const w = TAU / this.dur, a = w * t, c = cos(a), s = sin(a), l = sin(a - 0.7), lc = cos(a - 0.7);
      stand(rig, { x: 0.085 * s, dip: 0.080 + 0.03 * c, z: 0.05 * c, rot: [0.05 * c, 0.05 * s, -0.06 * s], L: { out: 0.05 }, R: { out: 0.05 } });
      torso(rig, 0.14 * lc, 0.08 * l, 0.16 * l);
      look(rig, 0.05 + 0.24 * cos(a - 1.2), 0.14 * sin(a - 1.2), -0.34 * sin(a - 1.2));
      both((S, q) => {
        const m = sin(a - 1.5 + (q > 0 ? 0 : 1.1));
        reach(rig, S, [q * (0.72 + 0.05 * m), -0.10 + 0.10 * m, 0.34 + 0.08 * cos(a - 1.5)], { pole: [q * 0.6, -1, -0.4], hand: { fingers: [q * 0.75, 0.18 + 0.35 * sin(a - 2.2), 0.6], back: [q * 0.1, 1, -0.2] } });
        hand(rig, S, { ...HANDS.soft, spread: 0.18 });
      });
      ears(rig, { L: [0.24 + 0.16 * sin(a - 1.8), 0.10], R: [0.24 - 0.16 * sin(a - 1.8), 0.10], tip: 1 });
      add(rig.hair, 0.12 * cos(a - 1.9), 0, 0.20 * sin(a - 1.9));
      wag(rig, a - 0.8, 0.30, { lift: -0.06 });
      rig.extras.stars((2 * t) / this.dur);
      const e = 2 * a;
      st.face = { mouthSad: 0.35, browSad: 0.75, eyeSquint: 0.35 + 0.15 * s, jaw: 0.16 + 0.08 * lc };
      st.gaze = { L: [0.16 * cos(e), 0.13 * sin(e)], R: [0.16 * cos(-e + 1), 0.13 * sin(-e + 1)] };
    },
  },
  {
    id: 'sad', title: 'Sad · Rain', icon: '🌧️', group: 'Mood', dur: 2.8, loop: true, refs: [118],
    update(t, rig, st) {
      const w = TAU / this.dur, s = sin(w * t), sigh = 0.5 - 0.5 * cos(w * t), l = sin(w * t - 0.8);
      stand(rig, { x: 0.018 * s, dip: 0.055 + 0.015 * (1 - sigh), rot: [0.05, 0, -0.012 * s], L: { foot: [0, -0.18, 0], out: 0.05 }, R: { foot: [0, 0.18, 0], out: 0.05 } });
      torso(rig, 0.24 - 0.07 * sigh, 0.03 * s, 0.025 * s);
      breathe(rig, sigh * 2 - 1, 1.5);
      look(rig, 0.34 - 0.05 * sigh, 0.10 * l, 0.05 * l);
      both((S, q) => {
        add(rig['clav' + S], 0, q * -0.10, q * (-0.12 + 0.07 * sigh));
        hang(rig, S, { out: 0.27, fwd: -0.33 + 0.05 * sigh, bend: 0.14, turn: 0.10, pose: HANDS.relaxed });
      });
      ears(rig, { L: [0.62 + 0.05 * l, 0.30], R: [0.62 - 0.05 * l, 0.30], tip: 0.55 });
      add(rig.hair, 0.12, 0, 0.03 * l);
      rig.tail.forEach((g, i) => { g.rotation.set([0.62, 0.06, -0.34, -0.42, -0.30, -0.10][i], [0.05, -0.05, -0.08, -0.06, 0, 0][i] + 0.03 * sin(w * t - 0.5 * i), 0); });
      rig.extras.rain((t / this.dur) % 1);
      st.face = { mouthSad: 1, browSad: 1, eyeSad: 0.85 };
      st.eyeOpen = 0.90;
      st.look = [0.04 * l, -0.12];
    },
  },
  {
    id: 'cry', title: 'Cry', icon: '😭', group: 'Mood', dur: 1.5, loop: true, refs: [132, 136],
    update(t, rig, st) {
      const w = TAU / this.dur, a = 2 * w * t, sob = pow(0.5 - 0.5 * cos(a), 1.4), rub = sin(2 * a), s = sin(w * t);
      stand(rig, { x: 0.015 * s, dip: 0.070 + 0.04 * sob, rot: [0.05, 0, 0], L: { foot: [0, -0.15, 0], out: 0.02 }, R: { foot: [0, 0.15, 0], out: 0.02 } });
      torso(rig, 0.20 + 0.07 * sob, 0.05 * s, 0.03 * s);
      look(rig, 0.16 + 0.08 * sob, 0.14 * s, 0.05 * s);
      both((S, q) => {
        add(rig['clav' + S], 0, q * -0.10, q * (0.20 + 0.07 * sob));
        reach(rig, S, [q * (0.335 + 0.016 * q * rub), 0.215 + 0.018 * rub, 0.640], { space: rig.head, pole: [q, -1.2, 0], hand: { fingers: [q * -0.62, 0.62, -0.42], back: [q * 0.42, 0.40, 0.82] } });
        hand(rig, S, HANDS.fist);
      });
      ears(rig, { L: [0.58 + 0.08 * sob, 0.25], R: [0.58 + 0.08 * sob, 0.25], tip: 0.7 });
      add(rig.hair, 0.12 * sob, 0, 0);
      wag(rig, w * t, 0.10, { lift: 0.34, curl: -0.05 });
      st.eyeOpen = 0;
      st.face = { mouthSad: 1, browSad: 1, jaw: 0.42 + 0.35 * sob };
      rig.extras.tears(t / this.dur);
    },
  },
  {
    id: 'panic', title: 'Shock · Panic', icon: '😱', group: 'Mood', dur: 1.2, loop: true, refs: [136, 103],
    update(t, rig, st) {
      const w = TAU / this.dur, a = 2 * w * t, tr = sin(10 * w * t), hop = max(0, sin(a)), land = max(0, -sin(a)), s = sin(w * t);
      move(rig.root, 0.006 * tr, 0.11 * hop, 0);
      const f = (q) => ({ at: [q * 0.05, 0, 0], foot: [0.45 * hop, 0, 0], air: smooth(0.05, 0.6, hop), out: 0.1 });
      stand(rig, { x: 0.02 * s, dip: 0.085 + 0.09 * land, rot: [-0.03, 0.05 * s, 0.01 * tr], L: f(1), R: f(-1) });
      torso(rig, -0.10 + 0.05 * land, 0.10 * s, 0.012 * tr);
      look(rig, -0.04, 0.26 * sin(w * t - 0.5), 0.02 * tr);
      both((S, q) => {
        const k = sin(a - 0.6);
        add(rig['clav' + S], 0, 0, q * (0.30 + 0.04 * k));
        reach(rig, S, [q * (0.70 + 0.03 * tr), 0.10 + 0.05 * k, 0.40], { space: rig.head, pole: [q, -0.9, -0.2], hand: { fingers: [q * (0.18 + 0.12 * k), 1, 0.12], back: [q * 0.30, 0, -1] } });
        hand(rig, S, { curl: [0.12, 0.10, 0.14], spread: 0.34, thumb: [-0.30, -0.30, 0] }, [0.05 * tr, -0.05 * tr, 0.05 * tr]);
      });
      ears(rig, { L: [-0.10 + 0.03 * tr, -0.05], R: [-0.10 - 0.03 * tr, -0.05], tip: 1 });
      add(rig.hair, -0.25 * hop - 0.08, 0, 0.03 * tr);
      wag(rig, 5 * w * t, 0.035, { lift: -0.42, curl: 0.05 });
      rig.tail.forEach((g, i) => g.scale.setScalar(i === 1 ? 1.10 : 1));
      st.eyeOpen = 1.2;
      st.face = { eyeWide: 1, browUp: 1, browSad: 0.45, mouthSad: 0.40, jaw: 0.95 + 0.10 * tr };
      st.look = [0.10 * sin(w * t - 0.2), 0];
    },
  },
  {
    id: 'sleep', title: 'Sleep', icon: '😴', group: 'Mood', dur: 3.2, loop: true, refs: [171, 177],
    update(t, rig, st) {
      const w = TAU / this.dur, s = sin(w * t), l = sin(w * t - 0.9), b = 0.5 - 0.5 * cos(w * t);
      stand(rig, { x: 0.028 * sin(w * t + 0.5), dip: 0.065 - 0.012 * b, rot: [0.03, 0, -0.022 * sin(w * t + 0.5)], L: { out: 0.05 }, R: { out: 0.05 } });
      torso(rig, 0.22 - 0.08 * b, 0, 0.055 * l + 0.03);
      breathe(rig, 2 * b - 1, 2.2);
      look(rig, 0.38 - 0.10 * b, -0.08, 0.22 + 0.05 * l);
      both((S, q) => {
        add(rig['clav' + S], 0, q * -0.06, q * (-0.08 + 0.05 * b));
        hang(rig, S, { out: 0.27, fwd: -0.30 + 0.03 * l, bend: 0.14, turn: 0.15 });
      });
      ears(rig, { L: [0.46 + 0.04 * l, 0.16], R: [0.40 + 0.04 * l, 0.16], tip: 0.8 });
      add(rig.hair, 0.10, 0, -0.05 * l);
      wag(rig, w * t, 0.10, { lift: 0.30, curl: -0.05 });
      st.eyeOpen = 0;
      st.face = { smile: 0.25, jaw: 0.10 + 0.16 * b, browUp: 0.15 * b };
      rig.extras.zzzGroup.visible = true;
      rig.extras.zzz.forEach((z, i) => {
        const p = (t / this.dur + i / 3) % 1;
        z.visible = true;
        z.position.set(0.62 + p * 0.52 + 0.07 * sin(TAU * p + i), 2.62 + p * 0.72, 0.35);
        z.material.opacity = sin(PI * min(1, p * 1.02)) * 0.95;
        z.scale.setScalar(0.22 + p * 0.34);
      });
    },
  },
  {
    id: 'shy', title: 'Shy', icon: '😳', group: 'Mood', dur: 2.4, loop: true, refs: [153, 134],
    update(t, rig, st) {
      const w = TAU / this.dur, s = sin(w * t), l = sin(w * t - 0.7), q2 = sin(2 * w * t);
      rig.extras.blush.visible = true;
      stand(rig, { x: 0.035 * s, dip: 0.060 + 0.008 * q2, rot: [0.03, 0.12 * s, -0.03 * s], L: { foot: [0, -0.42, 0], out: -0.15 }, R: { foot: [0, 0.42, 0], out: -0.15 } });
      torso(rig, 0.12, 0.16 * s, 0.05 * l);
      look(rig, 0.24 + 0.03 * q2, 0.20 + 0.08 * l, 0.14 - 0.05 * s);
      both((S, q) => {
        add(rig['clav' + S], 0, q * -0.10, q * 0.10);
        reach(rig, S, [q * 0.205 + 0.01 * q2, -0.25 + 0.012 * q * q2, 0.50], { pole: [q, -0.6, -0.1], hand: { fingers: [q * -0.80, 0.16, 0.58], back: [q * 0.40, 0.66, 0.62] } });
        hand(rig, S, { curl: [0.10 + 0.08 * q2 * q, 0.75, 0.85], spread: 0, thumb: [0.34, 0.42, 0.45] });
      });
      ears(rig, { L: [0.42 + 0.05 * l, 0.22], R: [0.42 - 0.05 * l, 0.22], tip: 0.7 });
      add(rig.hair, 0.08, 0, 0.05 * l);
      wag(rig, 2 * w * t, 0.10, { lift: 0.22, side: 0.5 });
      st.face = { smile: 0.55, browSad: 0.85, browUp: 0.2, eyeSad: 0.25 };
      st.eyeOpen = 0.86;
      st.look = [-0.20 - 0.05 * s, -0.10 + 0.10 * smooth(0.2, 0.9, q2)];
    },
  },
  {
    id: 'think', title: 'Hmm… Think', icon: '🤔', group: 'Mood', dur: 2.6, loop: true, refs: [114],
    update(t, rig, st) {
      const w = TAU / this.dur, s = sin(w * t), tap = 0.5 - 0.5 * cos(3 * w * t), l = sin(w * t - 0.8);
      stand(rig, { x: 0.055 + 0.010 * s, dip: 0.040, rot: [0, -0.05, -0.045], R: { at: [-0.04, 0, 0.07], foot: [-0.20 * smooth(0.2, 0.9, 0.5 + 0.5 * sin(3 * w * t)), -0.12, 0] } });
      torso(rig, 0.03 + 0.012 * s, -0.10, 0.08);
      look(rig, -0.06 + 0.02 * s, 0.16 + 0.07 * l, 0.15);
      // left arm lies across the body and carries the right elbow, index finger taps the chin
      add(rig.clavL, 0, -0.10, 0.02);
      reach(rig, 'L', [-0.16, -0.17, 0.50], { pole: [1, -0.50, 0.25], hand: { fingers: [-1, 0.12, 0.10], back: [0.12, 0.35, 1] } });
      hand(rig, 'L', HANDS.hold);
      add(rig.clavR, 0, 0.06, -0.06);
      reach(rig, 'R', [-0.225, -0.300 + 0.02 * tap, 0.700], { space: rig.head, pole: [-0.85, -1, 0.35], hand: { fingers: [0.34, 0.92, -0.05], back: [-0.72, 0.20, 0.66] } });
      hand(rig, 'R', { curl: [0.16 - 0.10 * tap, 0.85, 0.95], spread: 0, thumb: [0.20, 0.22, 0.10] });
      ears(rig, { L: [0.02 + 0.10 * bump(sin(w * t + 1)), 0], R: [0.20 + 0.05 * l, 0.06], tip: 1 });
      add(rig.hair, 0, 0, 0.05 * l);
      wag(rig, w * t, 0.20, { lift: 0.05 });
      st.face = { browStern: 0.35, browUp: 0.35, eyeSquint: 0.25, mouthSad: 0.22 };
      st.look = [0.15 + 0.05 * l, 0.13];
    },
  },
  {
    id: 'eat', title: 'Eat Noodles', icon: '🍜', group: 'Mood', dur: 1.6, loop: true, refs: [90, 104, 135],
    update(t, rig, st) {
      const w = TAU / this.dur, a = 2 * w * t, up = kf(t, 0.8, [[0, 0], [0.24, 1], [0.44, 1], [0.70, 0], [0.8, 0]], ease.sine), s = sin(w * t), chew = sin(TAU * t / 0.2);
      stand(rig, { x: 0.02 * s, dip: 0.050 + 0.015 * up, rot: [0.03, 0, -0.02 * s] });
      torso(rig, 0.10 + 0.05 * up, 0, 0.03 * s);
      look(rig, 0.20 - 0.04 * up, 0.03 * s, 0.04 * s);
      add(rig.clavL, 0, -0.08, 0.06);
      const bowl = [0.05, -0.02, 0.60];
      reach(rig, 'L', [0.29, -0.13, 0.53], { pole: [1, -0.8, 0], hand: { fingers: [-0.80, 0.18, 0.55], back: [0.25, -0.95, 0.15] } });
      hand(rig, 'L', { curl: [0.35, 0.38, 0.42], spread: 0.12, thumb: [-0.30, -0.25, 0.1] });
      add(rig.clavR, 0, 0.08, -0.08 - 0.08 * up);
      reach(rig, 'R', mix3([-0.50, 0.26, 0.60], [-0.60, 0.33, 0.66], up), { pole: [-1, -0.80, 0], hand: { fingers: [0.86, -0.34 + 0.30 * up, 0.36], back: [-0.30, 0.72, 0.62] } });
      hand(rig, 'R', { curl: [0.45, 0.62, 0.75], spread: 0, thumb: [0.30, 0.34, 0.40] });
      rig.extras.noodles(bowl, up, t);
      ears(rig, { L: [0.06 + 0.05 * sin(a - 0.8), 0.04], R: [0.06 + 0.05 * sin(a - 0.8), 0.04], tip: 1 });
      add(rig.hair, 0.06 * sin(a - 1), 0, 0);
      wag(rig, a, 0.24, { lift: 0.08 });
      const bite = smooth(0.75, 1, up);
      st.face = { smile: 0.45, eyeHappy: smooth(0.5, 1, up) * 0.95, browUp: 0.35 * (1 - up), jaw: 0.55 * bite + 0.10 * (1 - bite) * max(0, chew) };
      st.look = [0, -0.14 * (1 - up)];
    },
  },
  {
    id: 'point', title: 'Look · Point', icon: '👉', group: 'Mood', dur: 2.0, loop: true, refs: [85],
    update(t, rig, st) {
      const w = TAU / this.dur, a = 2 * w * t, jab = pow(0.5 - 0.5 * cos(a), 1.6), s = sin(w * t), l = sin(a - 0.8);
      stand(rig, { x: 0.02, z: 0.03 + 0.03 * jab, dip: 0.060 + 0.02 * jab, rot: [0.02, 0.18, -0.02], R: { at: [-0.02, 0, 0.16], foot: [0, 0.05, 0] }, L: { at: [0.02, 0, -0.10], foot: [0, 0.15, 0] } });
      torso(rig, 0.06 + 0.05 * jab, 0.20, 0.04 + 0.01 * s);
      look(rig, -0.03 - 0.03 * jab, -0.34 + 0.05 * jab, 0.05 + 0.03 * l);
      add(rig.clavR, 0, 0.08 + 0.06 * jab, -0.12);
      reach(rig, 'R', [-0.80 - 0.10 * jab, 0.33 + 0.01 * l, 0.40 + 0.03 * jab], { pole: [-0.35, -1, -0.25], hand: { fingers: [-0.90, 0.16, 0.46], back: [0.10, 0.92, -0.30] } });
      hand(rig, 'R', HANDS.point);
      onHip(rig, 'L', 0.01 * s);
      ears(rig, { L: [0.02 + 0.05 * l, -0.02], R: [0.02 + 0.05 * l, -0.02], tip: 1 });
      add(rig.hair, 0.05 * l, 0, 0);
      wag(rig, a - 0.4, 0.24, { lift: 0.10 });
      st.face = { smile: 0.75, browUp: 0.55 + 0.35 * jab, eyeWide: 0.25, jaw: 0.35 * jab };
      st.look = [-0.10, 0.02];
    },
  },
];

export const ACTION_GROUPS = ['Friendly', 'Motion', 'Mood'];

/** Reset the rig, run the clip at time t, return the face state of this frame. */
export function applyAction(action, t, rig, resetRig) {
  resetRig(rig);
  const st = { eyeOpen: 1, face: {}, look: [0, 0], gaze: null };
  action.update(t, rig, st);
  return st;
}

/** Blink overlay: 1 = open, 0 = shut, about every three and a half seconds. */
export function blinkFactor(time, seed = 0) {
  const period = 3.3 + ((seed * 37) % 17) * 0.06, shut = 0.18, p = (time + seed * 1.37) % period;
  return p < period - shut ? 1 : 1 - sin((PI * (p - (period - shut))) / shut);
}

/** Face shapes, jaw, gaze and blink of this frame. */
export function applyFace(rig, st, blink = 0) {
  const f = { ...st.face }, happy = clamp01(f.eyeHappy || 0), shut = max(blink, 1 - min(1, st.eyeOpen)) * (1 - happy);
  f.blinkL = max(f.blinkL || 0, shut) * (1 - happy);
  f.blinkR = max(f.blinkR || 0, shut) * (1 - happy);
  if (st.eyeOpen > 1) f.eyeWide = max(f.eyeWide || 0, min(1, (st.eyeOpen - 1) * 5));
  const open = (1 - max(f.blinkL, f.blinkR)) * (1 - happy);
  for (const k of ['eyeWide', 'eyeSquint', 'eyeSad', 'eyeStern']) if (f[k]) f[k] *= open;
  rig.jaw.rotation.x += 0.42 * (f.jaw || 0);
  for (const S of ['L', 'R']) {
    const [x, y] = st.gaze ? st.gaze[S] : st.look;
    rig['eye' + S].rotation.set(-y, x, 0);
  }
  rig.setShapes(f);
}
