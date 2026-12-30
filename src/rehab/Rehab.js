import { useCallback, useEffect, useRef, useState } from 'react';
import * as mesh from '@mediapipe/face_mesh';
import Webcam from 'react-webcam';
import useFaceTracking from '../useFaceTracking';
import { paintPoints } from '../tracking';
import {
  EXERCISES, exerciseById, faceFrame, snapshot, averageSnapshots,
  poseChanged, measure, symmetry, percentile,
} from './metrics';
import { displacements, asymmetryMap, paintAsymmetry, DEFICIT_LEVELS } from './asymmetry';
import { MIRROR_PAIRS } from './mirrorPairs';
import { loadHistory, saveHistory, addSession, removeSession, removeProfileSessions, newId } from './history';
import {
  loadProfiles, saveProfiles, ensureProfiles, createProfile, renameProfile, selectProfile,
  deleteProfile, activeProfile, sessionsOf, fileSlug,
} from './profiles';
import ProfileBar from './ProfileBar';
import { WATCHED, watchedMovement, assessSynkinesis } from './synkinesis';
import {
  DISCLAIMER, SYNKINESIS_NOTE, formatDate, formatIndex, formatAmplitude, weakerText,
  synkinesisShort, synkinesisDetail,
} from './format';
import Compare from './Compare';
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
  prepare: 'Face the camera and relax your face.',
  rest: 'Stay still with a relaxed face: measuring your rest position.',
};
const MIN_FRAMES = 5;
const ALL_POINTS = { color: 'rgba(127, 227, 255, 0.7)', radius: 1.4 };
const MEASURED_POINTS = { color: '#ffffff', radius: 3 };
const SYNKINESIS_POINTS = { color: '#c49bff', radius: 4.5 };
const NOT_STORED = 'The history could not be saved on this device (storage unavailable).';

/** Loads the profiles and the history, and gives old sessions to the first profile. */
function loadStore() {
  const { state, history, changed, historyChanged } = ensureProfiles(loadProfiles(), loadHistory());
  if (changed) saveProfiles(state);
  if (historyChanged) saveHistory(history);
  return { profiles: state, history };
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const PdfIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
    <text x="12" y="17.5" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="sans-serif"
      fill="currentColor" stroke="none">PDF</text>
  </svg>
);

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16" />
    <path d="M9 7V4h6v3" />
    <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

function IconButton({ label, className = '', onClick, children }) {
  return (
    <button type="button" className={`icon-button ${className}`} aria-label={label}
      data-tooltip={label} onClick={onClick}>
      {children}
    </button>
  );
}

function SideBars({ left, right, exercise }) {
  const max = Math.max(left, right, exercise.threshold * 3);
  return (
    <div className="bars">
      {[['Left', left], ['Right', right]].map(([label, value]) => (
        <div className="bar" key={label}>
          <span>{label}</span>
          <div className="track"><div className="fill" style={{ width: `${(100 * value) / max}%` }} /></div>
          <span className="value">{formatAmplitude(value)}</span>
        </div>
      ))}
    </div>
  );
}

function AsymmetryLegend() {
  return (
    <div className="legend" aria-label="Asymmetry colours">
      <p className="note">Coloured dots mark the points that move less than their mirror point on the other side.</p>
      <ul>
        {[...DEFICIT_LEVELS].reverse().map(level => (
          <li key={level.min}><span className="swatch" style={{ background: level.color }} />{level.label}</li>
        ))}
      </ul>
    </div>
  );
}

function SynkinesisAlert({ session }) {
  const detail = synkinesisDetail(session);
  if (!detail) return <p className="note">No associated movement detected.</p>;
  return (
    <div className="synkinesis-alert" role="status">
      <strong>Possible associated movement</strong>
      <span>{detail}</span>
      <small>This is not a diagnosis. Mention it to your physiotherapist.</small>
    </div>
  );
}

