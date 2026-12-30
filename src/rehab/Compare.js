import { useEffect, useState } from 'react';
import { EXERCISES } from './metrics';
import { compareSessions, comparisonSummary, defaultPair, formatDelta } from './comparison';
import { formatDate, formatIndex, formatAmplitude, synkinesisShort } from './format';

/** Side-by-side comparison of two sessions of the same exercise. */
export default function Compare({ history, onExport }) {
  const available = EXERCISES.filter(e => history.filter(s => s.exercise === e.id).length >= 2);
  const [exerciseId, setExerciseId] = useState(available[0] ? available[0].id : null);
  const current = available.find(e => e.id === exerciseId) || available[0];
  const sessions = current
    ? history.filter(s => s.exercise === current.id).sort((x, y) => x.date.localeCompare(y.date))
    : [];
  const [pair, setPair] = useState(() => defaultPair(sessions));

  // Reset the selection when the exercise changes or a selected session is deleted.
  const ids = sessions.map(s => s.id).join();
  useEffect(() => {
    setPair(selected => (selected && selected.every(id => ids.split(',').includes(id))
      ? selected : defaultPair(sessions)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  if (!current) {
    return <p className="note">Save at least two sessions of the same exercise to compare them.</p>;
  }

  const a = pair && sessions.find(s => s.id === pair[0]);
  const b = pair && sessions.find(s => s.id === pair[1]);
  const c = a && b && a.id !== b.id ? compareSessions(a, b) : null;
  const select = (position, id) => setPair(selected => {
    const next = [...(selected || defaultPair(sessions))];
    next[position] = id;
    return next;
  });

  return (
    <div className="compare">
      <div className="compare-controls">
        <label>
          Exercise
          <select value={current.id} onChange={event => { setExerciseId(event.target.value); setPair(null); }}>
            {available.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
        </label>
        {['Session A', 'Session B'].map((label, position) => (
          <label key={label}>
            {label}
            <select value={(pair && pair[position]) || ''} onChange={event => select(position, event.target.value)}>
              {sessions.map(s => <option key={s.id} value={s.id}>{formatDate(s.date)} - {formatIndex(s)}</option>)}
            </select>
          </label>
        ))}
      </div>

      {!c && <p className="note">Choose two different sessions.</p>}
      {c && (
        <>
          <p className="compare-summary">{comparisonSummary(c)}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th /><th>Earlier<br /><small>{formatDate(c.a.date)}</small></th><th>Later<br /><small>{formatDate(c.b.date)}</small></th><th>Change</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Symmetry index</th><td>{formatIndex(c.a)}</td><td>{formatIndex(c.b)}</td><td>{c.index === null ? '-' : `${formatDelta(c.index, 0)} pts`}</td></tr>
                <tr><th scope="row">Left amplitude</th><td>{formatAmplitude(c.a.left)}</td><td>{formatAmplitude(c.b.left)}</td><td>{formatDelta(c.left * 100)}</td></tr>
                <tr><th scope="row">Right amplitude</th><td>{formatAmplitude(c.a.right)}</td><td>{formatAmplitude(c.b.right)}</td><td>{formatDelta(c.right * 100)}</td></tr>
                <tr><th scope="row">Associated movement</th><td>{synkinesisShort(c.a)}</td><td>{synkinesisShort(c.b)}</td><td /></tr>
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button type="button" onClick={() => onExport(c)}>Download comparison PDF</button>
          </div>
        </>
      )}
    </div>
  );
}
