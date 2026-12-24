// MINA 16-DoF hand — 3D viewer with an idle gesture loop and a webcam mirror.
// The mirror runs MediaPipe Hand Landmarker entirely in the visitor's browser.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import URDFLoader from '../vendor/urdf/URDFLoader.js';
import { studio, fit } from '../shared/look.js';
import { landmarksToJoints, GESTURES, JOINTS } from './mapping.js';

const MP_VER = '0.10.14';
const MP_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export async function mountHand(root) {
  const stage = root.querySelector('.hand-stage');
  const status = root.querySelector('.hand-status');
  const camBtn = root.querySelector('.hand-cam');
  const video = root.querySelector('video');
  const gestureBar = root.querySelector('.hand-gestures');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 5);
  studio(renderer, scene);
  renderer.shadowMap.enabled = true;
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-0.35, 0.5, -0.6); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 4; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.0015;
  Object.assign(key.shadow.camera, { left: -.18, right: .18, top: .18, bottom: -.18, near: .1, far: 2 });
  scene.add(key);

  const manager = new THREE.LoadingManager();
  const meshesDone = new Promise(r => { manager.onLoad = r; });
  const loader = new URDFLoader(manager);
  loader.packages = { Hand_R_description: new URL('.', import.meta.url).href };
  const robot = await new Promise((res, rej) => loader.load(new URL('mina_hand_r.urdf', import.meta.url).href, res, undefined, rej));
  scene.add(robot);
  await meshesDone;

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd3d6d8, roughness: .55, metalness: .25, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x17181a, transparent: true, opacity: .5 });
  robot.traverse(o => { if (o.isMesh) { o.material = bodyMat; o.castShadow = o.receiveShadow = true; o.add(new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 35), edgeMat)); } });

  // centre the open hand; fingers curl towards −z, so look from −z (palm towards the visitor)
  const box = new THREE.Box3().setFromObject(robot), c = box.getCenter(new THREE.Vector3());
  robot.position.sub(c);
  camera.position.set(0.07, 0.05, -0.53);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.012, 0); controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false; // the wheel scrolls the page

  // ---------- joint targets ----------
  const cur = Object.fromEntries(JOINTS.map(j => [j, 0]));
  let target = { ...GESTURES.open }, mode = 'idle';
  const apply = () => JOINTS.forEach(j => robot.setJointValue(j, cur[j]));

  const order = ['open', 'fist', 'open', 'point', 'open', 'pinch', 'open', 'shaka'];
  let gi = 0, nextAt = 0;
  const setGesture = (g) => { target = { ...GESTURES[g] }; gestureBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === g)); };
  gestureBar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    if (mode === 'camera') stopCam();
    mode = 'manual'; setGesture(b.dataset.g); status.textContent = `${b.textContent}: 16 joints moving.`;
  }));

  // ---------- webcam mirror ----------
  let landmarker = null, stream = null, lastVideoTime = -1;
  async function startCam() {
    camBtn.disabled = true; status.textContent = 'Loading hand tracking…';
    try {
      if (!landmarker) {
        const { FilesetResolver, HandLandmarker } = await import(`${MP_URL}/vision_bundle.mjs`);
        const files = await FilesetResolver.forVisionTasks(`${MP_URL}/wasm`);
        landmarker = await HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1,
        });
      }
      status.textContent = 'Allow the camera to start the mirror.';
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
      video.srcObject = stream; await video.play();
      root.classList.add('cam-on'); mode = 'camera';
      camBtn.textContent = 'Stop mirror'; camBtn.setAttribute('aria-pressed', 'true');
      gestureBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false'));
      status.textContent = 'Show your hand to the camera, palm facing it.';
    } catch (e) {
      console.error(e);
      status.textContent = e?.name === 'NotAllowedError' ? 'Camera blocked. Allow it in the browser bar to use the mirror.' : 'Hand tracking could not start in this browser.';
      stopCam();
    } finally { camBtn.disabled = false; }
  }
  function stopCam() {
    stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null;
    root.classList.remove('cam-on'); camBtn.textContent = 'Mirror my hand'; camBtn.setAttribute('aria-pressed', 'false');
    if (mode === 'camera') { mode = 'idle'; nextAt = 0; status.textContent = ''; }
  }
  camBtn.addEventListener('click', () => (stream ? stopCam() : startCam()));

  function track(now) {
    if (mode !== 'camera' || !landmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    const res = landmarker.detectForVideo(video, now);
    const L = res.worldLandmarks?.[0] || res.landmarks?.[0];
    if (L) { target = landmarksToJoints(L); status.textContent = 'Tracking. Your hand drives all 16 joints.'; }
    else status.textContent = 'No hand in view.';
  }

  // ---------- loop ----------
  const resize = () => fit(renderer, camera, stage);
  new ResizeObserver(resize).observe(stage); resize();
  let visible = true; new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (visible) {
      if (mode === 'idle' && !reduce && now > nextAt) { setGesture(order[gi++ % order.length]); nextAt = now + 1700; }
      track(now);
      const k = 1 - Math.exp(-dt * (mode === 'camera' ? 14 : 6)); // camera: snappy but filtered
      JOINTS.forEach(j => { cur[j] += ((target[j] ?? 0) - cur[j]) * k; });
      apply(); controls.update(); renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }
  if (reduce) setGesture('open');
  root.__pose = (q) => { if (mode === 'camera') stopCam(); mode = 'manual'; target = { ...q }; }; // used for tuning
  root.classList.add('ready');
  requestAnimationFrame(frame);
}
