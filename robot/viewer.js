// Open AX-6 — interactive 3D viewer.
// Loads the real URDF + simplified meshes, runs two closed-loop demos solved by
// inverse kinematics on that URDF (demo_paths.json), and lets visitors grab
// links to move joints.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import URDFLoader from '../vendor/urdf/URDFLoader.js';
import { PointerURDFDragControls } from '../vendor/urdf/URDFDragControls.js';
import { studio, fit, VIEWPORT, GRID, accent } from '../shared/look.js';

const JOINTS = ['joint_1', 'joint_2', 'joint_3', 'joint_4', 'joint_5', 'joint_6'];
const FLANGE = 0.012, TOOL = 0.13; // pointer: from the flange face, 130 mm long (same as in demo_paths.json)
const DEMOS = {
  cone: { label: 'Cone', loops: 2, says: 'The tip stays on one point of the table while the wrist circles it.' },
  square: { label: 'Square', loops: 2, says: 'The arm points at you and draws a 220 mm square.' },
};
const NAMES = Object.keys(DEMOS), EASE_IN = 1.8; // seconds from any pose into a demo

export async function mountAX6(root) {
  const stage = root.querySelector('.ax6-stage');
  const readout = root.querySelector('.ax6-read');
  const demoBar = root.querySelector('.ax6-demos');
  const status = root.querySelector('.ax6-status');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- scene ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 20);
  camera.position.set(1.62, 0.86, 1.38);
  scene.fog = new THREE.Fog(VIEWPORT, 1.9, 4.6);
  studio(renderer, scene);
  renderer.shadowMap.enabled = true;
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(1.1, 2.4, 0.4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.004;
  Object.assign(key.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1, near: 0.5, far: 5 });
  scene.add(key);

  // ground: 0.2 m grid, the 0.8 m reach circle and the arm's shadow
  const grid = new THREE.GridHelper(8, 40, GRID, GRID);
  grid.material.transparent = true; grid.material.opacity = .3; scene.add(grid);
  const reach = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(new THREE.Path().absarc(0, 0, 0.8, 0, Math.PI * 2).getPoints(160).map(p => new THREE.Vector3(p.x, 0.001, p.y))),
    new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.02, gapSize: 0.02, transparent: true, opacity: .55 }));
  reach.computeLineDistances(); scene.add(reach);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: .45 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002; floor.receiveShadow = true; scene.add(floor);
  [grid, reach, floor].forEach(o => { o.raycast = () => {}; });

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.34, 0);
  controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false; // the wheel scrolls the page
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

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc4c8cb, roughness: .4, metalness: .72,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x17181a, transparent: true, opacity: .4 });
  const hotMat = bodyMat.clone(); hotMat.color.set(0xffffff).lerp(accent(), .45);
  await meshesDone;

  robot.traverse(o => {
    if (o.isMesh) {
      o.material = bodyMat; o.castShadow = o.receiveShadow = true;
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

  // ---------- pointer and drawn shapes ----------
  const still = (o) => { o.raycast = () => {}; return o; }; // never grabbed
  const traceMat = new THREE.MeshBasicMaterial({ color: accent(), toneMapped: false });
  const flange = new THREE.Group(), tip = new THREE.Group();
  flange.position.z = FLANGE; tip.position.z = FLANGE + TOOL;
  const pointer = still(new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.007, TOOL, 24), bodyMat));
  pointer.rotation.x = Math.PI / 2; pointer.position.z = FLANGE + TOOL / 2; pointer.castShadow = true;
  tip.add(still(new THREE.Mesh(new THREE.SphereGeometry(0.007, 20, 14), traceMat)));
  robot.joints.joint_6.add(flange, tip, pointer);

  const demos = await (await fetch(new URL('demo_paths.json', import.meta.url))).json();
  const at = (o) => o.getWorldPosition(new THREE.Vector3());
  const TUBE = 6;
  for (const name of NAMES) {
    const d = demos[name], tool = [], wrist = [];
    for (const pose of d.q) { set(pose); robot.updateMatrixWorld(true); tool.push(at(tip)); wrist.push(at(flange)); }
    // the cone shows the wrist's circle, the square shows the tip's line
    const pts = name === 'cone' ? wrist : tool;
    d.line = still(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', name === 'cone' ? .5 : 0), pts.length * 2, 0.0028, TUBE, true), traceMat));
    d.shape = new THREE.Group(); d.shape.add(d.line); d.shape.visible = false; scene.add(d.shape);
    if (name === 'cone') { // a faint cone between the fixed point and the circle
      const apex = tool[0], v = [], n = wrist.length;
      wrist.forEach((p, i) => { const r = wrist[(i + 1) % n]; v.push(...apex.toArray(), ...p.toArray(), ...r.toArray()); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      d.fill = still(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: accent(), transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })));
      d.shape.add(d.fill);
    }
  }

  // ---------- demos ----------
  let play = null; // { name, from, t }
  const home = camera.position.clone(); let recentre = false;
  controls.addEventListener('start', () => { recentre = false; });
  const loopPose = ({ q: qs, seconds }, t) => {
    const n = qs.length, x = ((t / seconds) % 1) * n, i = Math.floor(x) % n, u = x - Math.floor(x);
    return qs[i].map((v, k) => v + (qs[(i + 1) % n][k] - v) * u);
  };
  function start(name) {
    untint();
    play = { name, from: JOINTS.map(j => robot.joints[j].angle), t: -EASE_IN };
    recentre = true; // the square faces the opening view
    NAMES.forEach(n => { demos[n].shape.visible = false; });
    demoBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.demo === name));
    status.textContent = DEMOS[name].says;
  }
  function stop(msg) {
    play = null;
    NAMES.forEach(n => { demos[n].shape.visible = false; });
    demoBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false'));
    if (msg) status.textContent = msg;
  }
  function step(dt) {
    if (!play) return;
    play.t += dt;
    const d = demos[play.name];
    if (play.t < 0) { // ease from wherever the arm is
      const u = 1 + play.t / EASE_IN, s = u * u * (3 - 2 * u);
      set(play.from.map((a, k) => a + (d.q[0][k] - a) * s));
      return;
    }
    set(loopPose(d, play.t));
    // the first turn draws the shape, later turns keep it
    const drawn = Math.min(1, play.t / d.seconds), g = d.line.geometry;
    d.shape.visible = true;
    g.setDrawRange(0, Math.floor(drawn * g.parameters.tubularSegments) * TUBE * 6);
    d.fill?.geometry.setDrawRange(0, Math.floor(drawn * d.q.length) * 3);
    if (root.dataset.autoplay && play.t >= d.seconds * DEMOS[play.name].loops) start(NAMES[(NAMES.indexOf(play.name) + 1) % NAMES.length]);
  }

  demoBar.innerHTML = NAMES.map(n => `<button type="button" data-demo="${n}" aria-pressed="false">${DEMOS[n].label}</button>`).join('');
  demoBar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { delete root.dataset.autoplay; start(b.dataset.demo); }));

  // ---------- grab a link to move its joint ----------
  const drag = new PointerURDFDragControls(scene, camera, renderer.domElement);
  drag.onDragStart = (joint) => { controls.enabled = false; stop(`Moving ${joint.name.replace('_', ' ')}.`); delete root.dataset.autoplay; };
  drag.onDragEnd = () => { controls.enabled = true; };
  drag.onHover = (joint) => { joint.traverse(o => { if (o.material === bodyMat) o.material = hotMat; }); stage.style.cursor = 'grab'; };
  drag.onUnhover = (joint) => { joint.traverse(o => { if (o.material === hotMat) o.material = bodyMat; }); stage.style.cursor = ''; };
  // leaving the canvas (for a button, say) sends no unhover: clear the tint here
  function untint() { robot.traverse(o => { if (o.material === hotMat) o.material = bodyMat; }); stage.style.cursor = ''; }
  renderer.domElement.addEventListener('pointerleave', untint);
  drag.updateJoint = (joint, angle) => robot.setJointValue(joint.name, angle);

  // ---------- render loop ----------
  // wide screens: the canvas fills the hero and the arm stands to the right of the text
  const wide = matchMedia('(min-width: 900px)');
  const resize = () => { camera.zoom = wide.matches ? 1 : 1.45; wide.matches ? fit(renderer, camera, stage, .215, .035) : fit(renderer, camera, stage, -.22, .14); };
  new ResizeObserver(resize).observe(stage); wide.addEventListener('change', resize); resize();

  let last = performance.now(), visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (visible) { step(dt); if (recentre) { camera.position.lerp(home, 1 - Math.exp(-dt * 4)); recentre = camera.position.distanceTo(home) > 1e-3; } controls.update(); showRead(); renderer.render(scene, camera); }
    requestAnimationFrame(frame);
  }
  // open mid-demo; with reduced motion, show the finished cone and wait for a click
  if (!reduce) { root.dataset.autoplay = '1'; start('cone'); play.t = demos.cone.seconds * .55; }
  else { start('cone'); play.t = demos.cone.seconds; step(0); play = null; status.textContent = 'Pick a demo, or grab the arm.'; demoBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false')); }
  root.classList.add('ready');
  requestAnimationFrame(frame);
  return { robot, start, stop };
}
