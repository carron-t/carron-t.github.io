# Tristan Carron — portfolio

Static site for GitHub Pages. No build step.

## Publish
1. Create a repo named `<your-github-username>.github.io` (or any name).
2. Upload everything in this folder to the repo root.
3. Settings → Pages → Deploy from branch → `main` / root.

## Local preview
The 3D arm loads files with fetch, so opening index.html directly won't work.
Run `python3 -m http.server` in this folder and open http://localhost:8000.

## Contents
- `cv/Tristan-Carron-CV.pdf` public one-page CV (no phone number or home town); `cv/cv.html` is its source. To rebuild it, open cv.html in Chrome and print to PDF (A4, no margins, background graphics on).
- `fonts/` Archivo (the site) and Bodoni Moda + Instrument Sans (the CV), all SIL Open Font License, self-hosted so no visitor data goes to Google Fonts.
- `og.jpg`, `favicon.svg` link-preview image and tab icon.
- `robot/` Open AX-6 URDF (from bras_robot_description), simplified meshes (23 MB → 2 MB),
  `viewer.js` (three.js viewer), `demo_paths.json` (the cone and square demos: closed joint loops solved by
  inverse kinematics on the URDF, for a 130 mm pointer added to the flange).
  `taught_paths.json` (the six mon_mouvement*.yaml recordings) is kept but no longer used by the page.
- `shared/look.js` lighting and camera helpers for both 3D viewers. The accent colour is set once, as `--accent` / `--deep` in `index.html`; the 3D lines read it from there.
- `hand/` MINA right hand URDF (from Hand_MINA_R/Hand_R_description, joints renamed j1–j16), simplified meshes (38 MB → 9 MB, loaded only when the
  section scrolls into view), `mapping.js` (MediaPipe landmarks → 16 joints), `hand.js` (viewer, gestures, webcam mirror).
  The mirror loads MediaPipe Tasks Vision from cdn.jsdelivr.net and the hand model from storage.googleapis.com; it needs HTTPS or localhost.
- `vendor/` three.js (MIT) and urdf-loader (Apache-2.0), bundled so the site has no external JS.
- `media/` your photos (see media/README.txt).
