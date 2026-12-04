// OWNER: Celestin
//
// Adds realistic completed visits so the smart wait estimate has something to
// average. Run after npm run db:reset:
//
//     npm run seed:history
//
// Deliberately NOT part of seed.js: tests assert on the seeded row counts, and
// changing them would break files other people own.

import { db } from '../data/store.js';

// Observed minutes per service, chosen to differ from the scheduled duration
// so the smart estimate visibly disagrees with the A4 formula.
const PATTERN = {
  s1: { name: 'Academic Advising', scheduled: 20, actual: [31, 35, 28, 33, 38, 30, 34, 29] },
  s2: { name: 'Financial Aid',     scheduled: 15, actual: [12, 14, 11, 13, 15, 10] },
  s3: { name: 'ID Card Services',  scheduled: 5,  actual: [4, 6, 5] },   // stays below the threshold
};

const insert = db.prepare(`
  INSERT INTO History (history_id, user_id, service_id, service_name,
                       visit_date, outcome, waited_minutes)
  VALUES (?, ?, ?, ?, date('now', ?), 'served', ?)
`);

const users = db.prepare(
  `SELECT user_id FROM UserCredentials WHERE role = 'user'`).all();

// nextId() is time-based, so inserting seventeen rows in a loop produces
// duplicates. A per-run prefix plus a counter is unique within this run, and
// the prefix keeps it unique if the script is run more than once.
const runId = Date.now().toString(36);
let seq = 0;

const add = db.transaction(() => {
  for (const [serviceId, { name, actual }] of Object.entries(PATTERN)) {
    actual.forEach((minutes, i) => {
      const user = users[i % users.length];
      insert.run(`h${runId}-${++seq}`, user.user_id, serviceId, name,
        `-${i + 1} days`, minutes);
    });
  }
  return seq;
});

const added = add();

console.log(`Added ${added} completed visits.`);
for (const [, p] of Object.entries(PATTERN)) {
  const avg = Math.round(p.actual.reduce((a, b) => a + b, 0) / p.actual.length);
  const verdict = p.actual.length >= 5 ? `smart: ~${avg} min` : 'below threshold, falls back';
  console.log(`  ${p.name.padEnd(20)} scheduled ${p.scheduled} min → ${verdict}`);
}