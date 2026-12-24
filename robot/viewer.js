// Open AX-6 — interactive 3D viewer.
// Loads the real URDF + simplified meshes, replays paths recorded on the
// physical arm (kinesthetic teaching, record_path.py) with the same segment
// timing as play_path.py, and lets visitors grab links to move joints.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import URDFLoader from '../vendor/urdf/URDFLoader.js';
import { PointerURDFDragControls } from '../vendor/urdf/URDFDragControls.js';

const INK = 0x1F1C18, BODY = 0xDCD3C3, BLUED = 0x2D4A86;
const JOINTS = ['joint_1', 'joint_2', 'joint_3', 'joint_4', 'joint_5', 'joint_6'];
// play_path.py defaults: speed 0.3 × 4 rad/s, min segment 0.3 s
const MAX_VEL = 4.0, SPEED = 0.3, MIN_SEG = 0.3;

export async function mountAX6(root) {
  const stage = root.querySelector('.ax6-stage');
  const readout = root.querySelector('.ax6-read');
  const pathBar = root.querySelector('.ax6-paths');
  const status = root.querySelector('.ax6-status');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- scene ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 20);
  camera.position.set(1.4, 0.85, 1.2);
  scene.add(new THREE.HemisphereLight(0xfff8ec, 0xb9ad98, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(2, 3, 1.5); scene.add(key);

  // engraved ground: concentric rings at 0.2 m steps + 0.8 m reach circle
  const ground = new THREE.Group();
  for (let r = 0.2; r <= 0.81; r += 0.2) {
    const g = new THREE.BufferGeometry().setFromPoints(
      new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2).getPoints(128).map(p => new THREE.Vector3(p.x, 0, p.y)));
    const m = r > 0.79
      ? new THREE.LineDashedMaterial({ color: INK, dashSize: 0.012, gapSize: 0.018, transparent: true, opacity: .55 })
      : new THREE.LineBasicMaterial({ color: 0xBFB3A0 });
    const l = new THREE.Line(g, m); l.computeLineDistances(); ground.add(l);
  }
  scene.add(ground);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.34, 0);
  controls.enableDamping = true; controls.enablePan = false;
  controls.minDistance = 0.9; controls.maxDistance = 3.2;
  controls.maxPolarAngle = Math.PI * 0.53;

  // ---------- robot ----------
  const manager = new THREE.LoadingManager();
  const meshesDone = new Promise(r => { manager.onLoad = r; });
  const loader = new URDFLoader(manager);
  loader.packages = { bras_robot_description: new URL('.', import.meta.url).href };
  const robot = await new Promise((res, rej) =>
    loader.load(new URL('open_ax6.urdf', import.meta.url).href, res, undefined, rej));
  robot.rotation.x = -Math.PI / 2; // ROS z-up → three y-up
  scene.add(robot);

  const bodyMat = new THREE.MeshStandardMaterial({ color: BODY, roughness: .72, metalness: .05,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const edgeMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: .6 });
  const hotMat = bodyMat.clone(); hotMat.color.set(0xC9D3E6);
  await meshesDone;
  robot.traverse(o => {
    if (o.isMesh) {
      o.material = bodyMat;
      o.add(new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 32), edgeMat));
    }
  });

  // ---------- state ----------
  const q = Object.fromEntries(JOINTS.map(j => [j, 0]));
  const set = (vals) => JOINTS.forEach((j, i) => { q[j] = vals[i]; robot.setJointValue(j, vals[i]); });
  const fmt = v => (v * 180 / Math.PI).toFixed(1);
  const showRead = () => {
    readout.innerHTML = JOINTS.map((j, i) => `<span>q<sub>${i + 1}</sub> <b>${fmt(robot.joints[j].angle)}°</b></span>`).join('');
  };

  // ---------- taught paths ----------
  const paths = await (await fetch(new URL('taught_paths.json', import.meta.url))).json();
  const names = Object.keys(paths);
  let play = null; // {wps, times, t, i}

  function timed(wps) { // exact play_path.py timing
    const t = [MIN_SEG];
    for (let i = 1; i < wps.length; i++) {
      const d = Math.max(...wps[i].map((x, k) => Math.abs(x - wps[i - 1][k])));
      t.push(t[i - 1] + Math.max(MIN_SEG, d / (MAX_VEL * SPEED)));
    }
    return t;
  }
  function start(idx) {
    const wps = paths[names[idx]];
    // ease from the current pose into the first waypoint
    const from = JOINTS.map(j => robot.joints[j].angle);
    play = { wps: [from, ...wps], times: [0, ...timed(wps).map(x => x + 0.8)], t: 0, idx };
    pathBar.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', k === idx));
    status.textContent = `Replaying taught path ${idx + 1} · ${wps.length} waypoints · ${play.times.at(-1).toFixed(0)} s at real speed`;
  }
  function stop(msg) {
    play = null;
    pathBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false'));
    if (msg) status.textContent = msg;
  }
  function step(dt, speedUp) {
    if (!play) return;
    play.t += dt * speedUp;
    const { times, wps } = play;
    while (play.i === undefined || (play.i < times.length - 2 && play.t > times[play.i + 1])) play.i = (play.i ?? -1) + 1;
    if (play.t >= times.at(-1)) { set(wps.at(-1)); const n = (play.idx + 1) % names.length; if (root.dataset.autoplay) start(n); else stop('Path finished. Pick another, or grab the arm.'); return; }
    const i = play.i, u = (play.t - times[i]) / (times[i + 1] - times[i]);
    // Catmull-Rom between waypoints, close to the controller's spline interpolation
    const p0 = wps[Math.max(0, i - 1)], p1 = wps[i], p2 = wps[i + 1], p3 = wps[Math.min(wps.length - 1, i + 2)];
    const u2 = u * u, u3 = u2 * u;
    set(p1.map((_, k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3)));
  }

  pathBar.innerHTML = names.map((n, i) => `<button type="button" aria-pressed="false">${i + 1}</button>`).join('');
  pathBar.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => { delete root.dataset.autoplay; start(i); }));
  let fast = false;
  const speedBtn = root.querySelector('.ax6-speed');
  speedBtn?.addEventListener('click', () => { fast = !fast; speedBtn.setAttribute('aria-pressed', fast); speedBtn.textContent = fast ? 'Real speed' : 'Play 3× faster'; });
  root.querySelector('.ax6-home')?.addEventListener('click', () => {
    const from = JOINTS.map(j => robot.joints[j].angle);
    play = { wps: [from, JOINTS.map(() => 0)], times: [0, 1.2], t: 0, idx: -1 };
    delete root.dataset.autoplay; status.textContent = 'Going home';
  });

  // ---------- grab a link to move its joint ----------
  const drag = new PointerURDFDragControls(scene, camera, renderer.domElement);
  drag.onDragStart = (joint) => { controls.enabled = false; stop(`Moving ${joint.name.replace('_', ' ')}`); delete root.dataset.autoplay; };
  drag.onDragEnd = () => { controls.enabled = true; };
  drag.onHover = (joint) => { joint.traverse(o => { if (o.isMesh) o.material = hotMat; }); stage.style.cursor = 'grab'; };
  drag.onUnhover = (joint) => { joint.traverse(o => { if (o.isMesh) o.material = bodyMat; }); stage.style.cursor = ''; };
  drag.updateJoint = (joint, angle) => robot.setJointValue(joint.name, angle);

  // ---------- render loop ----------
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage); resize();

  let last = performance.now(), visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (visible) { step(dt, fast ? 3 : (root.dataset.autoplay ? 1.6 : 1)); controls.update(); showRead(); renderer.render(scene, camera); }
    requestAnimationFrame(frame);
  }
  if (!reduce) { root.dataset.autoplay = '1'; start(0); }
  else { set(paths[names[0]][Math.floor(paths[names[0]].length / 2)]); status.textContent = 'Pick a taught path to replay it, or grab the arm.'; }
  root.classList.add('ready');
  requestAnimationFrame(frame);
  return { robot, start, stop };
}
