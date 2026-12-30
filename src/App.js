import { useRef, useEffect, useState } from 'react';
import * as mesh from '@mediapipe/face_mesh';
import Webcam from 'react-webcam';
import { track, paint } from './tracking';
import './App.css';

const constraints = { width: 640, height: 480, facingMode: 'user' };
const layers = [
  [mesh.FACEMESH_TESSELATION, '#C0C0C070', 0.5],
  [[...mesh.FACEMESH_RIGHT_EYE, ...mesh.FACEMESH_LEFT_EYE,
    ...mesh.FACEMESH_FACE_OVAL, ...mesh.FACEMESH_LIPS], '#C0C0C070', 4],
];

export default function App() {
  const webcam = useRef(null);
  const overlay = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (error) return;
    const video = webcam.current.video;
    const ctx = overlay.current.getContext('2d');
    const model = new mesh.FaceMesh({
      locateFile: file => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/${file}`,
    });
    model.setOptions({
      maxNumFaces: 3,
      refineLandmarks: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    return track(video, model,
      result => paint(ctx, result.multiFaceLandmarks || [], layers),
      cause => {
        console.error(cause);
        setError('Face tracking failed. Check your connection and reload.');
      });
  }, [error]);

  return (
    <main className="App">
      {error ? <p role="alert">{error}</p> : (
        <div className="preview">
          <Webcam ref={webcam} audio={false} videoConstraints={constraints}
            onUserMediaError={() => setError('Check camera permissions and reload.')} />
          <canvas ref={overlay} width="640" height="480" aria-hidden="true" />
        </div>
      )}
    </main>
  );
}
