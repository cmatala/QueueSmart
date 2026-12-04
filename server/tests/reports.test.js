// OWNER: Celestin
//
// Tests for reports.js, reportQueries.js and exportCsv.js

import { describe, test, expect, beforeEach } from 'vitest';
import { db, resetStore } from '../data/store.js';
import { userReport, serviceReport, usageReport, runReport } from '../modules/reports.js';
import { toCsv, csvFileName } from '../modules/exportCsv.js';

const ADMIN = 'u1';
const REGULAR = 'u2';

/**
 * Adds a completed visit so the aggregates have something to work on.
 *
 * The id comes from a counter rather than nextId(), which is time-based and
 * collides when several rows are inserted in the same millisecond.
 */
let visitSeq = 0;
const addVisit = (userId, serviceId, serviceName, date, outcome, minutes) =>
  db.prepare(`
    INSERT INTO History (history_id, user_id, service_id, service_name,
                         visit_date, outcome, waited_minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(`h-t${++visitSeq}`, userId, serviceId, serviceName, date, outcome, minutes);

beforeEach(() => {
  resetStore();

  // resetStore() reseeds the A4 demo data, which includes 4 history rows.
  // This file asserts on exact counts, so it starts from an empty History and
  // inserts only what each test needs. Clearing here rather than changing
  // seed.js keeps every other test file untouched. QueueEntry is not affected,
  // so the live waiting counts still come from the seed.
  db.prepare('DELETE FROM History').run();

  addVisit('u2', 's1', 'Academic Advising', '2026-11-20', 'served', 30);
  addVisit('u2', 's1', 'Academic Advising', '2026-11-22', 'served', 40);
  addVisit('u3', 's1', 'Academic Advising', '2026-11-23', 'left', 5);
  addVisit('u3', 's2', 'Financial Aid', '2026-11-24', 'served', 12);
  addVisit('u2', 's2', 'Financial Aid', '2026-11-25', 'no-show', 0);
});

const rowsOf = (result) => result.data.rows;
const find = (result, key, value) => rowsOf(result).find((r) => r[key] === value);

describe('permissions', () => {
  test('a regular user gets 403 from every report', () => {
    expect(userReport({}, REGULAR).status).toBe(403);
    expect(serviceReport({}, REGULAR).status).toBe(403);
    expect(usageReport({}, REGULAR).status).toBe(403);
  });

  test('an unknown user gets 403, not a crash', () => {
    expect(userReport({}, 'nobody').status).toBe(403);
    expect(userReport({}, undefined).status).toBe(403);
  });

  test('an admin gets all three', () => {
    expect(userReport({}, ADMIN).ok).toBe(true);
    expect(serviceReport({}, ADMIN).ok).toBe(true);
    expect(usageReport({}, ADMIN).ok).toBe(true);
  });
});

describe('the report envelope', () => {
  test('every report carries a title, columns and rows', () => {
    const { data } = userReport({}, ADMIN);

    expect(data.title).toBe('User Participation');
    expect(data.columns.length).toBeGreaterThan(0);
    expect(Array.isArray(data.rows)).toBe(true);
    expect(data.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  test('every column key exists on every row', () => {
    // The CSV and PDF exporters read rows by column key, so a key with no
    // matching field would silently export a column of blanks.
    for (const kind of ['users', 'services', 'usage']) {
      const { data } = runReport(kind, {}, ADMIN);
      for (const row of data.rows) {
        for (const col of data.columns) {
          expect(row).toHaveProperty(col.key);
        }
      }
    }
  });

  test('describes the filters in words', () => {
    expect(userReport({}, ADMIN).data.filters).toBe('All dates, all services');
    expect(userReport({ from: '2026-11-01', to: '2026-11-30' }, ADMIN).data.filters)
      .toContain('2026-11-01');
  });
});

describe('userReport', () => {
  test('counts each outcome separately', () => {
    const alex = find(userReport({}, ADMIN), 'userId', 'u2');

    expect(alex.visits).toBe(3);
    expect(alex.served).toBe(2);
    expect(alex.noShows).toBe(1);
  });

  test('averages only the visits that were actually served', () => {
    // 30 and 40 were served; the no-show at 0 must not drag it to 23.
    expect(find(userReport({}, ADMIN), 'userId', 'u2').avgWait).toBe(35);
  });

  test('includes users with no visits at all', () => {
    const admin = find(userReport({}, ADMIN), 'userId', 'u1');

    expect(admin).toBeDefined();
    expect(admin.visits).toBe(0);
    expect(admin.lastVisit).toBe('');
  });

  test('a date filter narrows the counts but keeps every user', () => {
    const result = userReport({ from: '2026-11-23', to: '2026-11-25' }, ADMIN);

    expect(find(result, 'userId', 'u2').visits).toBe(1);
    expect(rowsOf(result)).toHaveLength(rowsOf(userReport({}, ADMIN)).length);
  });

  test('a service filter restricts to that service', () => {
    const result = userReport({ serviceId: 's1' }, ADMIN);

    expect(find(result, 'userId', 'u2').visits).toBe(2);
    expect(find(result, 'userId', 'u3').visits).toBe(1);
  });
});

describe('serviceReport', () => {
  test('reports the live waiting count beside the history', () => {
    const advising = find(serviceReport({}, ADMIN), 'serviceId', 's1');

    expect(advising.waitingNow).toBe(4);   // from the seeded QueueEntry rows
    expect(advising.visits).toBe(3);
    expect(advising.served).toBe(2);
  });

  test('a service with no history still appears', () => {
    const itHelp = find(serviceReport({}, ADMIN), 'serviceId', 's4');

    expect(itHelp).toBeDefined();
    expect(itHelp.visits).toBe(0);
    expect(itHelp.avgWait).toBe(0);
  });

  test('reports the queue status', () => {
    expect(find(serviceReport({}, ADMIN), 'serviceId', 's4').queueStatus).toBe('closed');
  });
});

describe('usageReport', () => {
  const valueOf = (result, metric) =>
    rowsOf(result).find((r) => r.metric === metric)?.value;

  test('totals every outcome', () => {
    const result = usageReport({}, ADMIN);

    expect(valueOf(result, 'Total visits')).toBe(5);
    expect(valueOf(result, 'Served')).toBe(3);
    expect(valueOf(result, 'No-shows')).toBe(1);
  });

  test('works out a completion rate', () => {
    expect(usageReport({}, ADMIN).data.rows
      .find((r) => r.metric === 'Completion rate').value).toBe('60%');
  });

  test('names the busiest service', () => {
    expect(valueOf(usageReport({}, ADMIN), 'Busiest service')).toBe('Academic Advising');
  });

  test('an empty period returns zeros rather than nulls', () => {
    const result = usageReport({ from: '2020-01-01', to: '2020-01-02' }, ADMIN);

    expect(valueOf(result, 'Total visits')).toBe(0);
    expect(valueOf(result, 'Average wait (minutes)')).toBe(0);
    expect(valueOf(result, 'Completion rate')).toBe('0%');
    expect(valueOf(result, 'Busiest service')).toBe('—');
  });
});

describe('filter validation', () => {
  test('rejects a date that is not YYYY-MM-DD', () => {
    expect(userReport({ from: '11/20/2026' }, ADMIN).status).toBe(400);
  });

  test('rejects a start date after the end date', () => {
    expect(userReport({ from: '2026-11-30', to: '2026-11-01' }, ADMIN).error)
      .toBe('The start date must not be after the end date.');
  });

  test('rejects an unknown service with 404', () => {
    expect(userReport({ serviceId: 's99' }, ADMIN).status).toBe(404);
  });

  test('treats empty strings as no filter', () => {
    const result = userReport({ from: '', to: '', serviceId: '' }, ADMIN);

    expect(result.ok).toBe(true);
    expect(result.data.filters).toBe('All dates, all services');
  });
});

describe('runReport', () => {
  test('an unknown report type returns 404', () => {
    expect(runReport('nonsense', {}, ADMIN).status).toBe(404);
  });
});

describe('toCsv', () => {
  test('writes a header row from the column labels', () => {
    const csv = toCsv(userReport({}, ADMIN).data);

    expect(csv.split('\r\n')[0]).toBe(
      'Name,Email,Role,Visits,Served,Left,No-show,Avg wait (min),Last visit');
  });

  test('has one line per row plus the header', () => {
    const report = userReport({}, ADMIN).data;

    expect(toCsv(report).split('\r\n')).toHaveLength(report.rows.length + 1);
  });

  test('quotes a field containing a comma', () => {
    const csv = toCsv({
      columns: [{ key: 'name', label: 'Name' }],
      rows: [{ name: 'Advising, Academic' }],
    });

    expect(csv).toContain('"Advising, Academic"');
  });

  test('doubles an embedded quotation mark', () => {
    const csv = toCsv({
      columns: [{ key: 'name', label: 'Name' }],
      rows: [{ name: 'The "Fast" Desk' }],
    });

    expect(csv).toContain('"The ""Fast"" Desk"');
  });

  test('renders a missing value as empty, not as undefined', () => {
    const csv = toCsv({
      columns: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }],
      rows: [{ a: 1 }],
    });

    expect(csv.split('\r\n')[1]).toBe('1,');
  });

  test('a report with no rows still has its header', () => {
    const csv = toCsv({ columns: [{ key: 'a', label: 'A' }], rows: [] });

    expect(csv).toBe('A');
  });

  test('builds a safe filename', () => {
    expect(csvFileName({ title: 'User Participation' }))
      .toMatch(/^queuesmart-user-participation-\d{4}-\d{2}-\d{2}\.csv$/);
  });
});