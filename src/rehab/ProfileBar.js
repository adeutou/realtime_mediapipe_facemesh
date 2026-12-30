import { useState } from 'react';
import { MAX_NAME_LENGTH, nameError, nextDefaultName } from './profiles';

/**
 * Chooses the active patient profile, and creates, renames or deletes profiles.
 * `counts` maps each profile id to its number of saved sessions.
 */
export default function ProfileBar({ state, counts, disabled, onSelect, onCreate, onRename, onDelete }) {
  const [mode, setMode] = useState(null); // null, 'create' or 'rename'
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const active = state.profiles.find(p => p.id === state.activeId);

  const open = next => {
    setMode(next);
    setName(next === 'rename' && active ? active.name : nextDefaultName(state.profiles));
    setError('');
  };
  const close = () => { setMode(null); setError(''); };

  const submit = event => {
    event.preventDefault();
    const problem = nameError(name, state.profiles, mode === 'rename' ? state.activeId : null);
    if (problem) { setError(problem); return; }
    if (mode === 'create') onCreate(name); else onRename(name);
    close();
  };

  return (
    <div className="profiles" aria-labelledby="profile-title">
      <div className="profile-row">
        <label className="profile-select">
          <span id="profile-title">Patient profile</span>
          <select value={state.activeId || ''} disabled={disabled || !!mode}
            onChange={event => onSelect(event.target.value)}>
            {state.profiles.map(p => (
              <option key={p.id} value={p.id}>
                {p.name} ({counts[p.id] || 0} session{counts[p.id] === 1 ? '' : 's'})
              </option>
            ))}
          </select>
        </label>
        {!mode && (
          <div className="actions">
            <button type="button" onClick={() => open('create')} disabled={disabled}>New profile</button>
            <button type="button" onClick={() => open('rename')} disabled={disabled || !active}>Rename</button>
            <button type="button" className="danger" onClick={onDelete} disabled={disabled || !active}>
              Delete profile
            </button>
          </div>
        )}
      </div>

      {mode && (
        <form className="profile-form" onSubmit={submit} noValidate>
          <label>
            {mode === 'create' ? 'Name of the new profile' : 'New name'}
            <input type="text" value={name} maxLength={MAX_NAME_LENGTH + 10} autoFocus
              aria-invalid={!!error} aria-describedby="profile-error"
              onChange={event => { setName(event.target.value); setError(''); }} />
          </label>
          <div className="actions">
            <button type="submit" className="primary">{mode === 'create' ? 'Create' : 'Save'}</button>
            <button type="button" onClick={close}>Cancel</button>
          </div>
          <p id="profile-error" className="message" role="alert">{error}</p>
        </form>
      )}
      <p className="note">
        Profiles are stored on this device only. To protect privacy, use initials or a pseudonym rather than a full name.
      </p>
    </div>
  );
}
