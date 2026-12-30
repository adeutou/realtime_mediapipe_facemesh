import { useCallback, useEffect, useRef, useState } from 'react';
import * as mesh from '@mediapipe/face_mesh';
import Webcam from 'react-webcam';
import useFaceTracking from '../useFaceTracking';
import {
  EXERCISES, exerciseById, faceFrame, snapshot, averageSnapshots,
  poseChanged, measure, symmetry, percentile,
} from './metrics';
import { loadHistory, addSession, removeSession, clearHistory, newId } from './history';
import { DISCLAIMER, formatDate, formatIndex, formatAmplitude, weakerText } from './format';
import ProgressChart from './ProgressChart';
import './Rehab.css';

const constraints = { width: 640, height: 480, facingMode: 'user' };
const options = {
  maxNumFaces: 1,
  layers: [[[...mesh.FACEMESH_FACE_OVAL, ...mesh.FACEMESH_LIPS,
    ...mesh.FACEMESH_LEFT_EYEBROW, ...mesh.FACEMESH_RIGHT_EYEBROW], '#C0C0C090', 2]],
};

const DURATION = { prepare: 3000, rest: 3000, move: 5000 };
const PHASE_TEXT = {
  prepare: 'Placez votre visage face à la caméra, détendu.',
  rest: 'Restez immobile, visage détendu : mesure au repos.',
};
const MIN_FRAMES = 5;
const NOT_STORED = "L'historique n'a pas pu être enregistré sur cet appareil (stockage indisponible).";

function SideBars({ left, right, exercise }) {
  const max = Math.max(left, right, exercise.threshold * 3);
  return (
    <div className="bars">
      {[['Gauche', left], ['Droite', right]].map(([label, value]) => (
        <div className="bar" key={label}>
          <span>{label}</span>
          <div className="track"><div className="fill" style={{ width: `${(100 * value) / max}%` }} /></div>
          <span className="value">{formatAmplitude(value)}</span>
        </div>
      ))}
    </div>
  );
}

function ResultText({ result }) {
  if (result.status === 'insufficient') {
    return (
      <p className="score insufficient">
        Mouvement insuffisant
        <small>Les deux côtés ont trop peu bougé par rapport au repos pour calculer un indice fiable.</small>
      </p>
    );
  }
  return (
    <p className="score">
      {result.index} %<small>{weakerText(result) || 'Mouvement symétrique'}</small>
    </p>
  );
}

