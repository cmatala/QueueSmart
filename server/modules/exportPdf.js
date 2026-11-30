// OWNER: Celeste  —  STUB, replace with the real implementation.
//
// Renders a report object as a PDF and resolves to a Buffer.
// Shape: { title, generatedAt, filters, columns: [{key,label}], rows: [...] }

export async function toPdf(report) {            // eslint-disable-line no-unused-vars
  throw new Error('PDF export is not implemented yet.');
}

export function pdfFileName(report) {
  const slug = String(report?.title ?? 'report')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `queuesmart-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`;
}