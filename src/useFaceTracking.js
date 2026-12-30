import { useEffect, useRef, useState } from 'react';
import * as mesh from '@mediapipe/face_mesh';
import { track, paint } from './tracking';
import { perf } from './perf';

/**
 * Runs MediaPipe Face Mesh on the webcam video and paints `layers` on the
 * overlay canvas. `onFaces` (optional) receives the landmarks of every frame
 * and can draw more on the canvas. `layers` and `onFaces` can change at any
 * time without restarting the model. Returns [error, setError].
 */
export default function useFaceTracking(webcam, overlay, { layers, maxNumFaces, onFaces }) {
  const [error, setError] = useState('');
  const callback = useRef(onFaces);
  callback.current = onFaces;
  const currentLayers = useRef(layers);
  currentLayers.current = layers;

  useEffect(() => {
    if (error) return;
    const video = webcam.current.video;
    const ctx = overlay.current.getContext('2d');
    const model = new mesh.FaceMesh({
      locateFile: file => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/${file}`,
    });
    perf.start();
    model.setOptions({
      maxNumFaces,
      refineLandmarks: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    return track(video, model,
      result => {
        const faces = result.multiFaceLandmarks || [];
        perf.result(faces);
        paint(ctx, faces, currentLayers.current);
        if (callback.current) callback.current(faces, video, ctx);
      },
      cause => {
        console.error(cause);
        setError('Face tracking failed. Check your connection and reload.');
      },
      perf.inference);
  }, [error, maxNumFaces, webcam, overlay]);

  return [error, setError];
}
