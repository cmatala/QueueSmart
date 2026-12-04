// OWNER: Celestin
//
// The three reports. Admin only.
//
// Every function returns the same shape:
//
//   { title, generatedAt, filters, columns: [{key,label}], rows: [...] }
//
// That contract matters more than usual here, because three people consume it:
// exportCsv.js (mine), exportPdf.js (Celeste) and the Reports screen (Megan).
// Agreeing the shape up front means none of us has to wait for the others.

import { ok, fail } from '../validation.js';
import { requireAdmin } from './auth.js';
import { findService } from '../data/store.js';
import {
  userParticipation, serviceActivity, usageStatistics,
} from '../data/reportQueries.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates the filters before any query runs.
 *
 * Returns an error string, or null when the filters are usable. Dates are
 * stored as 'YYYY-MM-DD' text, which compares correctly with >= and <=
 * precisely because that format sorts the same lexically as chronologically.
 * A date in another format would compare wrongly rather than fail loudly,
 * so the format is checked here.
 */
function checkFilters(filters = {}) {
  const { from, to, serviceId } = filters;

  if (from !== undefined && from !== '' && !DATE.test(from)) {
    return 'Start date must be in YYYY-MM-DD format.';
  }
  if (to !== undefined && to !== '' && !DATE.test(to)) {
    return 'End date must be in YYYY-MM-DD format.';
  }
  if (from && to && from > to) {
    return 'The start date must not be after the end date.';
  }
  if (serviceId && !findService(serviceId)) {
    return 'Service not found.';
  }
  return null;
}

/** Drops empty strings so the SQL sees a real absence, not ''. */
const clean = (filters = {}) => ({
  from:      filters.from      || undefined,
  to:        filters.to        || undefined,
  serviceId: filters.serviceId || undefined,
});

/** A human description of the filters, printed on the report itself. */
function describe(filters) {
  const parts = [];
  if (filters.from || filters.to) {
    parts.push(`${filters.from ?? 'the beginning'} to ${filters.to ?? 'today'}`);
  }
  if (filters.serviceId) {
    parts.push(findService(filters.serviceId)?.name ?? filters.serviceId);
  }
  return parts.length ? parts.join(', ') : 'All dates, all services';
}

/**
 * The timestamp printed on every report.
 *
 * toISOString() would be simpler but always returns UTC, so a report run at
 * 10pm in Houston would be stamped with the following day's date. The sv-SE
 * locale happens to format as 'YYYY-MM-DD HH:MM:SS', which is the shape we
 * want, in the machine's own time zone.
 */
const timestamp = () => new Date().toLocaleString('sv-SE');

const envelope = (title, columns, rows, filters) => ({
  title,
  generatedAt: timestamp(),
  filters: describe(filters),
  columns,
  rows,
});

/** Report 1 — users and their queue participation. */
export function userReport(filters, actorId) {
  if (!requireAdmin(actorId)) {
    return fail('Only an administrator can view reports.', 403);
  }

  const problem = checkFilters(filters);
  if (problem) return fail(problem, problem === 'Service not found.' ? 404 : 400);

  const clean_ = clean(filters);

  return ok(envelope('User Participation', [
    { key: 'userName',   label: 'Name' },
    { key: 'email',      label: 'Email' },
    { key: 'role',       label: 'Role' },
    { key: 'visits',     label: 'Visits' },
    { key: 'served',     label: 'Served' },
    { key: 'abandoned',  label: 'Left' },
    { key: 'noShows',    label: 'No-show' },
    { key: 'avgWait',    label: 'Avg wait (min)' },
    { key: 'lastVisit',  label: 'Last visit' },
  ], userParticipation(clean_), clean_));
}

/** Report 2 — service details and queue activity. */
export function serviceReport(filters, actorId) {
  if (!requireAdmin(actorId)) {
    return fail('Only an administrator can view reports.', 403);
  }

  const problem = checkFilters(filters);
  if (problem) return fail(problem, problem === 'Service not found.' ? 404 : 400);

  const clean_ = clean(filters);

  return ok(envelope('Service Activity', [
    { key: 'name',             label: 'Service' },
    { key: 'priority',         label: 'Priority' },
    { key: 'queueStatus',      label: 'Queue' },
    { key: 'expectedDuration', label: 'Scheduled (min)' },
    { key: 'waitingNow',       label: 'Waiting now' },
    { key: 'visits',           label: 'Visits' },
    { key: 'served',           label: 'Served' },
    { key: 'abandoned',        label: 'Left' },
    { key: 'avgWait',          label: 'Avg wait (min)' },
  ], serviceActivity(clean_), clean_));
}

/**
 * Report 3 — usage statistics.
 *
 * One record, presented as label/value rows rather than columns, so that the
 * same table component renders it without a special case.
 */
export function usageReport(filters, actorId) {
  if (!requireAdmin(actorId)) {
    return fail('Only an administrator can view reports.', 403);
  }

  const problem = checkFilters(filters);
  if (problem) return fail(problem, problem === 'Service not found.' ? 404 : 400);

  const clean_ = clean(filters);
  const s = usageStatistics(clean_);

  const rows = [
    { metric: 'Total visits',              value: s.totalVisits },
    { metric: 'Served',                    value: s.served },
    { metric: 'Left the queue',            value: s.abandoned },
    { metric: 'No-shows',                  value: s.noShows },
    { metric: 'Completion rate',           value: `${s.completionRate}%` },
    { metric: 'Average wait (minutes)',    value: s.avgWait },
    { metric: 'Longest wait (minutes)',    value: s.longestWait },
    { metric: 'Busiest service',           value: s.busiestService },
    { metric: 'Visits to busiest service', value: s.busiestVisits },
    { metric: 'Waiting right now',         value: s.waitingNow },
  ];

  return ok(envelope('Queue Usage Statistics', [
    { key: 'metric', label: 'Measure' },
    { key: 'value',  label: 'Value' },
  ], rows, clean_));
}

/** Lets the routes and the UI refer to reports by a short name. */
export const REPORTS = {
  users:    userReport,
  services: serviceReport,
  usage:    usageReport,
};

/**
 * Runs a report by name.
 *
 * The permission check comes BEFORE resolving the kind, which is the fix for
 * a point Celeste raised. If the kind were resolved first, an unauthorised
 * user could discover which report names are real by probing: a valid name
 * would return 403 and an invalid one 404, and the difference between those
 * two answers is itself information. Checking the role first means a
 * non-administrator gets the same 403 whatever they ask for.
 *
 * An administrator asking for a name that does not exist still gets 404,
 * because at that point the distinction is useful rather than leaky.
 */
export function runReport(kind, filters, actorId) {
  if (!requireAdmin(actorId)) {
    return fail('Only an administrator can view reports.', 403);
  }

  const fn = REPORTS[kind];
  if (!fn) return fail('Unknown report type.', 404);

  return fn(filters, actorId);
}