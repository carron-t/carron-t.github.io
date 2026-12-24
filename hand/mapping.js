// MediaPipe hand landmarks (21 points) → the 16 joints of the MINA right hand.
// Robot layout (from Hand_R URDF):
//   thumb : j1 opposition (negative = pad turns to the fingers), j2 swing (positive = closing towards the fingers, confirmed on the real hand), j3 / j4 flexion
//   index : j5 abduction, j6 j7 j8 flexion      (phalange_1_L_1 …)
//   middle: j9 abduction, j10 j11 j12 flexion   (phalange_1_L_3 …)
//   ring  : j13 abduction, j14 j15 j16 flexion  (phalange_1_L_2 …)
// Positive flexion curls a finger towards the palm; positive abduction tilts it TOWARDS the thumb
// (checked from the palm side: j5, j9 and j13 at +0.3 all lean towards the thumb).
// Works for either hand and either palm orientation (signs come from the hand itself).

const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const len = a => Math.hypot(...a);
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b)))));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const proj = (v, n) => { const d = dot(v, n); return [v[0] - d * n[0], v[1] - d * n[1], v[2] - d * n[2]]; };
const signedIn = (a, b, n) => { const pa = norm(proj(a, n)), pb = norm(proj(b, n)); return Math.atan2(dot(cross(pa, pb), n), dot(pa, pb)); };

const FINGERS = { index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16] };
const ROBOT = { index: ['j5', 'j6', 'j7', 'j8'], middle: ['j9', 'j10', 'j11', 'j12'], ring: ['j13', 'j14', 'j15', 'j16'] };

export function landmarksToJoints(L) {
  const w = L[0];
  const n = norm(cross(sub(L[5], w), sub(L[17], w)));           // palm normal
  // sign so that "away from the thumb" is positive, whatever the handedness
  const s = Math.sign(signedIn(sub(L[5], w), sub(L[13], w), n)) || 1;
  const q = {};

  const midProx = sub(L[10], L[9]);
  for (const [f, [mcp, pip, dip, tip]] of Object.entries(FINGERS)) {
    const meta = sub(L[mcp], w), prox = sub(L[pip], L[mcp]), mid = sub(L[dip], L[pip]), dist = sub(L[tip], L[dip]);
    const [ja, j1, j2, j3] = ROBOT[f];
    // knuckle flexion in the finger's own bending plane (ignores sideways spread)
    const lat = norm(cross(n, meta));
    q[j1] = clamp(angle(meta, proj(prox, lat)) * 1.1, 0, 1.6);
    q[j2] = clamp(angle(prox, mid) * 1.1, 0, 1.7);
    q[j3] = clamp(angle(mid, dist) * 1.1, 0, 1.4);
    // spread relative to the middle finger; middle uses its own metacarpal
    const ref = f === 'middle' ? meta : midProx;
    const spread = s * signedIn(ref, prox, n) * Math.max(0, 1 - q[j1] / 1.2);
    q[ja] = clamp(-spread, -0.3, 0.3); // spread is + away from the thumb; the robot's + is towards it
  }

  // thumb
  const palmW = len(sub(L[5], L[17])) || 1;
  const reach = len(sub(L[4], L[17])) / palmW;                     // ~1.9 open, ~0.9 opposed
  q.j1 = -clamp((1.9 - reach) * 1.1, 0, 1.2);
  const swing = angle(sub(L[2], L[1]), sub(L[5], w));               // thumb metacarpal vs index metacarpal
  q.j2 = clamp(0.75 - swing, -0.5, 0.9);
  q.j3 = clamp(angle(sub(L[2], L[1]), sub(L[3], L[2])) * 1.2, 0, 1.3);
  q.j4 = clamp(angle(sub(L[3], L[2]), sub(L[4], L[3])) * 1.2, 0, 1.4);
  return q;
}

// Poses for the idle loop (radians)
const curl = (a, b, c) => [a, b, c];
const finger = (name, abd, [a, b, c]) => Object.fromEntries(ROBOT[name].map((j, i) => [j, [abd, a, b, c][i]]));
const FIST = curl(1.35, 1.5, 1.0), OPEN = curl(0, 0, 0);
export const GESTURES = {
  open:  { j1: 0, j2: 0, j3: 0, j4: 0, ...finger('index', 0.15, OPEN), ...finger('middle', 0, OPEN), ...finger('ring', -0.15, OPEN) },
  fist:  { j1: -1.5, j2: 0.3, j3: 1.1, j4: 1.2, ...finger('index', 0, FIST), ...finger('middle', 0, FIST), ...finger('ring', 0, FIST) },
  point: { j1: -1.5, j2: 0.3, j3: 1.1, j4: 1.2, ...finger('index', 0, OPEN), ...finger('middle', 0, FIST), ...finger('ring', 0, FIST) },
  pinch: { j1: -1.6, j2: 0.2, j3: 0.7, j4: 0.8, ...finger('index', 0, curl(0.95, 0.95, 0.45)), ...finger('middle', -0.05, curl(0.2, 0.25, 0.1)), ...finger('ring', -0.15, curl(0.15, 0.2, 0.1)) },
  // shaka: thumb and "pinky" (the ring finger, outermost on this hand) out, the rest closed
  shaka: { j1: 0, j2: 0.7, j3: 0, j4: 0, ...finger('index', 0, FIST), ...finger('middle', 0, FIST), ...finger('ring', -0.3, OPEN) },
};
export const JOINTS = Array.from({ length: 16 }, (_, i) => `j${i + 1}`);
