// OWNER: Valeriia

import { describe, test, expect, beforeEach } from 'vitest';
import { db, resetStore } from '../data/store.js';
import { estimateWait, formatWait } from '../modules/waitTime.js';
import { observedWait } from '../modules/smartWait.js';

beforeEach(()=>{
  resetStore();
});

describe('estimateWait', ()=>{
  test('is people ahead times the expected duration', ()=>{
    expect(estimateWait(3, 's1')).toBe(60);
    expect(estimateWait(1, 's1')).toBe(20);
  });

  test('uses each service own duration', ()=>{
    expect(estimateWait(2, 's2')).toBe(30);   
    expect(estimateWait(2, 's3')).toBe(10);  
    expect(estimateWait(2, 's4')).toBe(50);  
  });

  test('reads expected_duration from the Service table', ()=>{
    db.prepare('UPDATE Service SET expected_duration = 30 WHERE service_id = ?').run('s1');

    expect(estimateWait(2, 's1')).toBe(60);
  });

  test('the seed history is below the threshold, so every service uses its schedule', ()=>{
    for(const id of ['s1', 's2', 's3', 's4']){
      expect(observedWait(id).confident).toBe(false);
    }
  });

  test('the A4 result is unchanged when there is not enough history', ()=>{
    expect([0, 1, 2, 3].map((n)=>estimateWait(n, 's1'))).toEqual([0, 20, 40, 60]);
  });

  test('the person at the front waits zero', ()=>{
    expect(estimateWait(0, 's1')).toBe(0);
  });

  test('an unknown service returns 0 rather than crashing', ()=>{
    expect(estimateWait(3, 's99')).toBe(0);
    expect(estimateWait(3, undefined)).toBe(0);
  });

  test('nonsense input returns 0', ()=>{
    expect(estimateWait(-2, 's1')).toBe(0);
    expect(estimateWait('many', 's1')).toBe(0);
  });
});

describe('formatWait', ()=>{
  test('zero reads as Next up', ()=>{
    expect(formatWait(0)).toBe('Next up');
  });

  test('under an hour reads in minutes', ()=>{
    expect(formatWait(20)).toBe('20 min');
    expect(formatWait(59)).toBe('59 min');
  });

  test('a whole hour leaves off the minutes', ()=>{
    expect(formatWait(60)).toBe('1 hr');
    expect(formatWait(120)).toBe('2 hr');
  });

  test('over an hour reads as hours and minutes', ()=>{
    expect(formatWait(75)).toBe('1 hr 15 min');
    expect(formatWait(145)).toBe('2 hr 25 min');
  });

  test('negative and nonsense values read as Next up', ()=>{
    expect(formatWait(-10)).toBe('Next up');
    expect(formatWait('soon')).toBe('Next up');
  });
});