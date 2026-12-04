// OWNER: Valeriia
import { db } from '../data/store.js';

export const MIN_VISITS = 5;
export const RECENT_VISITS = 50;

const recentServed = db.prepare(`
  SELECT waited_minutes AS minutes FROM History
  WHERE service_id = ? AND outcome = 'served' AND waited_minutes > 0
  ORDER BY visit_date DESC, rowid DESC
  LIMIT ${RECENT_VISITS}`);

function median(values){
  const sorted = [...values].sort((a, b)=>a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function observedWait(serviceId){
  const minutes = recentServed.all(serviceId).map((row)=>row.minutes);
  const visits = minutes.length;

  if(visits === 0) return { average: 0, visits: 0, confident: false };

  const average = Math.round(median(minutes));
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