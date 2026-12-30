import { useEffect, useRef, useState } from 'react';
import * as mesh from '@mediapipe/face_mesh';
import { track, paint } from './tracking';

/**
 * Runs MediaPipe Face Mesh on the webcam video and paints `layers` on the
 * overlay canvas. `onFaces` (optional) receives the landmarks of every frame.
 * Returns [error, setError].
 */
export default function useFaceTracking(webcam, overlay, { layers, maxNumFaces, onFaces }) {
  const [error, setError] = useState('');
  const callback = useRef(onFaces);
  callback.current = onFaces;

  useEffect(() => {
    if (error) return;
    const video = webcam.current.video;
    const ctx = overlay.current.getContext('2d');
    const model = new mesh.FaceMesh({
      locateFile: file => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/${file}`,
    });
    model.setOptions({
      maxNumFaces,
      refineLandmarks: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    return track(video, model,
      result => {
        const faces = result.multiFaceLandmarks || [];
        paint(ctx, faces, layers);
        if (callback.current) callback.current(faces, video);
      },
      cause => {
        console.error(cause);
        setError('Face tracking failed. Check your connection and reload.');
      });
  }, [error, layers, maxNumFaces, webcam, overlay]);

  return [error, setError];
}
