// What the bank's tiers and pairs give a new patient, through the real selection
// and scheduler, one session a day.
import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../../tests/random';
import { simulate, type Patient } from '../../../../tests/simulate';
import { targetDifficultyFromAccuracy } from '$lib/engine/adaptive-difficulty';
import { pickByLevel } from '$lib/engine/selection';
import { FIGURE_BANKS, figureSource } from '$lib/exercises/sources/figures';
import { BONES, CONFUSABLE_BONES } from './bone-data';

const figure = await FIGURE_BANKS.skeleton.loadFigure();
const { items } = figureSource(FIGURE_BANKS.skeleton, figure, 'es');

/** Grades by chance; a new bone is as hard as any other. */
const patient = (full: number, partial: number) => (random: () => number): Patient => ({
  grade: () => {
    const chance = random();
    return chance < full ? 'full' : chance < full + partial ? 'partial' : 'lapse';
  },
});
const PATIENTS = { accurate: patient(0.85, 0.1), struggling: patient(0.15, 0.4) };
const SEEDS = Array.from({ length: 10 }, (_, seed) => seed);
const firstDays = (name: keyof typeof PATIENTS, seed: number, days = 5) => {
  const random = seededRandom(seed);
  return simulate(items, days, PATIENTS[name](random), random);
};

describe.each(Object.keys(PATIENTS) as (keyof typeof PATIENTS)[])('patient: %s', (name) => {
  it('starts with the eight familiar bones and two of the second tier', () => {
    for (const seed of SEEDS) {
      const [{ naming }] = firstDays(name, seed);
      expect(naming.map((i) => i.difficulty).sort()).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 2, 2]);
    }
  });

  it('never meets two confusable bones for the first time in one session', () => {
    for (const seed of SEEDS) {
      const seen = new Set<string>();
      for (const { naming } of firstDays(name, seed, 30)) {
        const fresh = naming.map((i) => i.id).filter((id) => !seen.has(id));
        for (const pair of CONFUSABLE_BONES) {
          expect(pair.every((id) => fresh.includes(id)), `${pair} (seed ${seed})`).toBe(false);
        }
        fresh.forEach((id) => seen.add(id));
      }
    }
  });
});

it('takes an accurate patient through every bone', () => {
  for (const seed of SEEDS) expect(firstDays('accurate', seed, 30).at(-1)!.covered).toBe(BONES.length);
});

it('keeps a patient who gets less than 60% right with the twelve known words', () => {
  const highest = targetDifficultyFromAccuracy(59);
  expect(pickByLevel(items, highest, Infinity).map((i) => i.difficulty).sort().join('')).toBe('111111112222');
});
