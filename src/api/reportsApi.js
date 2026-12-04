// OWNER: Megan
// Fetch calls for the Reports screen. Admin only: the server checks the
// userId on every request, so a non-admin gets a 403 whatever the UI does.

const SERVER_DOWN = 'Could not reach the server. Please check it is running and try again.';

/** Builds ?userId=&from=&to=&serviceId=, leaving out empty filters. */
function queryString(filters, userId, extra = {}) {
  const params = new URLSearchParams();
  const all = { userId, ...filters, ...extra };
  Object.entries(all).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, value);
  });
  return params.toString();
}

async function errorFrom(res) {
  try {
    const body = await res.json();
    if (body?.error) return body.error;
  } catch {
    // not JSON
  }
  return res.status >= 500 ? SERVER_DOWN : 'Something went wrong. Please try again.';
}

/** kind is 'users', 'services' or 'usage'. Resolves with the report object. */
export async function getReport(kind, filters, userId) {
  let res;
  try {
    res = await fetch(`/api/reports/${kind}?${queryString(filters, userId)}`);
  } catch {
    throw new Error(SERVER_DOWN);
  }
  if (!res.ok) throw new Error(await errorFrom(res));
  return res.json();
}

/** Downloads the report as 'csv' or 'pdf' and saves it through the browser. */
export async function downloadReport(kind, format, filters, userId) {
  let res;
  try {
    res = await fetch(`/api/reports/${kind}/export?${queryString(filters, userId, { format })}`);
  } catch {
    throw new Error(SERVER_DOWN);
  }
  if (!res.ok) throw new Error(await errorFrom(res));

  // Use the server's filename when it sends one.
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match ? match[1] : `queuesmart-${kind}.${format}`;

  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}