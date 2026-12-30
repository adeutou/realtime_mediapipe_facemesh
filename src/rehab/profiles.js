// Patient profiles, kept in this browser only (localStorage), like the history.
// Each saved session carries the id of its profile. Nothing is sent to a server.
//
// Stored shape: { profiles: [{ id, name, createdAt }], activeId }.
// The functions below are pure: they take the current state and return the new
// one, and the caller stores it with saveProfiles().

import { newId } from './history';

const KEY = 'facemesh.rehab.profiles.v1';
export const MAX_NAME_LENGTH = 40;
const DEFAULT_NAME = 'Profile 1';

const EMPTY = { profiles: [], activeId: null };

export function loadProfiles() {
  try {
    const state = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!state || !Array.isArray(state.profiles)) return EMPTY;
    const profiles = state.profiles.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string');
    return { profiles, activeId: typeof state.activeId === 'string' ? state.activeId : null };
  } catch {
    return EMPTY;
  }
}

export function saveProfiles(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function makeProfile(name) {
  return { id: newId(), name, createdAt: new Date().toISOString() };
}

/** Trims a name and collapses inner spaces. */
export function cleanName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ');
}

/** Returns an error message, or '' when the name can be used. */
export function nameError(name, profiles, exceptId = null) {
  const clean = cleanName(name);
  if (!clean) return 'Enter a name.';
  if (clean.length > MAX_NAME_LENGTH) return `Use at most ${MAX_NAME_LENGTH} characters.`;
  const taken = profiles.some(p => p.id !== exceptId && p.name.toLowerCase() === clean.toLowerCase());
  return taken ? 'A profile with this name already exists.' : '';
}

/** First "Profile N" name that is not used yet. */
export function nextDefaultName(profiles) {
  for (let n = profiles.length + 1; ; n++) {
    const name = `Profile ${n}`;
    if (!nameError(name, profiles)) return name;
  }
}

/**
 * Makes the stored data consistent:
 * - there is always at least one profile and a valid active profile;
 * - sessions saved before profiles existed (or whose profile is missing) are
 *   given to the first profile, so no history is lost.
 * Returns the new state, the new history and whether anything changed.
 */
export function ensureProfiles(state, history) {
  let profiles = state.profiles;
  let changed = false;
  if (!profiles.length) {
    profiles = [makeProfile(DEFAULT_NAME)];
    changed = true;
  }
  const known = new Set(profiles.map(p => p.id));
  let activeId = known.has(state.activeId) ? state.activeId : profiles[0].id;
  if (activeId !== state.activeId) changed = true;

  let historyChanged = false;
  const nextHistory = history.map(s => {
    if (known.has(s.profileId)) return s;
    historyChanged = true;
    return { ...s, profileId: profiles[0].id };
  });
  return { state: { profiles, activeId }, history: nextHistory, changed, historyChanged };
}

export function createProfile(state, name) {
  const profile = makeProfile(cleanName(name));
  return { profiles: [...state.profiles, profile], activeId: profile.id };
}

export function renameProfile(state, id, name) {
  return { ...state, profiles: state.profiles.map(p => (p.id === id ? { ...p, name: cleanName(name) } : p)) };
}

export function selectProfile(state, id) {
  return state.profiles.some(p => p.id === id) ? { ...state, activeId: id } : state;
}

/**
 * Removes a profile and all its sessions. If it was the last profile, a new
 * empty default profile is created so the module stays usable.
 */
export function deleteProfile(state, history, id) {
  const remaining = state.profiles.filter(p => p.id !== id);
  const profiles = remaining.length ? remaining : [makeProfile(DEFAULT_NAME)];
  const activeId = state.activeId === id || !remaining.length ? profiles[0].id : state.activeId;
  return { state: { profiles, activeId }, history: history.filter(s => s.profileId !== id) };
}

export function activeProfile(state) {
  return state.profiles.find(p => p.id === state.activeId) || state.profiles[0] || null;
}

export function sessionsOf(history, profileId) {
  return history.filter(s => s.profileId === profileId);
}

/** File-name friendly version of a profile name (ASCII letters, digits and dashes). */
export function fileSlug(name) {
  const slug = cleanName(name).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'profile';
}
