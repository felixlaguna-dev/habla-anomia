// A year of practice through the real scheduler, for five patients.
import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { PATIENTS, simulate, type Day } from '../../../tests/simulate';
import { WORDS_ES } from '$lib/data/words-es';
import { LEARNING_SET_CAP } from './selection';
import { MASTERED } from './spaced-repetition';

const run = (patient: keyof typeof PATIENTS): Day[] => {
  const random = seededRandom(1);
  return simulate(WORDS_ES, 365, PATIENTS[patient](random), random);
};
const YEARS = Object.fromEntries(
  Object.keys(PATIENTS).map((name) => [name, run(name as keyof typeof PATIENTS)])
) as Record<keyof typeof PATIENTS, Day[]>;
const most = (days: Day[], value: (day: Day) => number) => Math.max(...days.map(value));

describe.each(Object.entries(YEARS))('a patient who %s', (_, days) => {
  it('gets no new item past the cap of what the session draws from', () => {
    for (const { introduced, learningBefore } of days) {
      expect(introduced).toBeLessThanOrEqual(Math.max(0, LEARNING_SET_CAP - learningBefore));
    }
  });

  it('gets full sessions of different items', () => {
    for (const { naming } of days) expect(new Set(naming).size).toBe(10);
  });

  it('gets support sessions with at most 60% learning items and no other due item', () => {
    for (const { support, learningIds, dueIds } of days) {
      expect(support).toHaveLength(10);
      expect(support.filter(({ id }) => learningIds.has(id)).length).toBeLessThanOrEqual(6);
      expect(support.filter(({ id }) => dueIds.has(id) && !learningIds.has(id))).toEqual([]);
    }
  });
});

it('has no more in learning than the cap and what relapsed, practising the whole bank', () => {
  for (const name of ['retrieves', 'recognises', 'mixed', 'misses days'] as const) {
    for (const { learningBefore, learningAfter, relapsed } of YEARS[name]) {
      expect(learningAfter, name).toBeLessThanOrEqual(Math.max(LEARNING_SET_CAP, learningBefore) + relapsed);
    }
  }
});

it('catches up with a busy day within the week when practice is daily', () => {
  // Some mornings bring more than ten reviews; new items then pause.
  for (const days of [YEARS.retrieves, YEARS.recognises, YEARS.mixed]) {
    expect(most(days, (d) => d.longestWait)).toBeLessThan(7);
    for (const { due, introduced } of days) if (due >= 10) expect(introduced).toBe(0);
  }
});

it('keeps the learning set small', () => {
  expect(most(YEARS.retrieves, (d) => d.learningAfter)).toBe(0);
  expect(most(YEARS.recognises, (d) => d.learningAfter)).toBeLessThanOrEqual(LEARNING_SET_CAP);
  // Relapses of known words come on top of the cap: at most five for the mixed
  // patient, six for one who misses days (the flat 28-day ceiling brings a lapsed
  // word back sooner, so gaps now cost one relapse more on the worst day).
  expect(most(YEARS.mixed, (d) => d.learningAfter)).toBeLessThanOrEqual(LEARNING_SET_CAP + 5);
  expect(most(YEARS['misses days'], (d) => d.learningAfter)).toBeLessThanOrEqual(LEARNING_SET_CAP + 6);
});

it('lets a patient who chooses another category every day learn more at a time', () => {
  // Accepted: breadth is what this patient asks for. Sessions of the whole bank
  // then add nothing new until the set drains (see selection.test.ts).
  const after21 = YEARS['rotates categories'][20].learningAfter;
  expect(after21).toBeGreaterThan(LEARNING_SET_CAP);
  expect(after21).toBeLessThan(120);
});

it('keeps bringing new words to the patient who only recognises them', () => {
  const months = Array.from({ length: 12 }, (_, m) =>
    YEARS.recognises.slice(m * 30, (m + 1) * 30).reduce((sum, d) => sum + d.introduced, 0));
  expect(Math.min(...months)).toBeGreaterThanOrEqual(6);
  const mean = months.reduce((a, b) => a + b) / months.length;
  expect(mean).toBeGreaterThan(11);
  expect(mean).toBeLessThan(16);
});

it('takes the patient who always retrieves to 280 words, and from then on only reviews them', () => {
  // Each mastered word returns every 28 days, so ten reviews a day keep 280 words
  // and leave no room for new ones. More words need more than one session a day.
  expect(YEARS.retrieves.at(-1)!.covered).toBe(10 * MASTERED);
  for (const { due, introduced, longestWait } of YEARS.retrieves.slice(-90)) {
    expect({ due, introduced, longestWait }).toEqual({ due: 10, introduced: 0, longestWait: 0 });
  }
});
