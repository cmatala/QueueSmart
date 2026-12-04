import { describe, test, expect, beforeEach } from 'vitest';
import { db, resetStore } from '../data/store.js';
import { observedWait, waitBasis, MIN_VISITS, RECENT_VISITS } from '../modules/smartWait.js';
import { estimateWait } from '../modules/waitTime.js';

beforeEach(()=>{
  resetStore();
});

const addVisit = db.prepare(`
  INSERT INTO History (history_id, user_id, service_id, service_name, visit_date, outcome, waited_minutes)
  VALUES (?, 'u2', ?, 'Test', ?, ?, ?)`);

let counter = 0;

function addVisits(serviceId, outcome, minutes, date = '2026-11-01'){
  for(const m of minutes){
    counter += 1;
    addVisit.run(`ht${counter}`, serviceId, date, outcome, m);
  }
}

describe('observedWait', ()=>{
  test('a service with no completed visits never crashes', ()=>{
    expect(observedWait('s4')).toEqual({ average: 0, visits: 0, confident: false });
  });

  test('an unknown service has no history rather than throwing', ()=>{
    expect(observedWait('s99')).toEqual({ average: 0, visits: 0, confident: false });
    expect(observedWait(undefined).visits).toBe(0);
  });

  test('takes the typical value of served visits', ()=>{
    addVisits('s4', 'served', [30, 40, 35, 25, 45]);

    expect(observedWait('s4')).toEqual({ average: 35, visits: 5, confident: true });
  });

  test('rounds to whole minutes', ()=>{
    addVisits('s4', 'served', [10, 10, 11, 12, 12, 12]);

    expect(observedWait('s4').average).toBe(12);
  });

  test('one extreme visit does not swing the estimate', ()=>{
    addVisits('s4', 'served', [30, 32, 31, 33, 30, 4890]);

    expect(observedWait('s4').average).toBe(32);
  });

  test('left and no-show visits are excluded', ()=>{
    addVisits('s4', 'served', [30, 30, 30, 30, 30]);
    addVisits('s4', 'left', [2, 3]);
    addVisits('s4', 'no-show', [0]);

    expect(observedWait('s4')).toMatchObject({ average: 30, visits: 5 });
  });

  test('ignores visits recorded as zero minutes', ()=>{
    addVisits('s4', 'served', [30, 30, 30, 30, 30, 0, 0]);

    expect(observedWait('s4')).toMatchObject({ average: 30, visits: 5 });
  });

  test(`is not confident below ${MIN_VISITS} completed visits`, ()=>{
    addVisits('s4', 'served', [30, 30, 30, 30]);

    expect(observedWait('s4')).toMatchObject({ visits: 4, confident: false });
  });

  test(`is confident at exactly ${MIN_VISITS} completed visits`, ()=>{
    addVisits('s4', 'served', [30, 30, 30, 30, 30]);

    expect(observedWait('s4').confident).toBe(true);
  });

  test(`only the most recent ${RECENT_VISITS} visits count`, ()=>{
    addVisits('s4', 'served', Array(RECENT_VISITS).fill(100), '2026-01-01');
    addVisits('s4', 'served', Array(RECENT_VISITS).fill(20), '2026-11-01');

    expect(observedWait('s4')).toMatchObject({ average: 20, visits: RECENT_VISITS });
  });

  test('one service history does not affect another', ()=>{
    addVisits('s4', 'served', [90, 90, 90, 90, 90]);

    expect(observedWait('s3').average).not.toBe(90);
  });
});

describe('waitBasis', ()=>{
  test('names the number of visits when the history is trusted', ()=>{
    addVisits('s1', 'served', [35, 35, 35, 35, 35, 35]);

    expect(waitBasis('s1')).toBe('Based on 6 recent visits');
  });

  test('says the schedule is used otherwise', ()=>{
    expect(waitBasis('s1')).toBe('Estimated from the scheduled service time');
  });

  test('an unknown service gets the schedule sentence, not an error', ()=>{
    expect(waitBasis('s99')).toBe('Estimated from the scheduled service time');
  });
});

describe('estimateWait with history', ()=>{
  test('uses the observed value once there is enough history', ()=>{
    addVisits('s1', 'served', [35, 35, 35, 35, 35]);

    expect(estimateWait(2, 's1')).toBe(70);
  });

  test('falls back to the scheduled duration below the threshold', ()=>{
    addVisits('s1', 'served', [35, 35, 35, 35]);

    expect(estimateWait(2, 's1')).toBe(40);
  });

  test('falls back when the only history is left and no-show visits', ()=>{
    addVisits('s1', 'left', [5, 5, 5, 5, 5]);
    addVisits('s1', 'no-show', [0, 0, 0, 0, 0]);

    expect(estimateWait(2, 's1')).toBe(40);
  });

  test('falls back when every served visit was recorded as zero', ()=>{
    addVisits('s1', 'served', [0, 0, 0, 0, 0]);

    expect(estimateWait(2, 's1')).toBe(40);
  });

  test('the person at the front still waits zero', ()=>{
    addVisits('s1', 'served', [35, 35, 35, 35, 35]);

    expect(estimateWait(0, 's1')).toBe(0);
  });

  test('an unknown service still returns 0', ()=>{
    expect(estimateWait(3, 's99')).toBe(0);
  });
});