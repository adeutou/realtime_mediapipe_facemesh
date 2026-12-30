import {
  loadProfiles, saveProfiles, ensureProfiles, createProfile, renameProfile, selectProfile,
  deleteProfile, activeProfile, sessionsOf, nameError, nextDefaultName, cleanName, fileSlug,
} from './profiles';
import { removeProfileSessions } from './history';

beforeEach(() => localStorage.clear());

test('creates a default profile and gives it the sessions saved before profiles existed', () => {
  const old = [{ id: 'a', exercise: 'smile' }, { id: 'b', exercise: 'frown' }];
  const { state, history, changed, historyChanged } = ensureProfiles(loadProfiles(), old);
  expect(changed).toBe(true);
  expect(historyChanged).toBe(true);
  expect(state.profiles.map(p => p.name)).toEqual(['Profile 1']);
  expect(state.activeId).toBe(state.profiles[0].id);
  expect(history.every(s => s.profileId === state.profiles[0].id)).toBe(true);
  expect(history.map(s => s.id)).toEqual(['a', 'b']);
});

test('consistent data is left unchanged', () => {
  const state = createProfile({ profiles: [], activeId: null }, 'A.B.');
  const history = [{ id: 'a', profileId: state.activeId }];
  const result = ensureProfiles(state, history);
  expect(result.changed).toBe(false);
  expect(result.historyChanged).toBe(false);
  expect(result.history[0]).toBe(history[0]);
});

test('an unknown active profile falls back to the first one', () => {
  const state = createProfile({ profiles: [], activeId: null }, 'P1');
  expect(ensureProfiles({ ...state, activeId: 'gone' }, []).state.activeId).toBe(state.profiles[0].id);
});

test('profiles are stored locally and survive a reload', () => {
  let state = createProfile({ profiles: [], activeId: null }, 'Patient A');
  state = createProfile(state, 'Patient B');
  expect(saveProfiles(state)).toBe(true);
  const loaded = loadProfiles();
  expect(loaded.profiles.map(p => p.name)).toEqual(['Patient A', 'Patient B']);
  expect(activeProfile(loaded).name).toBe('Patient B');

  localStorage.setItem('facemesh.rehab.profiles.v1', 'not json');
  expect(loadProfiles()).toEqual({ profiles: [], activeId: null });
});

test('each profile only sees its own sessions', () => {
  let state = createProfile({ profiles: [], activeId: null }, 'A');
  const a = state.activeId;
  state = createProfile(state, 'B');
  const b = state.activeId;
  const history = [{ id: '1', profileId: a }, { id: '2', profileId: b }, { id: '3', profileId: a }];
  expect(sessionsOf(history, a).map(s => s.id)).toEqual(['1', '3']);
  expect(sessionsOf(history, b).map(s => s.id)).toEqual(['2']);
  expect(selectProfile(state, a).activeId).toBe(a);
  expect(selectProfile(state, 'missing')).toBe(state);
  expect(removeProfileSessions(history, a).list.map(s => s.id)).toEqual(['2']);
});

test('renaming changes only the chosen profile', () => {
  let state = createProfile({ profiles: [], activeId: null }, 'A');
  state = createProfile(state, 'B');
  const renamed = renameProfile(state, state.profiles[0].id, '  New   name ');
  expect(renamed.profiles.map(p => p.name)).toEqual(['New name', 'B']);
  expect(renamed.profiles[0].id).toBe(state.profiles[0].id);
});

test('deleting a profile removes its sessions and keeps the others', () => {
  let state = createProfile({ profiles: [], activeId: null }, 'A');
  const a = state.activeId;
  state = createProfile(state, 'B');
  const b = state.activeId;
  const history = [{ id: '1', profileId: a }, { id: '2', profileId: b }];

  const result = deleteProfile(state, history, b);
  expect(result.state.profiles.map(p => p.name)).toEqual(['A']);
  expect(result.state.activeId).toBe(a);
  expect(result.history.map(s => s.id)).toEqual(['1']);

  const last = deleteProfile(result.state, result.history, a);
  expect(last.history).toEqual([]);
  expect(last.state.profiles).toHaveLength(1);
  expect(last.state.profiles[0].id).not.toBe(a);
  expect(last.state.activeId).toBe(last.state.profiles[0].id);
});

test('names must be non-empty, short enough and unique', () => {
  const state = createProfile({ profiles: [], activeId: null }, 'Patient A');
  expect(nameError('   ', state.profiles)).toBe('Enter a name.');
  expect(nameError('x'.repeat(41), state.profiles)).toMatch(/at most 40/);
  expect(nameError('patient a', state.profiles)).toMatch(/already exists/);
  expect(nameError('Patient A', state.profiles, state.activeId)).toBe('');
  expect(nameError('Patient B', state.profiles)).toBe('');
  expect(cleanName('  a   b ')).toBe('a b');
});

test('suggests the next free default name', () => {
  let state = createProfile({ profiles: [], activeId: null }, 'Profile 1');
  expect(nextDefaultName(state.profiles)).toBe('Profile 2');
  state = createProfile(state, 'Profile 2');
  state = renameProfile(state, state.profiles[0].id, 'Profile 3');
  expect(nextDefaultName(state.profiles)).toBe('Profile 4');
});

test('builds safe file names from profile names', () => {
  expect(fileSlug('Hélène D.')).toBe('helene-d');
  expect(fileSlug('  ***  ')).toBe('profile');
});
