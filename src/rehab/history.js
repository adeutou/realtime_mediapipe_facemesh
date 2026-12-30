// Session history kept in this browser only (localStorage). Nothing is sent
// to a server. Storage can be unavailable (private mode, blocked site data),
// so every access is guarded and the app keeps working without it.

const KEY = 'facemesh.rehab.history.v1';

export function loadHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveHistory(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** Each function returns the new list and whether it could be stored. */
export function addSession(list, session) {
  const next = [...list, session];
  return { list: next, saved: saveHistory(next) };
}

export function removeSession(list, id) {
  const next = list.filter(s => s.id !== id);
  return { list: next, saved: saveHistory(next) };
}

export function clearHistory() {
  return { list: [], saved: saveHistory([]) };
}

export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Deletes every session of one profile and keeps the others. */
export function removeProfileSessions(list, profileId) {
  const next = list.filter(s => s.profileId !== profileId);
  return { list: next, saved: saveHistory(next) };
}
