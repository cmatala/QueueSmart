import { describe, it, expect, beforeAll } from 'vitest';
import { toPdf, pdfFileName } from '../modules/exportPdf.js';
import { runReport } from '../modules/reports.js';
import { registerUser } from '../modules/auth.js';

/* testing pdf generation */
const columns = [
  { key: 'name', label: 'Service' },
  { key: 'visits', label: 'Visits' },
];

const report = (rows) => ({
  title: 'Service Activity',
  generatedAt: '2026-12-04 12:00:00',
  filters: 'All dates, all services',
  columns,
  rows,
});

const header = (buf) => buf.subarray(0, 5).toString('latin1');

describe('toPdf', () => {
  it('produces a non-empty PDF', async () => {
    const pdf = await toPdf(report([{ name: 'Advising, Academic', visits: 12 }]));
    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.length).toBeGreaterThan(0);
  });

  it('starts with the %PDF header', async () => {
    const pdf = await toPdf(report([{ name: 'Library', visits: 3 }]));
    expect(header(pdf)).toBe('%PDF-');
  });

  it('still generates a valid file for an empty report', async () => {
    const pdf = await toPdf(report([]));
    expect(pdf.length).toBeGreaterThan(0);
    expect(header(pdf)).toBe('%PDF-');
    expect(pdf.toString('latin1')).toContain('%%EOF');
  });

  it('tolerates null values and spans multiple pages', async () => {
    const rows = Array.from({ length: 150 }, (_, i) => ({ name: `Service ${i}`, visits: i % 2 ? null : i }));
    const pdf = await toPdf(report(rows));
    expect(header(pdf)).toBe('%PDF-');
  });

  it('handles the wide, landscape user report shape', async () => {
    const wide = Array.from({ length: 9 }, (_, i) => ({ key: `k${i}`, label: `Column ${i}` }));
    const pdf = await toPdf({ ...report([{ k0: 'a@example.com' }]), columns: wide });
    expect(header(pdf)).toBe('%PDF-');
  });
});

describe('pdfFileName', () => {
  it('is a safe slug ending in .pdf', () => {
    expect(pdfFileName({ title: 'Queue Usage Statistics' }))
      .toMatch(/^queuesmart-queue-usage-statistics-\d{4}-\d{2}-\d{2}\.pdf$/);
  });
});


/* checking a regular user gets a 403, runReport is ran here to ensure it's from each endpoint */
describe('reports are admin-only', () => {
  let regularUserId;

  beforeAll(() => {
    const res = registerUser({
      name: 'Regular Tester',
      email: `regular-${Date.now()}@example.com`,
      password: 'password123',
    });
    expect(res.ok).toBe(true);
    expect(res.data.role).toBe('user');
    regularUserId = res.data.id;
  });

  for (const kind of ['users', 'services', 'usage']) {
    it(`"${kind}" report returns 403 for a regular user`, () => {
      const res = runReport(kind, {}, regularUserId);
      expect(res.ok).toBe(false);
      expect(res.status).toBe(403);
    });
  }

  it('returns 403 for an unknown report kind, not 404', () => {
    const res = runReport('nonsense', {}, regularUserId);
    expect(res.status).toBe(403);
  });

  it('returns 403 when no user id or an unknown user id is given', () => {
    expect(runReport('users', {}, undefined).status).toBe(403);
    expect(runReport('users', {}, 'u-does-not-exist').status).toBe(403);
  });
});