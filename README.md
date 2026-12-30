# Realtime MediaPipe Face Mesh

[![Release](https://img.shields.io/github/v/release/adeutou/realtime_mediapipe_facemesh)](https://github.com/adeutou/realtime_mediapipe_facemesh/releases/latest)
[![Release workflow](https://github.com/adeutou/realtime_mediapipe_facemesh/actions/workflows/release.yml/badge.svg)](https://github.com/adeutou/realtime_mediapipe_facemesh/actions/workflows/release.yml)

A React app that tracks **468 3D face landmarks** from your webcam in real time and draws the face mesh on top of the video. It can track up to **3 faces** at once and runs entirely in the browser.

![facemesh](https://user-images.githubusercontent.com/37555228/214351553-ce151b26-02d5-4f5f-bf5c-fc01aec93f3b.png)

## Features

- Real-time face landmark detection with [MediaPipe Face Mesh](https://github.com/google/mediapipe/blob/master/docs/solutions/face_mesh.md)
- Draws the full mesh plus the outlines of the eyes, lips and face oval on an HTML canvas
- Tracks several faces at the same time (up to 3)
- Runs in your browser: no frames are uploaded to a server
- Light on the CPU: it handles each new video frame only once, waits for the model before taking the next frame, and pauses while the tab is hidden

## How it works

1. [`react-webcam`](https://github.com/mozmorris/react-webcam) streams your camera at 640×480.
2. Each new video frame is passed to the MediaPipe Face Mesh model (WebAssembly). The model files are loaded from the jsDelivr CDN.
3. For each detected face, the model returns normalized landmark coordinates. These are scaled to the canvas size and drawn as connected lines.

The main code:

| File | Purpose |
| --- | --- |
| [`src/App.js`](src/App.js) | Sets up the webcam, the model and its options, and handles errors |
| [`src/tracking.js`](src/tracking.js) | `track()` runs the frame loop; `paint()` draws the landmarks on the canvas |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer
- A webcam
- An internet connection (the model files are downloaded from a CDN)

### Install and run

```bash
git clone https://github.com/adeutou/realtime_mediapipe_facemesh.git
cd realtime_mediapipe_facemesh
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000) and allow access to your camera.

> Browsers only allow camera access on `localhost` or over HTTPS. If you deploy the app, serve it over HTTPS.

### Production build

```bash
npm run build
```

The optimized app is written to `build/`. Serve it with any static file server, for example:

```bash
npx serve -s build
```

## Configuration

You can change these model options in [`src/App.js`](src/App.js):

| Option | Default | Description |
| --- | --- | --- |
| `maxNumFaces` | `3` | Maximum number of faces to track |
| `refineLandmarks` | `false` | Adds iris landmarks and finer detail around the eyes and lips (uses more CPU) |
| `minDetectionConfidence` | `0.5` | Minimum confidence for a face to be detected |
| `minTrackingConfidence` | `0.5` | Minimum confidence for landmarks to keep being tracked |

You can change the mesh colors and line widths in the `layers` array in the same file.

## Troubleshooting

- **"Check camera permissions and reload."** The browser couldn't open the camera. Allow camera access for the site, and make sure no other app is using the camera.
- **"Face tracking failed."** The model couldn't load or run. This usually means the CDN couldn't be reached. Check your connection and reload the page.

## Releases

A [GitHub Actions workflow](.github/workflows/release.yml) builds the app and publishes a new [release](https://github.com/adeutou/realtime_mediapipe_facemesh/releases) every time something is merged into `main`. Each release includes the built app as a zip file. The version number is chosen from the commit messages:

| Commit message contains | Version bump |
| --- | --- |
| `BREAKING CHANGE` or `#major` | major (`1.2.3` → `2.0.0`) |
| a `feat:` prefix or `#minor` | minor (`1.2.3` → `1.3.0`) |
| anything else | patch (`1.2.3` → `1.2.4`) |

## Built with

- [React 18](https://react.dev/) (Create React App)
- [MediaPipe Face Mesh](https://www.npmjs.com/package/@mediapipe/face_mesh)
- [react-webcam](https://www.npmjs.com/package/react-webcam)
