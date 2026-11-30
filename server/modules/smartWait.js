// OWNER: Valeriia  —  STUB, replace with the real implementation.
//
// Returns the observed average wait for a service, from completed visits in
// History, plus how many visits it is based on. waitTime.js uses the average
// when `confident` is true and falls back to the A4 formula otherwise.

export const MIN_VISITS = 5;

export function observedWait(serviceId) {        // eslint-disable-line no-unused-vars
  return { average: 0, visits: 0, confident: false };
}

export function waitBasis(serviceId) {           // eslint-disable-line no-unused-vars
  return 'Estimated from the scheduled service time';
}