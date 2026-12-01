// OWNER: Valeriia 

import { db } from '../data/store.js';

export const MIN_VISITS = 5;

export const RECENT_VISITS = 50;

const recentServed = db.prepare(`
  SELECT COUNT(*) AS visits, AVG(waited_minutes) AS average
  FROM (
    SELECT waited_minutes FROM History
    WHERE service_id = ? AND outcome = 'served'
    ORDER BY visit_date DESC, rowid DESC
    LIMIT ${RECENT_VISITS}
  )`);

export function observedWait(serviceId){
  const row = recentServed.get(serviceId);
  const visits = row?.visits ?? 0;

  if(visits === 0) return { average: 0, visits: 0, confident: false };

  const average = Math.round(row.average);
  return{
    average,
    visits,
    confident: visits >= MIN_VISITS && average > 0,
  };
}

export function waitBasis(serviceId){
  const { visits, confident } = observedWait(serviceId);

  return confident
    ? `Based on ${visits} recent ${visits === 1 ? 'visit' : 'visits'}`
    : 'Estimated from the scheduled service time';
}