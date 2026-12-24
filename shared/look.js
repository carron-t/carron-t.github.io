// Shared look of the two 3D viewers: RViz's viewport grey, soft studio
// reflections on the aluminium, and one key light that casts a shadow.
import * as THREE from 'three';

export const VIEWPORT = 0x303030; // RViz default background
export const GRID = 0xa0a0a4;     // RViz default grid

// the page's accent colour (--accent), so the lines the arm draws always match the buttons
export const accent = () => new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ffffff');

export function studio(renderer, scene) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // reflections: a dark room with three light panels, baked once
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x3a3b3d);
  const panel = (w, h, x, y, z, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.material.color.setScalar(power); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  panel(6, 4, 0, 6, 1, 7); panel(2, 6, 6, 2, 2, 5); panel(2, 6, -6, 1, -2, 3);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.05).texture;
  pmrem.dispose();
}

// Keep a wide canvas composed: shift the subject right (x) and up (y), as a share of the canvas.
export function fit(renderer, camera, stage, x = 0, y = 0) {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  if (x || y) camera.setViewOffset(w, h, -x * w, y * h, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
