export const DISCLAIMER =
  'A wellness tool to help you follow your facial rehabilitation. It does not make any diagnosis ' +
  "and does not replace the advice of your doctor or physiotherapist. All calculations run in your " +
  'browser: the video is never sent to a server, and the history is stored on this device only.';

export const AMPLITUDE_NOTE =
  "Amplitude: how far each side moves from its own rest position, as a % of the distance between " +
  "the outer eye corners. For the cheeks, only the visible widening of the face contour is measured.";

export const SIDE_LABEL = { left: 'Left', right: 'Right' };

export function formatDate(iso) {
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });
}

export function formatShortDate(time) {
  return new Date(time).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function formatIndex(session) {
  return session.status === 'ok' ? `${session.index} %` : 'Insufficient movement';
}

/** Movement amplitude as a percentage of the distance between the outer eye corners. */
export function formatAmplitude(value) {
  return (value * 100).toFixed(1);
}

export function weakerText(session) {
  return session.weaker ? `${SIDE_LABEL[session.weaker]} side moves less` : '';
}
