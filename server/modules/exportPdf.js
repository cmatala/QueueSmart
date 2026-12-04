// OWNER: Celeste

/* makes a report object into a pdf. the info included is title, filter description, a 
table, and a timestamp for when it was generated. no authorization is done here since 
reports.js refuses non-admins. admin only data is described here*/ 

import PDFDocument from 'pdfkit';

const MARGIN = 40;
const ROW_HEIGHT = 20;
const PAD = 4;

const text = (v) => (v === null || v === undefined ? '' : String(v));

// making sure the column width is the same as content
function columnWidths(columns, rows, usable) {
  const weights = columns.map((c) => {
    const longest = rows.reduce((m, r) => Math.max(m, text(r[c.key]).length), c.label.length);
    return Math.min(Math.max(longest, 5), 30);
  });
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  return weights.map((w) => (w / total) * usable);
}

function drawRow(doc, cells, widths, y, { bold = false, size }) {
  doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor('#000000');
  let x = MARGIN;
  cells.forEach((cell, i) => {
    doc.text(cell, x + PAD, y + PAD, {
      width: widths[i] - PAD * 2,
      height: ROW_HEIGHT - PAD,
      ellipsis: true,
      lineBreak: false,
    });
    x += widths[i];
  });
  doc.moveTo(MARGIN, y + ROW_HEIGHT)
    .lineTo(doc.page.width - MARGIN, y + ROW_HEIGHT)
    .strokeColor('#cccccc').lineWidth(0.5).stroke();
}

/** @returns {Promise<Buffer>} */
export function toPdf(report) {
  const { title, generatedAt, filters, columns = [], rows = [] } = report ?? {};

  return new Promise((resolve, reject) => {
    // wide tables are on a landscape page since user reports have 9 columns
    const doc = new PDFDocument({
      margin: MARGIN,
      size: 'A4',
      layout: columns.length > 6 ? 'landscape' : 'portrait',
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(20).text(text(title) || 'Report');
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(11).fillColor('#444444');
    doc.text(`Filters: ${text(filters) || 'All dates, all services'}`);
    doc.text(`Generated on: ${text(generatedAt) || new Date().toLocaleString('sv-SE')}`);
    doc.fillColor('#000000').moveDown();

    if (rows.length === 0) {
      doc.fontSize(11).text('No records match these filters.');
    } else {
      const usable = doc.page.width - MARGIN * 2;
      const widths = columnWidths(columns, rows, usable);
      const size = columns.length > 6 ? 8 : 10;
      const header = columns.map((c) => c.label);
      const bottom = () => doc.page.height - MARGIN - ROW_HEIGHT;

      let y = doc.y;
      drawRow(doc, header, widths, y, { bold: true, size });
      y += ROW_HEIGHT;

      for (const row of rows) {
        if (y > bottom()) {
          doc.addPage();
          y = MARGIN;
          drawRow(doc, header, widths, y, { bold: true, size });
          y += ROW_HEIGHT;
        }
        drawRow(doc, columns.map((c) => text(row[c.key])), widths, y, { size });
        y += ROW_HEIGHT;
      }
    }

    doc.end();
  });
}

// naming scheme safe for every os system
export function pdfFileName(report) {
  const slug = String(report?.title ?? 'report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return `queuesmart-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`;
}