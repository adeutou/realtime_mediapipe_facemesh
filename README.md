# FaceMotion Lab

**Real-time facial tracking, 3D visualization and experimental movement analysis, in the browser.**

[![Release](https://img.shields.io/github/v/release/adeutou/facemotion-lab)](https://github.com/adeutou/facemotion-lab/releases/latest)
[![Release workflow](https://github.com/adeutou/facemotion-lab/actions/workflows/release.yml/badge.svg)](https://github.com/adeutou/facemotion-lab/actions/workflows/release.yml)

FaceMotion Lab uses [MediaPipe Face Mesh](https://github.com/google/mediapipe/blob/master/docs/solutions/face_mesh.md) to follow **468 3D face landmarks** from your webcam. It has three tabs:

| Tab | What it does |
| --- | --- |
| **Face Mesh** | Draws the landmarks and the mesh on the video, for up to 3 faces, with live performance stats |
| **Facial rehab** | Guided exercises (smile, frown, puff cheeks) that measure how symmetrically the left and right sides of the face move, for example after Bell's palsy. Includes several patient profiles, an asymmetry colour map, detection of associated movements, a local history, session comparison and PDF export. |
| **3D avatar** | A three.js face mesh that reproduces your expressions and, if you want, your head movements |

Everything runs in the browser: the video is never sent to a server. The rehab module is a wellness and follow-up tool. It is experimental and does not make a medical diagnosis.

> This project was previously called *Realtime MediaPipe Face Mesh* (`realtime_mediapipe_facemesh`). Old GitHub links redirect here.

![facemesh](https://user-images.githubusercontent.com/37555228/214351553-ce151b26-02d5-4f5f-bf5c-fc01aec93f3b.png)

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [How it works](#how-it-works)
- [Configuration](#configuration)
- [Facial rehabilitation module](#facial-rehabilitation-module)
  - [How a session works](#how-a-session-works)
  - [The symmetry index](#the-symmetry-index)
  - [Worked example (fictional data)](#worked-example-fictional-data)
  - [Asymmetry colour map](#asymmetry-colour-map)
  - [Associated movements (synkinesis)](#associated-movements-synkinesis)
  - [Patient profiles](#patient-profiles)
  - [History, comparison and PDF export](#history-comparison-and-pdf-export)
- [3D avatar](#3d-avatar)
- [Measured performance](#measured-performance)
- [Troubleshooting](#troubleshooting)
- [Releases](#releases)
- [Built with](#built-with)

## Features

**Face Mesh tab**

- Real-time face landmark detection with [MediaPipe Face Mesh](https://github.com/google/mediapipe/blob/master/docs/solutions/face_mesh.md), for up to 3 faces
- Draws the mesh lines (with the outlines of the eyes, lips and face oval) and the 468 landmark points on the video. You can turn each one on or off under *Display*.
- *Performance stats* shows the live frame rate, the inference latency and the model initialization time on your own machine
- Light on the CPU: it handles each new video frame only once, waits for the model before taking the next frame, and pauses while the tab is hidden

**Facial rehab tab**

- Several **patient profiles** on the same device, each with its own history
- Three guided exercises: smile, frown and puff cheeks
- A live left/right **symmetry index**. Each side is compared with its own rest position, and the app reports *insufficient movement* instead of a false 100 %.
- An **asymmetry colour map** that shows which zones of the face move less than their mirror zone
- Detection of possible **synkinesis**: involuntary movements, such as the eye narrowing during a smile
- A local **history** with a progress chart for each exercise
- A **comparison** between two sessions
- **PDF export** of the history, of one session or of a comparison
- Privacy: the video never leaves the browser, and the history is stored on the device only

**3D avatar tab**

- A 3D face built from the 468 landmarks, with skin, lips, mouth and eyes, that reproduces your expressions in real time (blinks, smiles, mouth opening…)
- Behaves like a mirror. It can follow your head movements, or keep facing forward and show only your expressions.
- Drag to turn around the avatar, scroll to zoom

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer
- A webcam
- An internet connection (the model files are downloaded from a CDN)

### Install and run

```bash
git clone https://github.com/adeutou/facemotion-lab.git
cd facemotion-lab
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000) and allow access to your camera.

> Browsers only allow camera access on `localhost` or over HTTPS. If you deploy the app, serve it over HTTPS.

### Run the tests

```bash
npm test -- --watchAll=false
```

The tests cover:

- the frame loop and the drawing functions;
- all the rehabilitation calculations: symmetry index, mirror pairs, synkinesis, comparison, history storage and patient profiles;
- head rotations on MediaPipe's reference face: a rotation alone must not be measured as facial movement, and frames beyond 15° must be ignored;
- the avatar geometry: centring, scale, mirror, removal of the head rotation and integrity of the face mesh.

The three.js rendering itself is not tested automatically. Check it in the browser.

### Production build

```bash
npm run build
```

The optimized app is written to `build/`. Serve it with any static file server, for example:

```bash
npx serve -s build
```

## How it works

1. [`react-webcam`](https://github.com/mozmorris/react-webcam) streams your camera at 640×480.
2. Each new video frame is passed to the MediaPipe Face Mesh model (WebAssembly). The model files are loaded from the jsDelivr CDN.
3. For each detected face, the model returns 468 normalized landmark coordinates. They are scaled to the canvas size and drawn as mesh lines and points over the video.
4. In the rehabilitation tab, the same landmarks are converted to face-aligned coordinates and compared with a rest position to measure each side's movement (see [below](#the-symmetry-index)).
5. In the 3D avatar tab, the landmarks become the vertices of a 3D face rendered with three.js (see [below](#3d-avatar)).

Each tab starts its own tracking when it opens and stops it when you leave it, so only one model runs at a time.

The main code:

| File | Purpose |
| --- | --- |
| [`src/App.js`](src/App.js) | The three tabs and the Face Mesh view with its display options |
| [`src/useFaceTracking.js`](src/useFaceTracking.js) | React hook that loads the model, sets its options and runs tracking on the webcam |
| [`src/tracking.js`](src/tracking.js) | `track()` runs the frame loop; `paint()` draws mesh lines and `paintPoints()` draws landmark points |
| [`src/rehab/Rehab.js`](src/rehab/Rehab.js) | The rehabilitation screen: guided session, live feedback, history |
| [`src/rehab/metrics.js`](src/rehab/metrics.js) | Exercise definitions, face-aligned coordinates, amplitudes and the symmetry index |
| [`src/rehab/asymmetry.js`](src/rehab/asymmetry.js), [`src/rehab/mirrorPairs.js`](src/rehab/mirrorPairs.js) | Mirror landmark pairs (fixed table) and the asymmetry colour map |
| [`src/rehab/synkinesis.js`](src/rehab/synkinesis.js) | Detection of possible synkinesis |
| [`src/rehab/comparison.js`](src/rehab/comparison.js), [`src/rehab/Compare.js`](src/rehab/Compare.js) | Comparison between two sessions |
| [`src/rehab/history.js`](src/rehab/history.js) | Session history stored in the browser (`localStorage`) |
| [`src/rehab/profiles.js`](src/rehab/profiles.js), [`src/rehab/ProfileBar.js`](src/rehab/ProfileBar.js) | Patient profiles: creation, renaming, deletion and the active profile |
| [`src/rehab/chart.js`](src/rehab/chart.js), [`src/rehab/ProgressChart.js`](src/rehab/ProgressChart.js) | Progress chart, shared by the screen and the PDF |
| [`src/rehab/pdf.js`](src/rehab/pdf.js) | PDF exports, generated in the browser with jsPDF |
| [`src/rehab/format.js`](src/rehab/format.js) | Texts shown to the user: disclaimer, dates, values |
| [`src/avatar/AvatarView.js`](src/avatar/AvatarView.js) | The 3D avatar tab: three.js scene, lights, camera controls |
| [`src/avatar/pose.js`](src/avatar/pose.js) | Converts landmarks into avatar vertex positions (centring, scale, mirror, head rotation) |
| [`src/avatar/faceModel.js`](src/avatar/faceModel.js) | Triangles of the face mesh, grouped into skin, lips, mouth and eyes |

## Configuration

**Model options** are in [`src/useFaceTracking.js`](src/useFaceTracking.js). `maxNumFaces` is set per view: 3 in [`src/App.js`](src/App.js), and 1 in the rehabilitation module and the 3D avatar.

| Option | Default | Description |
| --- | --- | --- |
| `maxNumFaces` | `3` | Maximum number of faces to track |
| `refineLandmarks` | `false` | Adds iris landmarks and finer detail around the eyes and lips (uses more CPU) |
| `minDetectionConfidence` | `0.5` | Minimum confidence for a face to be detected |
| `minTrackingConfidence` | `0.5` | Minimum confidence for landmarks to keep being tracked |

**Display.** The mesh colors and line widths are in the `layers` array in [`src/App.js`](src/App.js), and the color and size of the landmark points in `POINTS` in the same file.

**Rehabilitation thresholds** (first estimates, to adjust after real-world testing):

| What | Where |
| --- | --- |
| Movement threshold $T$ of each exercise | `EXERCISES` in [`src/rehab/metrics.js`](src/rehab/metrics.js) |
| Colour map levels (15 / 40 / 70 %) | `DEFICIT_LEVELS` in [`src/rehab/asymmetry.js`](src/rehab/asymmetry.js) |
| Synkinesis limits | `LIMITS` in [`src/rehab/synkinesis.js`](src/rehab/synkinesis.js) |
| Largest head rotation before a frame is ignored (15°) | `MAX_HEAD_ROTATION_DEG` in [`src/rehab/metrics.js`](src/rehab/metrics.js) |

**3D avatar** settings, in [`src/avatar/AvatarView.js`](src/avatar/AvatarView.js):

| Setting | Default | Description |
| --- | --- | --- |
| `COLORS` | skin, lips, mouth, eyes | Colour of each region of the face |
| `SMOOTHING` | `0.6` | Share of the way the avatar moves towards the new pose on each frame. Lower is smoother but lags more; `1` turns smoothing off. |
| `MIRROR` | `true` | The avatar behaves like a mirror |

## Facial rehabilitation module

> **Wellness tool, not a medical device.** The module helps you follow your rehabilitation exercises between appointments. It does not make any diagnosis and does not replace the advice of a doctor or physiotherapist. The symmetry index and the synkinesis indicator are **experimental** and have not been clinically validated.

**Privacy:** all calculations run in the browser. The video is never sent to a server, and the profiles and the history are stored on the device only (`localStorage`). PDFs are also generated in the browser.

### How a session works

1. Choose an exercise: **Smile**, **Frown** or **Puff cheeks**.
2. **Rest (3 s):** keep a relaxed face. The app averages the position of each landmark to get your rest position.
3. **Movement (5 s):** do the exercise and hold it. While you move:
   - the live symmetry index and the left/right amplitude bars update on every frame;
   - the [asymmetry colour map](#asymmetry-colour-map) shows the zones that move less (*Show asymmetry colours*);
   - the outline of an eye or of the mouth turns purple if a [possible associated movement](#associated-movements-synkinesis) is detected.
4. **Result:** you see the symmetry index, the side that moves less and any associated movement. Then save the session or try again.

With *Show facial points*, the 468 landmarks are drawn on the webcam. The points used by the selected exercise are highlighted in white, so you can check that they follow your face.

Measures are taken in a 3D frame attached to the face (see below), so turning, nodding or tilting the head does not change them. Frames where the head has rotated more than **15°** since the rest measurement are ignored, because landmarks on the far side of the face become less reliable. The video is mirrored, so your left side appears on the left of the screen.

### The symmetry index

Each side is compared **with its own rest position**, never with the other side's shape. This matters because a face is rarely perfectly symmetric, even at rest.

**1. Face-aligned coordinates (3D).** Landmarks are converted to a frame attached to the face, so that turning, nodding or tilting the head and the distance to the camera do not change the result. With $p_i = (x_i, y_i, z_i)$ the 3D position of landmark $i$ (MediaPipe's image coordinates plus its estimated depth $z$):

```math
d = \lVert p_{263} - p_{33} \rVert ,\qquad
\hat{e}_x = \frac{p_{263} - p_{33}}{d} ,\qquad
\hat{e}_y = \frac{w}{\lVert w \rVert} \ \text{ with } \ w = (p_{152} - p_{10}) - \big((p_{152} - p_{10}) \cdot \hat{e}_x\big)\,\hat{e}_x
```

```math
u_i = \frac{(p_i - p_{168}) \cdot \hat{e}_x}{d} ,\qquad
v_i = \frac{(p_i - p_{168}) \cdot \hat{e}_y}{d}
```

$d$ is the distance between the outer eye corners (landmarks 33 and 263), $p_{168}$ is the nose bridge, and $\hat{e}_y$ points from the forehead (10) down to the chin (152). All distances are therefore expressed as a fraction of $d$ ("eye-distance units"). Because the axes follow the head in 3D, $(u_i, v_i)$ stays the same when the whole head rotates.

The head rotation since rest is the angle $\theta$ between the rest axes and the current axes $(\hat{e}_x, \hat{e}_y, \hat{e}_z = \hat{e}_x \times \hat{e}_y)$:

```math
\cos\theta = \frac{\hat{e}_x^{rest} \cdot \hat{e}_x + \hat{e}_y^{rest} \cdot \hat{e}_y + \hat{e}_z^{rest} \cdot \hat{e}_z - 1}{2}
```

A frame is ignored when $\theta > 15^\circ$.

**2. Amplitude of each side, on each frame $t$.** For the $n$ landmarks of one side, compared with their rest position $(u_i^{rest}, v_i^{rest})$:

- Smile and frown (displacement):

```math
a_{side}(t) = \frac{1}{n} \sum_{i \in side} \sqrt{\big(u_i(t) - u_i^{rest}\big)^2 + \big(v_i(t) - v_i^{rest}\big)^2}
```

- Puff cheeks (widening of the face contour only, since a webcam cannot see how much the cheek is inflated):

```math
a_{side}(t) = \max\Big(0,\ \frac{1}{n} \sum_{i \in side} \big(|u_i(t)| - |u_i^{rest}|\big)\Big)
```

**3. Amplitude of the session.** To ignore isolated tracking spikes, each side keeps the 90th percentile of its amplitudes over the movement phase:

```math
A_L = P_{90}\big(a_L(t)\big) ,\qquad A_R = P_{90}\big(a_R(t)\big)
```

**4. Symmetry index.** The weaker side's amplitude as a percentage of the stronger side's, unless neither side moved past the exercise threshold $T$:

```math
SI =
\begin{cases}
\text{insufficient movement} & \text{if } \max(A_L, A_R) < T \\[4pt]
\mathrm{round}\left(100 \times \dfrac{\min(A_L, A_R)}{\max(A_L, A_R)}\right) \% & \text{otherwise}
\end{cases}
```

The threshold prevents a false 100 % when both sides stay still (two tiny, equal amplitudes would otherwise look perfectly symmetric).

| Exercise | Landmarks (right side / left side) | Measure | Threshold $T$ |
| --- | --- | --- | --- |
| Smile | mouth corners 61, 78 / 291, 308 | displacement | 0.040 (4 % of $d$) |
| Frown | eyebrows 70, 63, 105, 66, 107 / 300, 293, 334, 296, 336 | displacement | 0.025 (2.5 % of $d$) |
| Puff cheeks | cheek contour 93, 132, 58, 172 / 323, 361, 288, 397 | widening | 0.015 (1.5 % of $d$) |

The app shows the amplitudes as a percentage of $d$ (for example `11.0` means 11 % of the eye-corner distance).

### Worked example (fictional data)

> The numbers below are made up to illustrate the calculation. They do not come from a real person.

**Smile.** The outer eye corners are $d = 120$ px apart. Compared with rest, the left mouth corners (291, 308) moved by 14.4 px and 12.0 px, and the right ones (61, 78) by 7.2 px and 6.0 px:

```math
A_L = \frac{(14.4 + 12.0)/2}{120} = 0.110 ,\qquad
A_R = \frac{(7.2 + 6.0)/2}{120} = 0.055
```

$\max(A_L, A_R) = 0.110 \ge T = 0.040$, so the index is computed:

```math
SI = \mathrm{round}\left(100 \times \frac{0.055}{0.110}\right) = 50\ \% \quad\text{(right side moves less)}
```

**Frown, insufficient movement.** $A_L = 0.012$ and $A_R = 0.010$. Both are below $T = 0.025$, so the app shows *Insufficient movement*. A plain ratio would have given a misleading 83 %.

**Puff cheeks.** The left contour points are on average at $|u| = 0.700$ at rest and $0.735$ when puffed; the right ones go from $0.690$ to $0.704$:

```math
A_L = 0.735 - 0.700 = 0.035 ,\qquad A_R = 0.704 - 0.690 = 0.014 ,\qquad
SI = \mathrm{round}\left(100 \times \frac{0.014}{0.035}\right) = 40\ \%
```

**Progress over several weeks (smile, fictional):**

| Session | Left amplitude $A_L$ | Right amplitude $A_R$ | Symmetry index |
| --- | --- | --- | --- |
| Week 1 | 0.110 | 0.055 | 50 % |
| Week 3 | 0.112 | 0.072 | 64 % |
| Week 6 | 0.108 | 0.088 | 81 % |

The index rises as the weaker (right) side recovers, while the healthy side stays about the same.

### Asymmetry colour map

During the movement, coloured dots show **where** the face moves asymmetrically:

- Each landmark on one half of the face is paired with its mirror landmark on the other half: the landmark closest to its mirror image $(-u, v)$. The pairs are a **fixed table** ([`src/rehab/mirrorPairs.js`](src/rehab/mirrorPairs.js)), computed once on MediaPipe's symmetric reference face, where all 218 landmarks of each half find a unique partner. They therefore don't depend on the person's own face, which may be asymmetric at rest.
- On every frame, the displacement from rest $m$ of both landmarks of a pair is compared, smoothed over time to avoid flicker. The landmark that moves less is coloured by its **deficit**:

```math
\text{deficit} = 1 - \frac{\min(m_r, m_l)}{\max(m_r, m_l)}
```

| Colour | Deficit |
| --- | --- |
| Yellow | moves 15–40 % less than its mirror point |
| Orange | moves 40–70 % less |
| Red | moves more than 70 % less |

Pairs where neither point moves more than half the exercise threshold $T$ are not coloured, so tracking noise on a still face doesn't light up. Zones that lag behind therefore appear on the weaker side only.

### Associated movements (synkinesis)

After facial palsy, moving one part of the face can make another part move involuntarily, for example the eye narrowing while smiling. During each exercise the app watches a region that should stay still:

| Exercise | Watched region | Measure on each side |
| --- | --- | --- |
| Smile, Puff cheeks | eyes (upper lid 159 / 386, lower lid 145 / 374) | eye closure $c$: share of the rest eye opening that is lost |
| Frown | mouth corners (61, 78 / 291, 308) | mean displacement $m$ from rest, in eye-distance units |

```math
c_{side}(t) = \max\left(0,\ 1 - \frac{\lVert p_{upper}(t) - p_{lower}(t) \rVert}{\lVert p^{rest}_{upper} - p^{rest}_{lower} \rVert}\right)
```

As for the amplitudes, each side keeps the 90th percentile over the movement phase. A side is flagged when its value reaches a minimum **and** exceeds the other side by a clear gap, because some symmetric eye narrowing during a wide smile is normal:

| Measure | Minimum | Gap with the other side |
| --- | --- | --- |
| Eye closure | 30 % | 15 points |
| Mouth corner displacement | 0.03 | 0.02 |

*Fictional example:* during a smile the left eye loses 42 % of its opening and the right eye 8 %. $42 \ge 30$ and $42 - 8 = 34 \ge 15$, so the app reports *Possible associated movement: left eye narrows*.

If both sides have the same associated movement, the gap stays small and nothing is flagged. The indicator is meant to spot a one-sided movement, not to rule synkinesis out.

### Patient profiles

Several people can use the module on the same device, for example a physiotherapist who follows several patients. Each profile has its own history, progress charts, comparison and PDF exports.

- Choose the active profile in *Patient profile*. Each new session is saved in the active profile.
- *New profile* creates a profile and makes it active. *Rename* changes the name of the active profile. Names must be unique and at most 40 characters long.
- *Delete profile* deletes the active profile **and all its sessions**, after confirmation. If it was the only profile, a new empty *Profile 1* is created.
- You cannot change profile while an exercise is running or a result has not been saved yet, so a result always goes to the profile it was measured for.
- The PDF exports show the profile name, and the file names include it (for example `facial-rehab-patient-a-2026-12-30.pdf`).

Sessions saved before this feature existed are moved into a first profile called *Profile 1*, so no history is lost.

**Privacy.** Profiles are stored in this browser only, like the history. Nothing is sent to a server, and there is no account or password: anyone who can use this browser can see all the profiles. Use initials or a pseudonym rather than a full name.

### History, comparison and PDF export

**History.** The history shows the sessions of the active profile. Saved sessions are grouped by exercise, each with a progress chart of the symmetry index (hover a point for its details) and a table of sessions: date, index, left and right amplitudes, weaker side and associated movement. Sessions with insufficient movement are listed but not drawn on the chart.

- The PDF icon downloads one session as PDF; the trash icon deletes it (after confirmation).
- *Export all as PDF* downloads the whole history, with one chart and table per exercise. *Delete all* deletes all the sessions of the active profile.

**Comparison.** *Compare two sessions* puts two sessions of the same exercise side by side (by default the oldest and the newest), with the change between them:

```math
\Delta SI = SI_{later} - SI_{earlier} ,\qquad \Delta A_{side} = A_{side,\,later} - A_{side,\,earlier}
```

*Fictional example:* from 50 % to 81 % over 35 days gives *The symmetry index rose from 50 % to 81 % (+31 points) over 35 days.* When one of the two sessions has insufficient movement, the indexes are not compared. *Download comparison PDF* exports the comparison.

## 3D avatar

The *3D avatar* tab turns the landmarks into a 3D face that moves with you. It is rendered with [three.js](https://threejs.org/), which is only downloaded when you open the tab.

**The face.** The 468 landmarks are the vertices of the avatar. They are connected by the 898 triangles of MediaPipe's [canonical face model](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) (Apache License 2.0). Each triangle belongs to one region (skin, lips, inside of the mouth or eyes), depending on whether its centre lies inside the eye, inner-lip or outer-lip contour. Each region gets its own colour, so blinks, smiles and an opening mouth are easy to see.

**Each frame.** With $P_i = (X_i, Y_i, Z_i)$ the landmarks in an isotropic 3D space (X right, Y up, Z towards the camera), $c$ their centroid and $d = \lVert P_{263} - P_{33} \rVert$ the distance between the outer eye corners:

```math
\hat{e}_x = \frac{P_{263} - P_{33}}{d} ,\qquad
\hat{e}_z = \frac{\hat{e}_x \times (P_{10} - P_{152})}{\lVert \hat{e}_x \times (P_{10} - P_{152}) \rVert} ,\qquad
\hat{e}_y = \hat{e}_z \times \hat{e}_x
```

- *Follow head movements* (default): $Q_i = (P_i - c) / d$. The avatar turns and tilts with your head.
- Expressions only: $Q_i = \big((P_i - c) \cdot \hat{e}_x,\ (P_i - c) \cdot \hat{e}_y,\ (P_i - c) \cdot \hat{e}_z\big) / d$. This removes the head rotation, so the avatar keeps facing forward and only shows your expressions.

Dividing by $d$ keeps the avatar the same size whatever your distance to the camera. The X axis is flipped so the avatar behaves like a mirror, like the webcam preview. Positions are smoothed over frames to reduce jitter, and the lighting normals are recomputed on every frame.

If your browser has WebGL turned off, the tab shows a message instead of the avatar.

## Measured performance

All the numbers below were measured on **30 December 2026** with [`scripts/benchmark.mjs`](scripts/benchmark.mjs), in two sessions on the same machine:

- **Session 1**, with version 0.7.0: [`docs/benchmarks/2026-12-30-i5-8250U-chrome159.json`](docs/benchmarks/2026-12-30-i5-8250U-chrome159.json)
- **Session 2**, with the 3D face frame (current code): [`docs/benchmarks/2026-12-30-i5-8250U-chrome159-session2.json`](docs/benchmarks/2026-12-30-i5-8250U-chrome159-session2.json)

They describe one machine in one setup. They are not a guarantee for other hardware.

### Reference machine and protocol

| | |
| --- | --- |
| Machine | Laptop, Intel Core i5-8250U (4 cores / 8 threads, 1.6 GHz), 8 GB RAM, Windows 11, on mains power |
| Browser | Chrome 159.0.8154.113, visible window (not headless) |
| GPU used by Chrome | Intel UHD Graphics 620 (ANGLE / Direct3D 11) |
| App | Production build (`npm run build`), served locally; model files from the jsDelivr CDN |
| Camera | Chrome's virtual camera, 640×480 at 30 fps, streaming MediaPipe's test portrait (one still face, about 40 % of the image width) |
| Variants | **clean**: the still image; **noisy**: the same image with simulated sensor noise (Gaussian, σ = 3 levels out of 255, new noise on every frame) |
| Runs | 5 per variant and per session: 1 cold start (empty browser cache) + 4 page reloads (files cached). Each run measures 24 s in the Face Mesh tab, then 15 s in the 3D avatar tab, after 2 s of warm-up. |

What is measured, by the app's own meter ([`src/perf.js`](src/perf.js)):

- **Frame rate**: model results per second. The virtual camera delivers 30 fps, so it cannot go higher.
- **Inference latency**: duration of each `model.send()` call, including the drawing done when the result arrives.
- **Initialization**: time from creating the model to its first result. This includes downloading (cold start) or loading from cache, and compiling the model.

### Speed

Mean over the 5 runs (± standard deviation between runs; range of the per-run means in brackets):

| | Session | Face Mesh tab, clean | Face Mesh tab, noisy | 3D avatar tab, clean | 3D avatar tab, noisy |
| --- | --- | --- | --- | --- | --- |
| Frame rate | 1 | **28.2 ± 0.4 FPS** [27.6–28.8] | **25.3 ± 1.8 FPS** [21.7–26.8] | **29.8 ± 0.2 FPS** [29.3–29.9] | **28.3 ± 1.6 FPS** [25.3–29.9] |
| | 2 | **24.4 ± 0.9 FPS** [23.1–25.6] | **25.3 ± 0.4 FPS** [24.7–25.9] | **27.4 ± 0.8 FPS** [26.3–28.7] | **27.3 ± 0.8 FPS** [26.3–28.3] |
| Inference latency, mean | 1 | **19.9 ms** [19.4–20.6] | **26.7 ms** [23.6–36.2] | **12.7 ms** [12.2–13.5] | **18.1 ms** [13.2–25.1] |
| | 2 | **27.7 ms** [25.6–29.4] | **27.4 ms** [25.5–29.3] | **18.9 ms** [16.0–22.0] | **19.1 ms** [17.1–21.2] |
| Inference latency, median | 1 | 19.6 ms | 23.4 ms | – | – |
| | 2 | 24.1 ms | 24.0 ms | – | – |
| Inference latency, 95th percentile | 1 | 22.6 ms | 44.5 ms | 16.5 ms | 29.5 ms |
| | 2 | 47.5 ms | 46.2 ms | 34.2 ms | 32.9 ms |

| Initialization | Session | Clean | Noisy |
| --- | --- | --- | --- |
| Cold start (empty cache, files downloaded) | 1 | 6.85 s | 6.45 s |
| | 2 | 10.71 s | 7.29 s |
| Warm start (files cached), mean [range] | 1 | **0.87 s** [0.86–0.91] | **1.15 s** [0.92–1.38] |
| | 2 | **1.30 s** [1.25–1.42] | **1.00 s** [0.97–1.03] |
| 3D avatar tab (model restarted, files cached), mean [range] | 1 | 0.85 s [0.80–0.88] | 1.43 s [1.12–1.75] |
| | 2 | 1.18 s [1.00–1.33] | 0.96 s [0.91–0.99] |

Notes:

- **The two sessions differ noticeably on the same machine:** in the Face Mesh tab with the clean image, the frame rate went from 28.2 to 24.4 FPS, the mean latency from 19.9 to 27.7 ms, and its 95th percentile from 22.6 to 47.5 ms. The code that runs in the Face Mesh and 3D avatar tabs is the same in both sessions (only the rehabilitation calculation changed in between), so this shows how much the machine's state matters: heat, background activity, power management. A single session is not enough to compare two machines or two versions; differences of this size should not be read as an improvement or a regression.
- Across both sessions and both variants, the Face Mesh tab ran at **24–28 FPS** on average (worst run 21.7 FPS), with a mean inference latency of **20–28 ms**. Once the files were cached, the model was ready in about **1 s** (0.87–1.30 s on average).
- The cold start depends on the network speed, since it includes downloading the model files.
- The Face Mesh tab tracks up to 3 faces, and the 3D avatar tab only 1. This setting differs between the two tabs and is the likely reason for their latency difference, although we did not isolate it.
- In session 1, the noisy variant was slower and more variable than the clean one; in session 2, the two variants were close. So the effect of the simulated noise on speed is not clear from these measurements.

### Stability of the measurements on a still face

The recorded landmarks were converted to the face-aligned coordinates used by the rehabilitation module (unit: $d$, the distance between the outer eye corners). Session 2 uses the current 3D face frame; session 1 used the former 2D frame and is shown for comparison.

**Landmark jitter.** Standard deviation of each landmark's position over a run, then the median and 95th percentile over the 468 landmarks, averaged over the 5 runs:

| | Session 2 (3D), clean | Session 2 (3D), noisy | Session 1 (2D), clean | Session 1 (2D), noisy |
| --- | --- | --- | --- | --- |
| Median landmark jitter | **0.0014 $d$** (0.14 % of $d$) | **0.0016 $d$** (0.16 % of $d$) | 0.0018 $d$ | 0.0021 $d$ |
| 95th percentile | 0.0028 $d$ | 0.0030 $d$ | 0.0029 $d$ | 0.0037 $d$ |
| Largest landmark | 0.0035 $d$ | 0.0036 $d$ | 0.0036 $d$ | 0.0048 $d$ |

Using MediaPipe's depth estimate in the 3D frame did not increase the jitter on this still face.

**Repeated rehabilitation trials.** Each recording was cut into simulated sessions (3 s rest + 5 s "movement"), and the full rehabilitation calculation was applied. Since the face does not move, any amplitude measured here is noise. Session 2 gave 21 trials per exercise (11 clean + 10 noisy); session 1 gave 23:

| Exercise | Threshold $T$ | Largest noise amplitude, session 2 (3D) | Margin $T$ / noise, session 2 | Margin, session 1 (2D) | *Insufficient movement*, session 2 | Synkinesis flagged, session 2 |
| --- | --- | --- | --- | --- | --- | --- |
| Smile | 0.040 | 0.0053 | **7.5×** | 7.9× | 21 / 21 | 0 / 21 |
| Frown | 0.025 | 0.0022 | **11.6×** | 10.0× | 21 / 21 | 0 / 21 |
| Puff cheeks | 0.015 | 0.0024 | **6.1×** | 3.4× | 21 / 21 | 0 / 21 |

In session 2, the watched regions for synkinesis also stayed far below their limits: the largest eye closure was 3.2 % (limit 30 %), and the largest mouth corner displacement 0.0053 (limit 0.03).

On a motionless face, the noise stays well below every threshold, in both sessions. The app never produced a false symmetry index and never flagged synkinesis. Puff cheeks still has the smallest margin, but it went from 3.4× to 6.1× with the 3D frame.

### Head rotation (simulation)

Up to version 0.7.0, the rehabilitation measures used 2D image coordinates. Only the nose position was checked to reject head movements. To measure the effect, MediaPipe's canonical face (included as a test fixture) was rotated **without any facial movement**, projected into a 640×480 image, and passed to the rehabilitation calculation. The table shows the largest amplitude measured on either side, in eye-distance units, and the resulting index:

| Head rotation | Before: smile ($T$ 0.040) | Before: frown ($T$ 0.025) | Before: puff cheeks ($T$ 0.015) | Before: frame rejected | After (3D frame): all exercises | After: frame rejected |
| --- | --- | --- | --- | --- | --- | --- |
| Turn 3° | 0.006, insufficient | 0.006, insufficient | **0.041, index 0 %** | no | 0.000, insufficient | no |
| Turn 5° | 0.011, insufficient | 0.010, insufficient | **0.069, index 0 %** | no | 0.000, insufficient | no |
| Turn 10° | 0.025, insufficient | 0.020, insufficient | **0.139, index 0 %** | no | 0.000, insufficient | no |
| Turn 15° | **0.044, index 100 %** | **0.032, index 100 %** | **0.211, index 0 %** | no | 0.000, insufficient | no |
| Turn 20° | 0.070, index 100 % | 0.045, index 100 % | 0.287, index 0 % | yes | 0.000, insufficient | yes |
| Nod 10° | 0.034, insufficient | 0.018, insufficient | 0.000, insufficient | no | 0.000, insufficient | no |
| Nod 15° | **0.060, index 100 %** | **0.026, index 100 %** | 0.000, insufficient | no | 0.000, insufficient | yes |
| Nod 20° | 0.093, index 100 % | 0.034, index 100 % | 0.000, insufficient | no | 0.000, insufficient | yes |

Before the fix, turning the head by only 3° looked like a one-sided cheek puff at 2.7 times the threshold. Turning or nodding by 15° added the same fake amplitude to both sides, which pushes the index towards 100 % and can **hide** a real asymmetry. With the 3D frame, a rotation alone no longer produces any amplitude, and a real movement is measured the same way with the head straight or turned. Both cases are now checked by the automated tests ([`src/rehab/headPose.test.js`](src/rehab/headPose.test.js)).

**This simulation is idealized:** it has no perspective, and it uses the exact depth of the reference face. In real use, the 3D frame relies on MediaPipe's *estimated* depth $z$, which is noisier than $x$ and $y$. The zeros above therefore show that the method removes rotation, not that real measurements are free of rotation error.

### Limits of these measurements

- A **still image** is not a real person in front of a webcam. Real use adds real sensor noise, lighting changes and small involuntary movements. The jitter above is therefore a **lower bound**; the noisy variant only partly simulates real conditions.
- These tests measure **stability, not accuracy.** There is no ground truth here, so they say nothing about how closely the amplitudes match real facial movement.
- They cover **one machine** and **one browser**.
- The face in the benchmark never rotates, so the benchmark does not measure how well the 3D frame removes **real** head rotations. That was only checked in the idealized simulation above.
- The speed was measured in the Face Mesh and 3D avatar tabs, not during a rehabilitation session.

### Run the benchmark yourself

```bash
npm run build
npm run benchmark -- --chrome "<path to chrome.exe>" --image <portrait.jpg> --crop x,y,w,h --out results.json
```

The script opens a visible Chrome window: don't click or close it during the measurement, which takes about 10 minutes with the default settings (`--runs 5 --seconds 24 --avatar-seconds 15`). Any image with one face works. The results above used MediaPipe's test portrait (`portrait.jpg` from MediaPipe's test assets) cropped with `--crop 100,0,600,450`. For a quick live reading on your own webcam, turn on *Performance stats* in the Face Mesh tab.

## Troubleshooting

- **"Check camera permissions and reload."** The browser couldn't open the camera. Allow camera access for the site, and make sure no other app is using the camera.
- **"Face tracking failed."** The model couldn't load or run. This usually means the CDN couldn't be reached. Check your connection and reload the page.
- **"No face detected during the rest measurement."** Face the camera in good, even light, then start again.
- **"Keep your head still and facing the camera."** Your head rotated more than 15° since the rest measurement; those frames are ignored.
- **"Not enough valid measurements during the movement."** Too many frames were ignored, usually because the head moved. Keep still and try again.
- **"Insufficient movement" as a result.** Neither side moved past the exercise threshold. Make the movement wider and hold it during the 5 seconds.
- **"The history could not be saved on this device."** The browser blocks local storage (for example in a private window). Use a normal window to keep a history.
- **"3D rendering is not available in this browser."** WebGL is turned off or not supported. Turn on hardware acceleration in the browser settings, or try another browser.
- **The avatar stays on "Looking for your face…".** No face is detected: check the webcam preview next to the avatar, and face the camera in good light.

## Releases

A [GitHub Actions workflow](.github/workflows/release.yml) builds the app and publishes a new [release](https://github.com/adeutou/facemotion-lab/releases) every time something is merged into `main`. Each release includes the built app as a zip file. The version number is chosen from the commit messages:

| Commit message contains | Version bump |
| --- | --- |
| `BREAKING CHANGE` or `#major` | major (`1.2.3` → `2.0.0`) |
| a `feat:` prefix or `#minor` | minor (`1.2.3` → `1.3.0`) |
| anything else | patch (`1.2.3` → `1.2.4`) |

## Built with

- [React 18](https://react.dev/) (Create React App)
- [MediaPipe Face Mesh](https://www.npmjs.com/package/@mediapipe/face_mesh)
- [react-webcam](https://www.npmjs.com/package/react-webcam)
- [jsPDF](https://www.npmjs.com/package/jspdf) (PDF export, in the browser)
- [three.js](https://threejs.org/) (3D avatar)
- MediaPipe's canonical face model triangulation (Apache License 2.0), for the avatar mesh
