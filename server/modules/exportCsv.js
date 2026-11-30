// OWNER: Celestin
//
// Turns a report object into CSV text.
//
// Written by hand rather than with a package, because correct CSV is one
// quoting rule and a join — and a dependency we do not add is a dependency
// that cannot break the build.

/**
 * Quotes a single field if it needs it.
 *
 * RFC 4180: wrap in double quotes when the value contains a comma, a double
 * quote, or a line break, and escape embedded quotes by doubling them. Getting
 * this wrong is why exported files so often break when opened in Excel —
 * a service called "Advising, Academic" would otherwise split into two
 * columns and shift every value after it.
 */
function escapeField(value) {
  const text = value === null || value === undefined ? '' : String(value);

  if (/[",\r\n]/.test(text) || text !== text.trim()) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * report: { title, generatedAt, columns: [{key, label}], rows: [...] }
 *
 * The same report object feeds the CSV export, the PDF export and the screen,
 * so all three always agree on what the columns are.
 */
export function toCsv(report) {
  const { columns = [], rows = [] } = report ?? {};

  const header = columns.map((c) => escapeField(c.label)).join(',');
  const body = rows.map((row) =>
    columns.map((c) => escapeField(row[c.key])).join(','));

  // CRLF line endings: the CSV standard, and what Excel expects on Windows.
  return [header, ...body].join('\r\n');
}

/** A filename safe on every operating system: no spaces, no punctuation. */
export function csvFileName(report) {
  const slug = String(report?.title ?? 'report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return `queuesmart-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
}