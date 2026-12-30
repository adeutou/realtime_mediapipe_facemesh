// PDF exports, generated entirely in the browser.
import { EXERCISES, exerciseById } from './metrics';
import { drawProgressChart, LIGHT } from './chart';
import { comparisonSummary, formatDelta } from './comparison';
import {
  DISCLAIMER, AMPLITUDE_NOTE, SYNKINESIS_NOTE, formatDate, formatIndex, formatAmplitude,
  weakerText, synkinesisShort, synkinesisDetail,
} from './format';

const MARGIN = 18;
const PAGE_BOTTOM = 280;
const COLUMNS = [MARGIN, MARGIN + 42, MARGIN + 86, MARGIN + 112, MARGIN + 138];
const COMPARE_COLUMNS = [MARGIN, MARGIN + 44, MARGIN + 90, MARGIN + 136];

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

// The standard PDF fonts only cover Latin-1, so other characters are replaced.
const pdfText = text => String(text).replace(/[^\x20-\x7e\xa0-\xff]/g, '?');

/** Creates the document with its title and disclaimer; returns a small layout helper. */
async function startDocument(title, profileName) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const page = { doc, width: doc.internal.pageSize.getWidth() - 2 * MARGIN, y: MARGIN };
  page.room = needed => {
    if (page.y + needed > PAGE_BOTTOM) { doc.addPage(); page.y = MARGIN; }
  };
  page.row = (cells, bold = false, columns = COLUMNS) => {
    page.room(6);
    doc.setFont(undefined, bold ? 'bold' : 'normal');
    for (let i = 0; i < cells.length; i++) doc.text(cells[i], columns[i], page.y);
    doc.setFont(undefined, 'normal');
    page.y += 5;
  };
  page.paragraph = (text, size = 8, color = 90) => {
    const lines = doc.splitTextToSize(text, page.width);
    page.room(lines.length * 3.6 + 2);
    doc.setFontSize(size);
    doc.setTextColor(color);
    doc.text(lines, MARGIN, page.y);
    doc.setTextColor(0);
    page.y += lines.length * 3.6 + 2;
  };

  doc.setFontSize(16);
  doc.text(title, MARGIN, page.y + 4);
  page.y += 11;
  if (profileName) page.paragraph(`Profile: ${pdfText(profileName)}`, 11, 0);
  page.paragraph(`Generated on ${formatDate(new Date().toISOString())}`, 9);
  page.paragraph(DISCLAIMER, 9);
  page.y += 3;
  return page;
}

function finish(page, filename) {
  page.y += 4;
  page.paragraph(AMPLITUDE_NOTE);
  page.paragraph(SYNKINESIS_NOTE);
  page.doc.save(filename);
}

export async function exportPdf(sessions, filename, profileName) {
  const page = await startDocument('Facial rehabilitation progress', profileName);
  const { doc } = page;

  for (const exercise of EXERCISES) {
    const rows = sessions
      .filter(s => s.exercise === exercise.id)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (!rows.length) continue;

    page.room(20);
    doc.setFontSize(13);
    doc.text(exercise.label, MARGIN, page.y + 4);
    page.y += 10;

    const points = rows.filter(s => s.status === 'ok')
      .map(s => ({ time: Date.parse(s.date), value: s.index }));
    if (points.length > 1) {
      const chartHeight = (page.width * 240) / 900;
      page.room(chartHeight + 4);
      doc.addImage(chartImage(points), 'PNG', MARGIN, page.y, page.width, chartHeight);
      page.y += chartHeight + 4;
    }

    page.room(12);
    doc.setFontSize(9);
    page.row(['Date', 'Symmetry index', 'Left ampl.', 'Right ampl.', 'Note'], true);
    for (const s of rows) {
      doc.setFontSize(9);
      page.row([formatDate(s.date), formatIndex(s), formatAmplitude(s.left), formatAmplitude(s.right), weakerText(s)]);
      const detail = synkinesisDetail(s);
      if (detail) {
        doc.setFontSize(8);
        doc.setTextColor(150, 60, 20);
        page.row(['', `Associated movement: ${detail}`]);
        doc.setTextColor(0);
      }
    }
    page.y += 6;
  }

  finish(page, filename);
}

export async function exportComparisonPdf(c, filename, profileName) {
  const exercise = exerciseById(c.a.exercise);
  const page = await startDocument(`Session comparison: ${exercise.label}`, profileName);
  const { doc } = page;

  doc.setFontSize(11);
  page.paragraph(comparisonSummary(c), 11, 0);
  page.y += 2;

  doc.setFontSize(9);
  page.row(['', 'Earlier', 'Later', 'Change'], true, COMPARE_COLUMNS);
  page.row(['Date', formatDate(c.a.date), formatDate(c.b.date), `${c.days} days`], false, COMPARE_COLUMNS);
  page.row(['Symmetry index', formatIndex(c.a), formatIndex(c.b), c.index === null ? '-' : `${formatDelta(c.index, 0)} pts`], false, COMPARE_COLUMNS);
  page.row(['Left amplitude', formatAmplitude(c.a.left), formatAmplitude(c.b.left), formatDelta(c.left * 100)], false, COMPARE_COLUMNS);
  page.row(['Right amplitude', formatAmplitude(c.a.right), formatAmplitude(c.b.right), formatDelta(c.right * 100)], false, COMPARE_COLUMNS);
  page.row(['Associated movement', synkinesisShort(c.a), synkinesisShort(c.b), ''], false, COMPARE_COLUMNS);

  for (const [label, s] of [['Earlier', c.a], ['Later', c.b]]) {
    const detail = synkinesisDetail(s);
    if (detail) page.paragraph(`${label} session - associated movement: ${detail}`, 9, 0);
  }

  finish(page, filename);
}
