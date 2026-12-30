import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import * as mesh from '@mediapipe/face_mesh';
import Webcam from 'react-webcam';
import useFaceTracking from './useFaceTracking';
import { paintPoints } from './tracking';
import { perf } from './perf';
import Rehab from './rehab/Rehab';
import './App.css';

// three.js is only downloaded when the avatar tab is opened.
const AvatarView = lazy(() => import('./avatar/AvatarView'));

const constraints = { width: 640, height: 480, facingMode: 'user' };
const layers = [
  [mesh.FACEMESH_TESSELATION, '#C0C0C070', 0.5],
  [[...mesh.FACEMESH_RIGHT_EYE, ...mesh.FACEMESH_LEFT_EYE,
    ...mesh.FACEMESH_FACE_OVAL, ...mesh.FACEMESH_LIPS], '#C0C0C070', 4],
];
const POINTS = { color: '#7FE3FF', radius: 1.6 };

function PerfStats() {
  const [stats, setStats] = useState(perf.recent());
  useEffect(() => {
    const timer = setInterval(() => setStats(perf.recent()), 500);
    return () => clearInterval(timer);
  }, []);
  const { fps, latency, initMs } = stats;
  return (
    <p className="perf-stats" aria-live="off">
      <span>{fps ? `${fps.toFixed(1)} FPS` : '- FPS'}</span>
      <span>Inference {latency ? `${latency.mean.toFixed(1)} ms (p95 ${latency.p95.toFixed(1)} ms)` : '-'}</span>
      <span>Model ready in {initMs === null ? '-' : `${(initMs / 1000).toFixed(2)} s`}</span>
    </p>
  );
}

function MeshView() {
  const webcam = useRef(null);
  const overlay = useRef(null);
  const [showMesh, setShowMesh] = useState(true);
  const [showPoints, setShowPoints] = useState(true);
  const [showPerf, setShowPerf] = useState(false);
  const [error, setError] = useFaceTracking(webcam, overlay, {
    layers: showMesh ? layers : [],
    maxNumFaces: 3,
    onFaces: showPoints ? (faces, video, ctx) => paintPoints(ctx, faces, POINTS) : null,
  });

  return error ? <p role="alert">{error}</p> : (
    <>
      <div className="preview">
        <Webcam ref={webcam} audio={false} videoConstraints={constraints}
          onUserMediaError={() => setError('Check camera permissions and reload.')} />
        <canvas ref={overlay} width="640" height="480" aria-hidden="true" />
      </div>
      <fieldset className="display-options">
        <legend>Display</legend>
        <label>
          <input type="checkbox" checked={showMesh} onChange={event => setShowMesh(event.target.checked)} />
          Mesh lines
        </label>
        <label>
          <input type="checkbox" checked={showPoints} onChange={event => setShowPoints(event.target.checked)} />
          Landmark points (468)
        </label>
        <label>
          <input type="checkbox" checked={showPerf} onChange={event => setShowPerf(event.target.checked)} />
          Performance stats
        </label>
      </fieldset>
      {showPerf && <PerfStats />}
    </>
  );
}

export default function App() {
  const [view, setView] = useState('mesh');
  return (
    <main className="App">
      <nav className="tabs" aria-label="Mode">
        <button type="button" aria-pressed={view === 'mesh'} onClick={() => setView('mesh')}>
          Face Mesh
        </button>
        <button type="button" aria-pressed={view === 'rehab'} onClick={() => setView('rehab')}>
          Facial rehab
        </button>
        <button type="button" aria-pressed={view === 'avatar'} onClick={() => setView('avatar')}>
          3D avatar
        </button>
      </nav>
      {view === 'mesh' && <MeshView />}
      {view === 'rehab' && <Rehab />}
      {view === 'avatar' && (
        <Suspense fallback={<p>Loading the 3D avatar…</p>}>
          <AvatarView />
        </Suspense>
      )}
    </main>
  );
}
