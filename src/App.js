import { useRef, useState } from 'react';
import * as mesh from '@mediapipe/face_mesh';
import Webcam from 'react-webcam';
import useFaceTracking from './useFaceTracking';
import Rehab from './rehab/Rehab';
import './App.css';

const constraints = { width: 640, height: 480, facingMode: 'user' };
const layers = [
  [mesh.FACEMESH_TESSELATION, '#C0C0C070', 0.5],
  [[...mesh.FACEMESH_RIGHT_EYE, ...mesh.FACEMESH_LEFT_EYE,
    ...mesh.FACEMESH_FACE_OVAL, ...mesh.FACEMESH_LIPS], '#C0C0C070', 4],
];
const options = { layers, maxNumFaces: 3 };

function MeshView() {
  const webcam = useRef(null);
  const overlay = useRef(null);
  const [error, setError] = useFaceTracking(webcam, overlay, options);

  return error ? <p role="alert">{error}</p> : (
    <div className="preview">
      <Webcam ref={webcam} audio={false} videoConstraints={constraints}
        onUserMediaError={() => setError('Check camera permissions and reload.')} />
      <canvas ref={overlay} width="640" height="480" aria-hidden="true" />
    </div>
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
          Rééducation faciale
        </button>
      </nav>
      {view === 'mesh' ? <MeshView /> : <Rehab />}
    </main>
  );
}
