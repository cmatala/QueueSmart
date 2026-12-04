// OWNER: Megan
// Renders any of the three reports. They all share one shape:
//   { title, generatedAt, filters, columns: [{key,label}], rows: [...] }
// so there is no per-report code here.

const display = (value) => (value === null || value === undefined || value === '' ? '—' : String(value));

export default function ReportTable({ report }) {
  const { title, generatedAt, filters, columns, rows } = report;

  return (
    <section className="card" aria-label={title}>
      <div className="card-head">
        <h2>{title}</h2>
      </div>
      <p className="muted">
        {filters}. Generated {generatedAt}.
      </p>

      {rows.length === 0 ? (
        <div className="empty">
          No data matches these filters. Try a wider date range or a different service.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} scope="col">{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c.key}>{display(row[c.key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
