// OWNER: Megan
// Admin Reports screen: pick a report, filter it, preview it, download it.
// The server enforces admin-only access; this screen is only the front door.

import { useEffect, useState } from 'react';

import ReportFilters from '../components/ReportFilters';
import ReportTable from '../components/ReportTable';
import { getServices } from '../utils/servicesApi';
import { getReport, downloadReport } from '../api/reportsApi';

const KINDS = [
  { key: 'users', label: 'User queue history' },
  { key: 'services', label: 'Service and queue activity' },
  { key: 'usage', label: 'Usage statistics' },
];

const NO_FILTERS = { from: '', to: '', serviceId: '' };

export default function Reports({ account }) {
  const [kind, setKind] = useState('users');
  const [draft, setDraft] = useState(NO_FILTERS);     // what the form shows
  const [applied, setApplied] = useState(NO_FILTERS); // what the report uses
  const [services, setServices] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState('');
  const [error, setError] = useState('');

  // The service picker's options.
  useEffect(() => {
    getServices()
      .then((data) => setServices(Array.isArray(data) ? data : data?.services ?? []))
      .catch(() => setServices([]));
  }, []);

  // Reload whenever the report or the applied filters change.
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    getReport(kind, applied, account.id)
      .then((data) => { if (current) setReport(data); })
      .catch((err) => { if (current) { setReport(null); setError(err.message); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [kind, applied, account.id]);

  const handleDownload = async (format) => {
    setDownloading(format);
    setError('');
    try {
      await downloadReport(kind, format, applied, account.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading('');
    }
  };

  const reset = () => {
    setDraft(NO_FILTERS);
    setApplied(NO_FILTERS);
  };

  return (
    <main className="shell">
      <div className="page-head">
        <h1>Reports</h1>
        <p>Preview a report, then download it as CSV or PDF.</p>
      </div>

      <div className="stack">
        <div className="btn-row" role="group" aria-label="Report type">
          {KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              className={k.key === kind ? 'btn-primary' : undefined}
              aria-pressed={k.key === kind}
              onClick={() => setKind(k.key)}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="card">
          <ReportFilters
            services={services}
            values={draft}
            onChange={setDraft}
            onApply={() => setApplied(draft)}
            onReset={reset}
            disabled={loading}
          />
        </div>

        {error && <span className="error" role="alert">{error}</span>}
        {loading && <p className="muted">Loading report…</p>}

        {!loading && report && (
          <>
            <div className="btn-row">
              <button type="button" disabled={!!downloading} onClick={() => handleDownload('csv')}>
                {downloading === 'csv' ? 'Preparing CSV…' : 'Download CSV'}
              </button>
              <button type="button" disabled={!!downloading} onClick={() => handleDownload('pdf')}>
                {downloading === 'pdf' ? 'Preparing PDF…' : 'Download PDF'}
              </button>
            </div>
            <ReportTable report={report} />
          </>
        )}
      </div>
    </main>
  );
}