export default function Rehab() {
  const webcam = useRef(null);
  const overlay = useRef(null);
  const session = useRef(null);
  const [exerciseId, setExerciseId] = useState(EXERCISES[0].id);
  const [phase, setPhase] = useState('idle');
  const [remaining, setRemaining] = useState(0);
  const [live, setLive] = useState(null);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState(loadHistory);
  const exercise = exerciseById(exerciseId);

  const onFaces = useCallback((faces, video) => {
    const s = session.current;
    if (!s || !faces[0]) return;
    const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3;
    const frame = faceFrame(faces[0], aspect);
    if (s.phase === 'rest') s.restFrames.push(snapshot(frame));
    if (s.phase !== 'move') return;
    if (poseChanged(s.rest, frame)) {
      setLive(current => ({ ...current, warning: true }));
      return;
    }
    const m = measure(s.exercise, s.rest, frame);
    s.samples.push(m);
    s.smooth = s.smooth
      ? { left: s.smooth.left * 0.7 + m.left * 0.3, right: s.smooth.right * 0.7 + m.right * 0.3 }
      : m;
    setLive({ ...s.smooth, ...symmetry(s.exercise, s.smooth), warning: false });
  }, []);

  const [error, setError] = useFaceTracking(webcam, overlay, { ...options, onFaces });

  const stop = useCallback(text => {
    session.current = null;
    setPhase('idle');
    setLive(null);
    setMessage(text || '');
  }, []);

  const start = () => {
    session.current = { exercise, phase: 'prepare', start: performance.now(), restFrames: [], samples: [] };
    setResult(null);
    setLive(null);
    setMessage('');
    setPhase('prepare');
  };

  useEffect(() => {
    if (!['prepare', 'rest', 'move'].includes(phase)) return;
    const timer = setInterval(() => {
      const s = session.current;
      if (!s) return;
      const elapsed = performance.now() - s.start;
      setRemaining(Math.max(1, Math.ceil((DURATION[s.phase] - elapsed) / 1000)));
      if (elapsed < DURATION[s.phase]) return;

      if (s.phase === 'prepare') {
        Object.assign(s, { phase: 'rest', start: performance.now() });
        setPhase('rest');
      } else if (s.phase === 'rest') {
        if (s.restFrames.length < MIN_FRAMES) {
          stop('Visage non détecté pendant la mesure au repos. Placez-vous face à la caméra, avec un bon éclairage, puis recommencez.');
          return;
        }
        Object.assign(s, { phase: 'move', start: performance.now(), rest: averageSnapshots(s.restFrames) });
        setPhase('move');
      } else {
        if (s.samples.length < MIN_FRAMES) {
          stop('Pas assez de mesures valides pendant le mouvement. Gardez la tête immobile et face à la caméra, puis recommencez.');
          return;
        }
        // Use a high percentile rather than the maximum to ignore isolated tracking spikes.
        const left = percentile(s.samples.map(m => m.left), 0.9);
        const right = percentile(s.samples.map(m => m.right), 0.9);
        session.current = null;
        setResult({
          id: newId(), date: new Date().toISOString(), exercise: s.exercise.id,
          left, right, ...symmetry(s.exercise, { left, right }),
        });
        setLive(null);
        setPhase('result');
      }
    }, 100);
    return () => clearInterval(timer);
  }, [phase, stop]);

  const update = ({ list, saved }) => {
    setHistory(list);
    setMessage(saved ? '' : NOT_STORED);
  };

  const saveResult = () => {
    update(addSession(history, result));
    setResult(null);
    setPhase('idle');
  };

  const deleteOne = s => {
    if (window.confirm(`Supprimer la séance « ${exerciseById(s.exercise).label} » du ${formatDate(s.date)} ?`)) {
      update(removeSession(history, s.id));
    }
  };

  const deleteAll = () => {
    if (window.confirm("Supprimer tout l'historique ? Cette action est définitive.")) update(clearHistory());
  };

  const exportSessions = async (sessions, filename) => {
    try {
      const { exportPdf } = await import('./pdf');
      await exportPdf(sessions, filename);
    } catch (cause) {
      console.error(cause);
      setMessage("L'export PDF a échoué.");
    }
  };

  const running = ['prepare', 'rest', 'move'].includes(phase);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <section className="rehab" aria-labelledby="rehab-title">
      <header>
        <h1 id="rehab-title">Rééducation faciale</h1>
        <p className="disclaimer">{DISCLAIMER}</p>
      </header>

      <div className="workspace">
        {error ? <p role="alert">{error}</p> : (
          <div className="preview mirrored">
            <Webcam ref={webcam} audio={false} mirrored videoConstraints={constraints}
              onUserMediaError={() => setError('Vérifiez les autorisations de la caméra puis rechargez la page.')} />
            <canvas ref={overlay} width="640" height="480" aria-hidden="true" />
          </div>
        )}

        <div className="panel">
          <fieldset disabled={running}>
            <legend>Exercice</legend>
            {EXERCISES.map(e => (
              <label key={e.id}>
                <input type="radio" name="exercise" value={e.id} checked={e.id === exerciseId}
                  onChange={() => { setExerciseId(e.id); setResult(null); setPhase('idle'); }} />
                {e.label}
              </label>
            ))}
          </fieldset>

          {exercise.kind === 'widening' && (
            <p className="note">
              Pour les joues, seul l'élargissement visible du contour du visage est mesuré : la mesure reste indicative.
            </p>
          )}

          <div className="status" aria-live="polite">
            {phase === 'idle' && <p>{exercise.instruction} Une mesure au repos est faite avant le mouvement.</p>}
            {(phase === 'prepare' || phase === 'rest') && <p><strong>{remaining} s</strong> {PHASE_TEXT[phase]}</p>}
            {phase === 'move' && <p><strong>{remaining} s</strong> {exercise.instruction}</p>}
            {phase === 'result' && result && <ResultText result={result} />}
            {message && <p className="message" role="alert">{message}</p>}
          </div>

          {phase === 'move' && live && (
            <div className="live">
              {live.warning
                ? <p className="message">Gardez la tête immobile et face à la caméra.</p>
                : <p>Indice en direct : <strong>{live.status === 'ok' ? `${live.index} %` : 'mouvement insuffisant'}</strong></p>}
              <SideBars left={live.left || 0} right={live.right || 0} exercise={exercise} />
            </div>
          )}
          {phase === 'result' && result && <SideBars left={result.left} right={result.right} exercise={exercise} />}

          <div className="actions">
            {running && <button type="button" onClick={() => stop()}>Annuler</button>}
            {!running && phase !== 'result' && <button type="button" className="primary" onClick={start} disabled={!!error}>Commencer</button>}
            {phase === 'result' && (
              <>
                <button type="button" className="primary" onClick={saveResult}>Enregistrer</button>
                <button type="button" onClick={start}>Recommencer</button>
              </>
            )}
          </div>
          <p className="note">
            Amplitude : déplacement de chaque côté par rapport à sa position au repos, en % de la distance entre les coins externes des yeux.
          </p>
        </div>
      </div>

      <section className="history" aria-labelledby="history-title">
        <div className="history-head">
          <h2 id="history-title">Historique</h2>
          {history.length > 0 && (
            <div className="actions">
              <button type="button" onClick={() => exportSessions(history, `reeducation-faciale-${today}.pdf`)}>
                Exporter tout en PDF
              </button>
              <button type="button" className="danger" onClick={deleteAll}>Tout supprimer</button>
            </div>
          )}
        </div>
        {history.length === 0 && <p>Aucune séance enregistrée pour le moment.</p>}

        {EXERCISES.map(e => {
          const sessions = history.filter(s => s.exercise === e.id).sort((a, b) => a.date.localeCompare(b.date));
          if (!sessions.length) return null;
          const scored = sessions.filter(s => s.status === 'ok');
          const skipped = sessions.length - scored.length;
          return (
            <article key={e.id} className="exercise-history">
              <h3>{e.label}</h3>
              {scored.length > 0 && <ProgressChart sessions={scored} label={e.label} />}
              {skipped > 0 && (
                <p className="note">
                  {skipped} séance{skipped > 1 ? 's' : ''} « mouvement insuffisant » non représentée{skipped > 1 ? 's' : ''} sur le graphique.
                </p>
              )}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Date</th><th>Indice</th><th>Ampl. gauche</th><th>Ampl. droite</th><th>Remarque</th><th><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {[...sessions].reverse().map(s => (
                      <tr key={s.id}>
                        <td>{formatDate(s.date)}</td>
                        <td>{formatIndex(s)}</td>
                        <td>{formatAmplitude(s.left)}</td>
                        <td>{formatAmplitude(s.right)}</td>
                        <td>{weakerText(s)}</td>
                        <td className="row-actions">
                          <button type="button" onClick={() => exportSessions([s], `seance-${e.id}-${s.date.slice(0, 10)}.pdf`)}>PDF</button>
                          <button type="button" className="danger" onClick={() => deleteOne(s)}>Supprimer</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          );
        })}
      </section>
    </section>
  );
}