function ResultText({ result }) {
  if (result.status === 'insufficient') {
    return (
      <p className="score insufficient">
        Insufficient movement
        <small>Neither side moved far enough from rest to compute a reliable index.</small>
      </p>
    );
  }
  return (
    <p className="score">
      {result.index} %<small>{weakerText(result) || 'Symmetric movement'}</small>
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
  const [store] = useState(loadStore);
  const [history, setHistory] = useState(store.history);
  const [profiles, setProfiles] = useState(store.profiles);
  const profile = activeProfile(profiles);
  const sessions = sessionsOf(history, profile.id);
  const counts = {};
  for (const s of history) counts[s.profileId] = (counts[s.profileId] || 0) + 1;
  const [showColors, setShowColors] = useState(true);
  const colors = useRef(showColors);
  colors.current = showColors;
  const [showPoints, setShowPoints] = useState(true);
  const points = useRef(showPoints);
  points.current = showPoints;
  const exercise = exerciseById(exerciseId);
  const currentExercise = useRef(exercise);
  currentExercise.current = exercise;

  const onFaces = useCallback((faces, video, ctx) => {
    if (points.current && faces[0]) {
      const { left, right } = currentExercise.current;
      paintPoints(ctx, faces, ALL_POINTS);
      paintPoints(ctx, faces, { ...MEASURED_POINTS, indices: [...left, ...right] });
    }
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

    // Involuntary movement of the watched region (eyes or mouth corners).
    const region = WATCHED[s.exercise.id];
    const w = watchedMovement(region, s.rest, frame);
    s.watch.push(w);
    s.watchSmooth = s.watchSmooth
      ? { left: s.watchSmooth.left * 0.7 + w.left * 0.3, right: s.watchSmooth.right * 0.7 + w.right * 0.3 }
      : w;
    const synkinesis = assessSynkinesis(region, s.watchSmooth);
    if (synkinesis.side) {
      paintPoints(ctx, faces, { ...SYNKINESIS_POINTS, indices: region.outline[synkinesis.side] });
    }

    // Per-landmark displacement, smoothed over time so the colours don't flicker.
    const moved = displacements(s.rest, snapshot(frame));
    s.moved = s.moved ? s.moved.map((value, i) => value * 0.7 + moved[i] * 0.3) : moved;
    if (colors.current) {
      paintAsymmetry(ctx, faces[0],
        asymmetryMap(s.pairs, s.moved, s.exercise.threshold / 2));
    }

    s.smooth = s.smooth
      ? { left: s.smooth.left * 0.7 + m.left * 0.3, right: s.smooth.right * 0.7 + m.right * 0.3 }
      : m;
    setLive({ ...s.smooth, ...symmetry(s.exercise, s.smooth), synkinesis, warning: false });
  }, []);

  const [error, setError] = useFaceTracking(webcam, overlay, { ...options, onFaces });

  const stop = useCallback(text => {
    session.current = null;
    setPhase('idle');
    setLive(null);
    setMessage(text || '');
  }, []);

  const start = () => {
    session.current = {
      exercise, profileId: profile.id, phase: 'prepare', start: performance.now(), restFrames: [], samples: [], watch: [],
    };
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
          stop('No face detected during the rest measurement. Face the camera in good light, then try again.');
          return;
        }
        const rest = averageSnapshots(s.restFrames);
        Object.assign(s, { phase: 'move', start: performance.now(), rest, pairs: MIRROR_PAIRS });
        setPhase('move');
      } else {
        if (s.samples.length < MIN_FRAMES) {
          stop('Not enough valid measurements during the movement. Keep your head still and facing the camera, then try again.');
          return;
        }
        // Use a high percentile rather than the maximum to ignore isolated tracking spikes.
        const left = percentile(s.samples.map(m => m.left), 0.9);
        const right = percentile(s.samples.map(m => m.right), 0.9);
        const synkinesis = assessSynkinesis(WATCHED[s.exercise.id], {
          left: percentile(s.watch.map(w => w.left), 0.9),
          right: percentile(s.watch.map(w => w.right), 0.9),
        });
        session.current = null;
        setResult({
          id: newId(), profileId: s.profileId, date: new Date().toISOString(), exercise: s.exercise.id,
          left, right, ...symmetry(s.exercise, { left, right }), synkinesis,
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
    if (window.confirm(`Delete the "${exerciseById(s.exercise).label}" session from ${formatDate(s.date)}?`)) {
      update(removeSession(history, s.id));
    }
  };

  const deleteAll = () => {
    if (window.confirm(`Delete all the sessions of "${profile.name}"? This cannot be undone.`)) {
      update(removeProfileSessions(history, profile.id));
    }
  };

  const updateProfiles = next => {
    setProfiles(next);
    if (!saveProfiles(next)) setMessage(NOT_STORED);
  };
  const leaveResult = () => { setResult(null); setPhase('idle'); setMessage(''); };

  const switchProfile = id => { leaveResult(); updateProfiles(selectProfile(profiles, id)); };
  const addProfile = name => { leaveResult(); updateProfiles(createProfile(profiles, name)); };
  const renameActive = name => updateProfiles(renameProfile(profiles, profile.id, name));
  const deleteActive = () => {
    const count = counts[profile.id] || 0;
    const what = count ? ` and its ${plural(count, 'session')}` : '';
    if (!window.confirm(`Delete the profile "${profile.name}"${what}? This cannot be undone.`)) return;
    const next = deleteProfile(profiles, history, profile.id);
    leaveResult();
    update({ list: next.history, saved: saveHistory(next.history) });
    updateProfiles(next.state);
  };

  const exportSessions = async (list, filename) => {
    try {
      const { exportPdf } = await import('./pdf');
      await exportPdf(list, filename, profile.name);
    } catch (cause) {
      console.error(cause);
      setMessage('The PDF export failed.');
    }
  };

  const exportComparison = async c => {
    try {
      const { exportComparisonPdf } = await import('./pdf');
      await exportComparisonPdf(c,
        `comparison-${slug}-${c.a.exercise}-${c.a.date.slice(0, 10)}-${c.b.date.slice(0, 10)}.pdf`, profile.name);
    } catch (cause) {
      console.error(cause);
      setMessage('The PDF export failed.');
    }
  };

  const running = ['prepare', 'rest', 'move'].includes(phase);
  const today = new Date().toISOString().slice(0, 10);
  const slug = fileSlug(profile.name);

  return (
    <section className="rehab" aria-labelledby="rehab-title">
      <header>
        <h1 id="rehab-title">Facial rehabilitation</h1>
        <p className="disclaimer">{DISCLAIMER}</p>
      </header>

      <ProfileBar state={profiles} counts={counts} disabled={running || phase === 'result'}
        onSelect={switchProfile} onCreate={addProfile} onRename={renameActive} onDelete={deleteActive} />

      <div className="workspace">
        {error ? <p role="alert">{error}</p> : (
          <div className="preview mirrored">
            <Webcam ref={webcam} audio={false} mirrored videoConstraints={constraints}
              onUserMediaError={() => setError('Check camera permissions and reload.')} />
            <canvas ref={overlay} width="640" height="480" aria-hidden="true" />
          </div>
        )}

        <div className="panel">
          <fieldset disabled={running}>
            <legend>Exercise</legend>
            {EXERCISES.map(e => (
              <label key={e.id}>
                <input type="radio" name="exercise" value={e.id} checked={e.id === exerciseId}
                  onChange={() => { setExerciseId(e.id); setResult(null); setPhase('idle'); }} />
                {e.label}
              </label>
            ))}
          </fieldset>

          <label className="toggle">
            <input type="checkbox" checked={showPoints} onChange={event => setShowPoints(event.target.checked)} />
            Show facial points
          </label>
          {showPoints && (
            <p className="note points-legend">
              <span className="swatch measured" /> Points measured for this exercise
              <span className="swatch all" /> Other facial points
            </p>
          )}
          <label className="toggle">
            <input type="checkbox" checked={showColors} onChange={event => setShowColors(event.target.checked)} />
            Show asymmetry colours
          </label>

          {exercise.kind === 'widening' && (
            <p className="note">
              For the cheeks, only the visible widening of the face contour is measured, so the result is indicative only.
            </p>
          )}

          <div className="status" aria-live="polite">
            {phase === 'idle' && <p>{exercise.instruction} Your rest position is measured first.</p>}
            {(phase === 'prepare' || phase === 'rest') && <p><strong>{remaining} s</strong> {PHASE_TEXT[phase]}</p>}
            {phase === 'move' && <p><strong>{remaining} s</strong> {exercise.instruction}</p>}
            {phase === 'result' && result && <ResultText result={result} />}
            {message && <p className="message" role="alert">{message}</p>}
          </div>

          {phase === 'move' && live && (
            <div className="live">
              {live.warning
                ? <p className="message">Keep your head still and facing the camera.</p>
                : <p>Live index: <strong>{live.status === 'ok' ? `${live.index} %` : 'insufficient movement'}</strong></p>}
              <SideBars left={live.left || 0} right={live.right || 0} exercise={exercise} />
              {live.synkinesis && live.synkinesis.side && (
                <p className="synkinesis-live">
                  <span className="swatch synkinesis" /> Possible associated movement: {synkinesisShort({ synkinesis: live.synkinesis }).toLowerCase()}
                </p>
              )}
            </div>
          )}
          {phase === 'move' && showColors && <AsymmetryLegend />}
          {phase === 'result' && result && (
            <>
              <SideBars left={result.left} right={result.right} exercise={exercise} />
              <SynkinesisAlert session={result} />
            </>
          )}

          <div className="actions">
            {running && <button type="button" onClick={() => stop()}>Cancel</button>}
            {!running && phase !== 'result' && <button type="button" className="primary" onClick={start} disabled={!!error}>Start</button>}
            {phase === 'result' && (
              <>
                <button type="button" className="primary" onClick={saveResult}>Save</button>
                <button type="button" onClick={start}>Try again</button>
              </>
            )}
          </div>
          <p className="note">
            Amplitude: how far each side moves from its own rest position, as a % of the distance between the outer eye corners.
          </p>
          <p className="note">{SYNKINESIS_NOTE}</p>
        </div>
      </div>

      <section className="history" aria-labelledby="history-title">
        <div className="history-head">
          <h2 id="history-title">History: {profile.name}</h2>
          {sessions.length > 0 && (
            <div className="actions">
              <button type="button" onClick={() => exportSessions(sessions, `facial-rehab-${slug}-${today}.pdf`)}>
                Export all as PDF
              </button>
              <button type="button" className="danger" onClick={deleteAll}>Delete all</button>
            </div>
          )}
        </div>
        {sessions.length === 0 && <p>No sessions saved yet for this profile.</p>}

        {EXERCISES.map(e => {
          const rows = sessions.filter(s => s.exercise === e.id).sort((a, b) => a.date.localeCompare(b.date));
          if (!rows.length) return null;
          const scored = rows.filter(s => s.status === 'ok');
          const skipped = rows.length - scored.length;
          return (
            <article key={e.id} className="exercise-history">
              <h3>{e.label}</h3>
              {scored.length > 0 && <ProgressChart sessions={scored} label={e.label} />}
              {skipped > 0 && (
                <p className="note">
                  {skipped} "insufficient movement" session{skipped > 1 ? 's are' : ' is'} not shown on the chart.
                </p>
              )}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Date</th><th>Index</th><th>Left ampl.</th><th>Right ampl.</th><th>Note</th><th>Associated movement</th><th><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {[...rows].reverse().map(s => (
                      <tr key={s.id}>
                        <td>{formatDate(s.date)}</td>
                        <td>{formatIndex(s)}</td>
                        <td>{formatAmplitude(s.left)}</td>
                        <td>{formatAmplitude(s.right)}</td>
                        <td>{weakerText(s)}</td>
                        <td>{synkinesisShort(s)}</td>
                        <td className="row-actions">
                          <IconButton label="Download PDF"
                            onClick={() => exportSessions([s], `session-${slug}-${e.id}-${s.date.slice(0, 10)}.pdf`)}>
                            <PdfIcon />
                          </IconButton>
                          <IconButton label="Delete" className="danger" onClick={() => deleteOne(s)}>
                            <TrashIcon />
                          </IconButton>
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

      {sessions.length > 0 && (
        <section className="history" aria-labelledby="compare-title">
          <h2 id="compare-title">Compare two sessions</h2>
          <Compare key={profile.id} history={sessions} onExport={exportComparison} />
        </section>
      )}
    </section>
  );
}
