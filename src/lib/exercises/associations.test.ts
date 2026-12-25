import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { WORDS_ES } from '$lib/data/words-es';
import type { Word } from '$lib/types';
import { associationRound, associationsOf, MOST_CUES, type AssociationRound } from './associations';
import { nameKey } from './sources/source';
import { classOf } from './sources/words';
import { isClose } from './text-foils';

const bank = WORDS_ES;
const roundOf = (word: Word, level = 3, seed = 1): AssociationRound => {
  const round = associationRound(word, level, bank, seededRandom(seed));
  if (!round) throw new Error(`no round for ${word.word}`);
  return round;
};
const foilsOf = (round: AssociationRound) => round.options.filter((_, i) => i !== round.answerIndex);
const namesWith = (name: string) => bank.filter((w) => nameKey(w.word) === nameKey(name));

describe('associationsOf', () => {
  it('splits the associations on commas, trimmed, without repeats or the word itself', () => {
    const perro = bank.find((w) => w.word === 'perro')!;
    expect(associationsOf(perro)).toEqual(['huella', 'collar', 'hueso', 'perrera']);
    const orange = bank.filter((w) => w.word === 'naranja').find((w) => w.categories.includes('colors'))!;
    expect(associationsOf(orange)).not.toContain('naranja');
  });
});

describe('associationRound', () => {
  it('every word of the bank gets a round: up to three cues, 3 or 4 distinct options', { timeout: 60_000 }, () => {
    for (const word of bank) {
      const round = roundOf(word);
      expect(round.cues.length, word.word).toBeGreaterThan(0);
      expect(round.cues.length, word.word).toBeLessThanOrEqual(MOST_CUES);
      expect(new Set(round.cues).size, word.word).toBe(round.cues.length);
      for (const cue of round.cues) expect(associationsOf(word).map(nameKey)).toContain(nameKey(cue));
      expect(new Set(round.options.map(nameKey)).size, word.word).toBe(round.options.length);
      expect([3, 4], word.word).toContain(round.options.length);
      expect(round.options[round.answerIndex], word.word).toBe(word.word);
    }
  });

  it('no wrong word is also a right answer: none shares a cue item', { timeout: 60_000 }, () => {
    for (const word of bank) {
      const round = roundOf(word);
      const cues = new Set(round.cues.map(nameKey));
      for (const foil of foilsOf(round)) {
        for (const candidate of namesWith(foil)) {
          const shared = associationsOf(candidate).filter((item) => cues.has(nameKey(item)));
          expect(shared, `${word.word} → ${foil} (${candidate.id})`).toEqual([]);
        }
      }
    }
  });

  it('never offers the word itself, a synonym, an accepted name or a cue word', { timeout: 60_000 }, () => {
    for (const word of bank) {
      const round = roundOf(word);
      const cues = new Set(round.cues.map(nameKey));
      const banned = [word.word, ...(word.synonyms ?? []), ...(word.accepted_names ?? [])].map(nameKey);
      for (const foil of foilsOf(round)) {
        expect(banned, `${word.word} → ${foil}`).not.toContain(nameKey(foil));
        expect(cues.has(nameKey(foil)), `${word.word} → ${foil}`).toBe(false);
      }
    }
  });

  it('wrong options are other words of the same class', { timeout: 60_000 }, () => {
    for (const word of bank) {
      for (const foil of foilsOf(roundOf(word))) {
        for (const candidate of namesWith(foil)) {
          expect(classOf(candidate), `${word.word} → ${foil}`).toBe(classOf(word));
        }
      }
    }
  });

  it('offers three options below level 2 and four from level 2 on, graded closer by level', () => {
    const perro = bank.find((w) => w.word === 'perro')!;
    expect(roundOf(perro, 1).options).toHaveLength(3);
    expect(roundOf(perro, 2).options).toHaveLength(4);
    const closeCount = (level: number) =>
      foilsOf(roundOf(perro, level, 4)).filter((foil) => isClose(perro, namesWith(foil)[0])).length;
    expect(closeCount(1)).toBe(0);
    expect(closeCount(3)).toBe(1);
    expect(closeCount(5)).toBe(2);
  });

  it('is repeatable for a given seed, and varies across seeds', () => {
    const perro = bank.find((w) => w.word === 'perro')!;
    expect(roundOf(perro, 3, 7)).toEqual(roundOf(perro, 3, 7));
    const seen = new Set([1, 2, 3, 4, 5, 6].map((seed) => roundOf(perro, 3, seed).options.join()));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('returns null for a word with no associations', () => {
    const bare: Word = { ...bank[0], features: { ...bank[0].features, associations: '' } };
    expect(associationRound(bare, 3, bank, seededRandom(1))).toBeNull();
  });
});
