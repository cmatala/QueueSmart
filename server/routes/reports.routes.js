// OWNER: Celestin
//
// HTTP for the reporting module. No logic here — same split as A3 and A4.

import { Router } from 'express';
import { runReport } from '../modules/reports.js';
import { toCsv, csvFileName } from '../modules/exportCsv.js';
import { toPdf, pdfFileName } from '../modules/exportPdf.js';

const router = Router();

// These are GET requests, so the actor arrives as a query parameter rather
// than in the body. Same convention as the rest of the API otherwise.
const filtersFrom = (q) => ({ from: q.from, to: q.to, serviceId: q.serviceId });

const send = (res, result) =>
  result.ok
    ? res.json(result.data)
    : res.status(result.status ?? 400).json({ error: result.error });

/** GET /api/reports/:kind?userId=&from=&to=&serviceId= */
router.get('/:kind', (req, res) => {
  send(res, runReport(req.params.kind, filtersFrom(req.query), req.query.userId));
});

/** GET /api/reports/:kind/export?format=csv|pdf&userId=... */
router.get('/:kind/export', async (req, res) => {
  const result = runReport(req.params.kind, filtersFrom(req.query), req.query.userId);

  if (!result.ok) {
    return res.status(result.status ?? 400).json({ error: result.error });
  }

  const format = (req.query.format ?? 'csv').toLowerCase();

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition',
      `attachment; filename="${csvFileName(result.data)}"`);
    return res.send(toCsv(result.data));
  }

  if (format === 'pdf') {
    try {
      const buffer = await toPdf(result.data);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition',
        `attachment; filename="${pdfFileName(result.data)}"`);
      return res.send(buffer);
    } catch {
      return res.status(500).json({ error: 'Could not generate the PDF.' });
    }
  }

  return res.status(400).json({ error: 'Format must be csv or pdf.' });
});

export default router;