# Tristan Carron — robotics portfolio

One-page portfolio site. Plain HTML, no build step.

## Put it online with GitHub Pages (about 5 minutes)

1. Create a GitHub account if you don't have one.
2. Create a new **public** repository named exactly `<your-username>.github.io`
   (for example `tristancarron.github.io`).
3. Upload everything in this folder (`index.html`, `cv/`, `img/`, this README) with
   **Add file → Upload files**, then **Commit changes**.
4. Go to **Settings → Pages**. Under *Build and deployment*, choose
   **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
5. After about a minute your site is live at `https://<your-username>.github.io`.

Put that link in the header of your CVs.

## Add photos and videos

Photos go in `img/` with these names (JPG, about 1600 px wide, under 500 KB each):

| File | What to show |
| --- | --- |
| `img/sapiens-1.jpg` | The humanoid, ideally mid-step |
| `img/openax6-1.jpg` | The arm assembled |
| `img/openax6-cad.jpg` | A CAD render of the arm |
| `img/hand-1.jpg` | The 16-DoF hand |
| `img/exo-1.jpg` | Exoskeleton or haptic system (only if REHAssist agrees) |
| `img/made-1.jpg` | A machined part or your workshop |
| `img/hydrofoil.jpg` | The carbon hydrofoil |
| `img/gripper.jpg` | The raspberry gripper |

Until a photo is there, the page shows a neat "Photo or video to add" box instead of a broken image.

**Videos:** upload to YouTube (unlisted is fine), copy the id after `watch?v=`,
and paste it in the `video:""` field of that project in `index.html`.
A video replaces the first photo.

## Edit the text

All projects sit in one list near the bottom of `index.html`, under
`EDIT YOUR PROJECTS HERE`. Each has a title, numbers (`spec`), bullet points
(`text`), your role and optional links, for example:

```js
links:[["Code on GitLab","https://gitlab.com/..."]]
```

## Before you publish

- Ask REHAssist before posting photos of lab prototypes.
- Coprod's actuator is described in words only; keep it that way unless they agree.
- The CV here (`cv/CV_Carron-Tristan.pdf`) has no phone number, on purpose:
  it is public. Send the versions with your phone number directly to companies.
