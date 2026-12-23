// A year of practice through the real scheduler, for five patients.
import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { PATIENTS, simulate, type Day } from '../../../tests/simulate';
import { WORDS_ES } from '$lib/data/words-es';
import { LEARNING_SET_CAP } from './selection';

/** New items a session gets when it has nothing else: 30% of ten. */
const NEW_SHARE = 3;

const run = (patient: keyof typeof PATIENTS): Day[] => {
  const random = seededRandom(1);
  return simulate(WORDS_ES, 365, PATIENTS[patient](random), random);
};
const YEARS = Object.fromEntries(
  Object.keys(PATIENTS).map((name) => [name, run(name as keyof typeof PATIENTS)])
) as Record<keyof typeof PATIENTS, Day[]>;
const most = (days: Day[], value: (day: Day) => number) => Math.max(...days.map(value));

describe.each(Object.entries(YEARS))('a patient who %s', (_, days) => {
  it('gets new items past the cap only when there is next to nothing else to show', () => {
    for (const { naming, introduced, learningBefore } of days) {
      const free = Math.max(0, LEARNING_SET_CAP - learningBefore);
      if (naming.length > NEW_SHARE) expect(introduced).toBeLessThanOrEqual(free);
      else expect(introduced).toBeLessThanOrEqual(NEW_SHARE);
    }
  });

  it('has no more in learning than the cap and what relapsed, outside such sessions', () => {
    for (const { naming, learningBefore, learningAfter, relapsed } of days) {
      if (naming.length <= NEW_SHARE) continue;
      expect(learningAfter).toBeLessThanOrEqual(Math.max(LEARNING_SET_CAP, learningBefore) + relapsed);
    }
  });

  it('never gets an empty session or a repeated item', () => {
    for (const { naming } of days) {
      expect(naming.length).toBeGreaterThanOrEqual(NEW_SHARE);
      expect(new Set(naming).size).toBe(naming.length);
    }
  });

  it('gets support sessions with at most 60% learning items and no other due item', () => {
    for (const { support, learningIds, dueIds } of days) {
      expect(support).toHaveLength(10);
      expect(support.filter(({ id }) => learningIds.has(id)).length).toBeLessThanOrEqual(6);
      expect(support.filter(({ id }) => dueIds.has(id) && !learningIds.has(id))).toEqual([]);
    }
  });
});

it('gives full sessions to everyone who practises the whole bank', () => {
  for (const name of ['retrieves', 'recognises', 'mixed', 'misses days'] as const) {
    for (const { naming } of YEARS[name]) expect(naming, name).toHaveLength(10);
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
  // Relapses of known words come on top of the cap.
  expect(most(YEARS.mixed, (d) => d.learningAfter)).toBeLessThanOrEqual(LEARNING_SET_CAP + 5);
  expect(most(YEARS['misses days'], (d) => d.learningAfter)).toBeLessThanOrEqual(LEARNING_SET_CAP + 5);
});

it('bounds what a different category every day adds: three new words in each unseen one', () => {
  const firstWeeks = YEARS['rotates categories'].slice(0, 21);
  expect(most(firstWeeks, (d) => d.learningAfter)).toBeLessThanOrEqual(40);
});

it('keeps bringing new words to the patient who only recognises them', () => {
  const months = Array.from({ length: 12 }, (_, m) =>
    YEARS.recognises.slice(m * 30, (m + 1) * 30).reduce((sum, d) => sum + d.introduced, 0));
  expect(Math.min(...months)).toBeGreaterThanOrEqual(6);
  const mean = months.reduce((a, b) => a + b) / months.length;
  expect(mean).toBeGreaterThan(11);
  expect(mean).toBeLessThan(16);
});

it('takes the patient who always retrieves through the whole bank', () => {
  expect(YEARS.retrieves.at(-1)!.covered).toBe(WORDS_ES.length);
});
