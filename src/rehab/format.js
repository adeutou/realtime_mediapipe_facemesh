export const DISCLAIMER =
  "Outil de bien-être et d'aide au suivi de la rééducation. Il ne pose aucun diagnostic " +
  "et ne remplace pas l'avis de votre médecin ou de votre kinésithérapeute. Tous les calculs " +
  "sont faits dans votre navigateur : la vidéo n'est jamais envoyée sur un serveur, et " +
  "l'historique reste enregistré sur cet appareil.";

export const SIDE_LABEL = { left: 'gauche', right: 'droit' };

export function formatDate(iso) {
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export function formatShortDate(time) {
  return new Date(time).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

export function formatIndex(session) {
  return session.status === 'ok' ? `${session.index} %` : 'Mouvement insuffisant';
}

/** Movement amplitude as a percentage of the distance between the outer eye corners. */
export function formatAmplitude(value) {
  return (value * 100).toFixed(1).replace('.', ',');
}

export function weakerText(session) {
  return session.weaker ? `Côté ${SIDE_LABEL[session.weaker]} moins mobile` : '';
}
