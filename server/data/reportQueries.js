// OWNER: Celestin
//
// Every SQL statement behind the reporting module.
//
// This is a separate file from store.js on purpose. store.js is the A4 data
// layer that all six modules depend on; adding to it risks breaking 174
// passing tests. Report queries are read-only and used by one module, so they
// live apart and simply borrow the same connection.

import { db } from './store.js';

/**
 * Each query takes the same filter object: { from, to, serviceId }, any of
 * which may be undefined. Rather than building SQL strings by concatenation —
 * which is how SQL injection happens — every filter is a bound parameter and
 * the clause is switched off with "@param IS NULL OR ...". One prepared
 * statement handles every combination of filters.
 */
const params = (f = {}) => ({
  from:      f.from      ?? null,
  to:        f.to        ?? null,
  serviceId: f.serviceId ?? null,
});

/**
 * Report 1 — every user and their queue participation.
 *
 * LEFT JOIN, with the filters in the JOIN condition rather than a WHERE
 * clause. Putting them in WHERE would discard users with no matching visits,
 * turning the LEFT JOIN back into an inner one; a user with zero visits in the
 * chosen period should still appear, showing zero.
 */
const USER_PARTICIPATION = db.prepare(`
  SELECT
    c.user_id                                AS userId,
    p.full_name                              AS userName,
    c.email                                  AS email,
    c.role                                   AS role,
    COUNT(h.history_id)                      AS visits,
    COALESCE(SUM(h.outcome = 'served'),  0)  AS served,
    COALESCE(SUM(h.outcome = 'left'),    0)  AS abandoned,
    COALESCE(SUM(h.outcome = 'no-show'), 0)  AS noShows,
    COALESCE(ROUND(AVG(CASE WHEN h.outcome = 'served'
                            THEN h.waited_minutes END)), 0) AS avgWait,
    COALESCE(MAX(h.visit_date), '')          AS lastVisit
  FROM UserCredentials c
  JOIN UserProfile p ON p.user_id = c.user_id
  LEFT JOIN History h ON h.user_id = c.user_id
    AND (@from      IS NULL OR h.visit_date >= @from)
    AND (@to        IS NULL OR h.visit_date <= @to)
    AND (@serviceId IS NULL OR h.service_id =  @serviceId)
  GROUP BY c.user_id, p.full_name, c.email, c.role
  ORDER BY visits DESC, p.full_name
`);

/**
 * Report 2 — service details and queue activity.
 *
 * waitingNow is a correlated subquery rather than another join, because
 * joining QueueEntry as well would multiply the History rows and inflate every
 * count. The same reason services.js computes its waiting figure with COUNT.
 */
const SERVICE_ACTIVITY = db.prepare(`
  SELECT
    s.service_id                             AS serviceId,
    s.name                                   AS name,
    s.priority                               AS priority,
    s.expected_duration                      AS expectedDuration,
    COALESCE(q.status, 'none')               AS queueStatus,
    (SELECT COUNT(*) FROM QueueEntry e
      WHERE e.queue_id = q.queue_id AND e.status = 'waiting') AS waitingNow,
    COUNT(h.history_id)                      AS visits,
    COALESCE(SUM(h.outcome = 'served'), 0)   AS served,
    COALESCE(SUM(h.outcome = 'left'),   0)   AS abandoned,
    COALESCE(ROUND(AVG(CASE WHEN h.outcome = 'served'
                            THEN h.waited_minutes END)), 0) AS avgWait
  FROM Service s
  LEFT JOIN Queue q ON q.service_id = s.service_id
  LEFT JOIN History h ON h.service_id = s.service_id
    AND (@from IS NULL OR h.visit_date >= @from)
    AND (@to   IS NULL OR h.visit_date <= @to)
  WHERE (@serviceId IS NULL OR s.service_id = @serviceId)
  GROUP BY s.service_id, s.name, s.priority,
           s.expected_duration, q.status, q.queue_id
  ORDER BY s.name
`);

/** Report 3 — one row of overall usage statistics. */
const USAGE_TOTALS = db.prepare(`
  SELECT
    COUNT(*)                                 AS totalVisits,
    COALESCE(SUM(outcome = 'served'),  0)    AS served,
    COALESCE(SUM(outcome = 'left'),    0)    AS abandoned,
    COALESCE(SUM(outcome = 'no-show'), 0)    AS noShows,
    COALESCE(ROUND(AVG(CASE WHEN outcome = 'served'
                           THEN waited_minutes END)), 0) AS avgWait,
    COALESCE(MAX(CASE WHEN outcome = 'served'
                      THEN waited_minutes END), 0)       AS longestWait
  FROM History
  WHERE (@from      IS NULL OR visit_date >= @from)
    AND (@to        IS NULL OR visit_date <= @to)
    AND (@serviceId IS NULL OR service_id =  @serviceId)
`);

/** The service with the most visits in the period, for the usage report. */
const BUSIEST_SERVICE = db.prepare(`
  SELECT service_name AS name, COUNT(*) AS visits
  FROM History
  WHERE (@from      IS NULL OR visit_date >= @from)
    AND (@to        IS NULL OR visit_date <= @to)
    AND (@serviceId IS NULL OR service_id =  @serviceId)
  GROUP BY service_name
  ORDER BY visits DESC, service_name
  LIMIT 1
`);

/** How many people are waiting across the whole system right now. */
const WAITING_NOW = db.prepare(`
  SELECT COUNT(*) AS n FROM QueueEntry WHERE status = 'waiting'
`);

export const userParticipation = (filters) =>
  USER_PARTICIPATION.all(params(filters));

export const serviceActivity = (filters) =>
  SERVICE_ACTIVITY.all(params(filters));

export function usageStatistics(filters) {
  const totals  = USAGE_TOTALS.get(params(filters));
  const busiest = BUSIEST_SERVICE.get(params(filters));

  return {
    ...totals,
    busiestService: busiest?.name   ?? '—',
    busiestVisits:  busiest?.visits ?? 0,
    waitingNow:     WAITING_NOW.get().n,
    // A completion rate is only meaningful when something happened.
    completionRate: totals.totalVisits === 0
      ? 0
      : Math.round((totals.served / totals.totalVisits) * 100),
  };
}