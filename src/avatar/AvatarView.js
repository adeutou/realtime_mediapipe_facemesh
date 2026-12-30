import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import Webcam from 'react-webcam';
import useFaceTracking from '../useFaceTracking';
import { paintPoints } from '../tracking';
import { REGIONS, TRIANGLES } from './faceModel';
import { avatarPositions, smoothTowards, triangleIndices } from './pose';
import './Avatar.css';

const constraints = { width: 640, height: 480, facingMode: 'user' };
const LANDMARKS = 468;
// The avatar behaves like a mirror, as the mirrored webcam preview does.
const MIRROR = true;
// Share of the way the avatar moves towards the new pose on each frame (1 = no smoothing).
const SMOOTHING = 0.6;
const COLORS = { skin: '#d8a48f', lips: '#b5535c', mouth: '#3a1f24', eyes: '#1f2633' };
const PREVIEW_POINTS = { color: 'rgba(127, 227, 255, 0.8)', radius: 1.4 };
const options = { layers: [], maxNumFaces: 1 };

function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 100);
  camera.position.set(0, 0, 7);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(2, 3, 5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5);
  fill.position.set(-3, -1, 2);
  scene.add(fill);

  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(LANDMARKS * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  const index = [];
  REGIONS.forEach((region, material) => {
    const triangles = triangleIndices(TRIANGLES[region], MIRROR);
    geometry.addGroup(index.length, triangles.length, material);
    index.push(...triangles);
  });
  geometry.setIndex(index);

  const materials = REGIONS.map(region => new THREE.MeshStandardMaterial({
    color: COLORS[region], roughness: region === 'eyes' ? 0.25 : 0.65, metalness: 0, side: THREE.DoubleSide,
  }));
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.visible = false;
  scene.add(mesh);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 3;
  controls.maxDistance = 15;
  controls.saveState();

  const render = () => renderer.render(scene, camera);
  controls.addEventListener('change', render);

  const resize = () => {
    const width = container.clientWidth, height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  };
  resize();
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
  if (observer) observer.observe(container);

  return {
    geometry, positions, mesh, controls, render, target: null, smoothed: null,
    dispose() {
      if (observer) observer.disconnect();
      controls.dispose();
      geometry.dispose();
      materials.forEach(m => m.dispose());
      renderer.dispose();
      container.removeChild(renderer.domElement);
    },
  };
}

export default function AvatarView() {
  const webcam = useRef(null);
  const overlay = useRef(null);
  const stage = useRef(null);
  const three = useRef(null);
  const [follow, setFollow] = useState(true);
  const followRef = useRef(follow);
  followRef.current = follow;
  const [faceVisible, setFaceVisible] = useState(false);
  const [webglError, setWebglError] = useState('');

  useEffect(() => {
    try {
      three.current = createScene(stage.current);
    } catch (cause) {
      console.error(cause);
      setWebglError('3D rendering is not available in this browser (WebGL is disabled or not supported).');
      return undefined;
    }
    return () => {
      three.current.dispose();
      three.current = null;
    };
  }, []);

  const onFaces = useCallback((faces, video, ctx) => {
    paintPoints(ctx, faces, PREVIEW_POINTS);
    const t = three.current;
    if (!t) return;
    const face = faces[0];
    setFaceVisible(!!face);
    if (!face || face.length < LANDMARKS) return;

    const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3;
    t.target = avatarPositions(face.slice(0, LANDMARKS), aspect, { follow: followRef.current, mirror: MIRROR }, t.target);
    t.smoothed = t.smoothed ? smoothTowards(t.smoothed, t.target, SMOOTHING) : Float32Array.from(t.target);
    t.positions.array.set(t.smoothed);
    t.positions.needsUpdate = true;
    t.geometry.computeVertexNormals();
    t.geometry.computeBoundingSphere();
    t.mesh.visible = true;
    t.render();
  }, []);

  const [error, setError] = useFaceTracking(webcam, overlay, { ...options, onFaces });

  return (
    <section className="avatar" aria-labelledby="avatar-title">
      <h1 id="avatar-title">3D avatar</h1>
      <p className="avatar-intro">
        The avatar reproduces your facial expressions and head movements in real time, like a mirror.
        Drag to turn around it and scroll to zoom.
      </p>

      <div className="avatar-layout">
        <div className="avatar-stage" ref={stage}>
          {webglError && <p role="alert" className="avatar-message">{webglError}</p>}
          {!webglError && !faceVisible && <p className="avatar-message">Looking for your face…</p>}
        </div>

        <div className="avatar-side">
          {error ? <p role="alert">{error}</p> : (
            <div className="preview mirrored avatar-preview">
              <Webcam ref={webcam} audio={false} mirrored videoConstraints={constraints}
                onUserMediaError={() => setError('Check camera permissions and reload.')} />
              <canvas ref={overlay} width="640" height="480" aria-hidden="true" />
            </div>
          )}
          <label className="toggle">
            <input type="checkbox" checked={follow} onChange={event => setFollow(event.target.checked)} />
            Follow head movements
          </label>
          <p className="note">
            {follow
              ? 'The avatar turns and tilts with your head.'
              : 'Head rotation is removed: the avatar keeps facing forward and only shows your expressions.'}
          </p>
          <div className="actions">
            <button type="button" onClick={() => {
              const t = three.current;
              if (t) { t.controls.reset(); t.render(); }
            }}>Reset view</button>
          </div>
          <p className="note">Everything runs in your browser: the video is never sent to a server.</p>
        </div>
      </div>
    </section>
  );
}
