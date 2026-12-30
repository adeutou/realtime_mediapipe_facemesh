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

export const SYNKINESIS_NOTE =
  'Associated movement: an involuntary movement of another part of the face during the exercise ' +
  '(the eyes during the smile and cheek puff, the mouth corners during the frown). It is only flagged ' +
  'when it is clearly stronger on one side. This is not a diagnosis: mention it to your physiotherapist.';

const OTHER_SIDE = { left: 'right', right: 'left' };

/** Short text for tables. '-' for sessions saved before the feature existed. */
export function synkinesisShort(session) {
  const s = session.synkinesis;
  if (!s) return '-';
  if (!s.side) return 'None';
  return s.region === 'eyes'
    ? `${SIDE_LABEL[s.side]} eye narrows`
    : `${SIDE_LABEL[s.side]} mouth corner moves`;
}

/** Full sentence with the values of both sides. */
export function synkinesisDetail(session) {
  const s = session.synkinesis;
  if (!s || !s.side) return '';
  const own = (s[s.side] * 100).toFixed(s.region === 'eyes' ? 0 : 1);
  const other = (s[OTHER_SIDE[s.side]] * 100).toFixed(s.region === 'eyes' ? 0 : 1);
  return s.region === 'eyes'
    ? `${SIDE_LABEL[s.side]} eye narrows by ${own} % of its opening (${OTHER_SIDE[s.side]} eye: ${other} %).`
    : `${SIDE_LABEL[s.side]} mouth corner moves ${own} (${OTHER_SIDE[s.side]} side: ${other}).`;
}
