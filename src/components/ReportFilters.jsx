// OWNER: Megan
// Date range and service picker. The parent owns the values; this only
// reports changes and asks to apply or reset.

export default function ReportFilters({ services, values, onChange, onApply, onReset, disabled }) {
  const set = (key) => (e) => onChange({ ...values, [key]: e.target.value });

  const badRange = values.from && values.to && values.from > values.to;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!badRange) onApply();
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="grid">
        <div className="field">
          <label htmlFor="report-from">From</label>
          <input
            id="report-from"
            type="date"
            value={values.from}
            onChange={set('from')}
            max={values.to || undefined}
            aria-invalid={badRange ? 'true' : undefined}
          />
        </div>

        <div className="field">
          <label htmlFor="report-to">To</label>
          <input
            id="report-to"
            type="date"
            value={values.to}
            onChange={set('to')}
            min={values.from || undefined}
            aria-invalid={badRange ? 'true' : undefined}
          />
        </div>

        <div className="field">
          <label htmlFor="report-service">Service</label>
          <select id="report-service" value={values.serviceId} onChange={set('serviceId')}>
            <option value="">All services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {badRange && (
        <span className="error" role="alert">The start date must not be after the end date.</span>
      )}

      <div className="btn-row" style={{ marginTop: '.75rem' }}>
        <button type="submit" className="btn-primary" disabled={disabled || badRange}>
          Apply filters
        </button>
        <button type="button" className="btn-quiet" onClick={onReset} disabled={disabled}>
          Clear
        </button>
      </div>
    </form>
  );
}
