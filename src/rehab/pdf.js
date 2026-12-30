// PDF export, generated entirely in the browser.
import { EXERCISES } from './metrics';
import { drawProgressChart, LIGHT } from './chart';
import { DISCLAIMER, formatDate, formatIndex, formatAmplitude, weakerText } from './format';

const MARGIN = 18;
const PAGE_BOTTOM = 280;
const COLUMNS = [MARGIN, MARGIN + 42, MARGIN + 86, MARGIN + 112, MARGIN + 138];

function chartImage(points) {
  const width = 900, height = 240, scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  drawProgressChart(ctx, width, height, points, LIGHT);
  return canvas.toDataURL('image/png');
}

export async function exportPdf(sessions, filename) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth() - 2 * MARGIN;
  let y = MARGIN;
  const room = needed => {
    if (y + needed > PAGE_BOTTOM) { doc.addPage(); y = MARGIN; }
  };

  doc.setFontSize(16);
  doc.text('Suivi de rééducation faciale', MARGIN, y + 4);
  y += 11;
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(`Document généré le ${formatDate(new Date().toISOString())}`, MARGIN, y);
  y += 6;
  const disclaimer = doc.splitTextToSize(DISCLAIMER, width);
  doc.text(disclaimer, MARGIN, y);
  y += disclaimer.length * 4 + 4;
  doc.setTextColor(0);

  for (const exercise of EXERCISES) {
    const rows = sessions
      .filter(s => s.exercise === exercise.id)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (!rows.length) continue;

    room(20);
    doc.setFontSize(13);
    doc.text(exercise.label, MARGIN, y + 4);
    y += 10;

    const points = rows.filter(s => s.status === 'ok')
      .map(s => ({ time: Date.parse(s.date), value: s.index }));
    if (points.length > 1) {
      const chartHeight = (width * 240) / 900;
      room(chartHeight + 4);
      doc.addImage(chartImage(points), 'PNG', MARGIN, y, width, chartHeight);
      y += chartHeight + 4;
    }

    room(12);
    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    const header = ['Date', 'Indice de symétrie', 'Ampl. gauche', 'Ampl. droite', 'Remarque'];
    for (let i = 0; i < header.length; i++) doc.text(header[i], COLUMNS[i], y);
    doc.setFont(undefined, 'normal');
    y += 5;
    for (const s of rows) {
      room(6);
      const cells = [formatDate(s.date), formatIndex(s), formatAmplitude(s.left), formatAmplitude(s.right), weakerText(s)];
      for (let i = 0; i < cells.length; i++) doc.text(cells[i], COLUMNS[i], y);
      y += 5;
    }
    y += 6;
  }

  room(10);
  doc.setFontSize(8);
  doc.setTextColor(90);
  doc.text(doc.splitTextToSize(
    "Amplitude : déplacement de chaque côté par rapport à sa position au repos, en % de la distance entre les coins externes des yeux. Pour les joues, seul l'élargissement visible du contour du visage est mesuré.",
    width), MARGIN, y);

  doc.save(filename);
}
