import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { WORDS_ES } from '$lib/data/words-es';
import { closeness } from '$lib/engine/category-relations';
import { CLOSER_FROM, CLOSEST_ABOVE } from '$lib/engine/foils';
import type { Word } from '$lib/types';
import { acceptedSynonyms, relationRound, type RelationRound } from './opposites';
import { sameName, nameKey } from './sources/source';
import { classOf } from './sources/words';

const bank = WORDS_ES;
const askable = WORDS_ES.filter((w) => w.opposite?.trim() || acceptedSynonyms(w).length > 0);
const roundOf = (word: Word, level = 3, seed = 1): RelationRound => {
  const round = relationRound(word, level, bank, seededRandom(seed));
  if (!round) throw new Error(`no round for ${word.word}`);
  return round;
};
const foilsOf = (round: RelationRound) => round.options.filter((_, i) => i !== round.answerIndex);
const namesOf = (word: Word) =>
  [word.word, word.opposite ?? '', ...(word.synonyms ?? []), ...(word.accepted_names ?? [])].map(nameKey).filter(Boolean);
const byName = (name: string) => bank.find((w) => nameKey(w.word) === nameKey(name));

describe('relationRound', () => {
  it('asks the opposite when the word has one, a synonym otherwise', () => {
    expect(roundOf(byName('negro')!).relation).toBe('opposite');
    expect(roundOf(byName('negro')!).answer).toBe('blanco');
    const perro = byName('perro')!;
    expect(roundOf(perro).relation).toBe('synonym');
    expect(roundOf(perro).answer).toBe(acceptedSynonyms(perro)[0]);
  });

  it('every word with an opposite or a synonym gets a round of 3 or 4 distinct options', { timeout: 60_000 }, () => {
    for (const word of askable) {
      const round = roundOf(word);
      expect(new Set(round.options.map(nameKey)).size, word.word).toBe(round.options.length);
      expect(round.options.every((o) => o.trim() === o && o !== ''), word.word).toBe(true);
      expect([3, 4], word.word).toContain(round.options.length);
      expect(round.options[round.answerIndex], word.word).toBe(round.answer);
    }
  });

  it('never offers a synonym, an accepted name or the opposite as a wrong option', { timeout: 60_000 }, () => {
    for (const word of askable) {
      const banned = namesOf(word);
      for (const foil of foilsOf(roundOf(word))) {
        expect(banned, `${word.word} → ${foil}`).not.toContain(nameKey(foil));
      }
    }
  });

  it('has exactly one right option: no foil is an accepted synonym of the word', { timeout: 60_000 }, () => {
    for (const word of askable) {
      const accepted = acceptedSynonyms(word).map(nameKey);
      const right = roundOf(word).options.filter((option) => accepted.includes(nameKey(option)));
      if (word.opposite?.trim()) expect(right).toEqual([]);
      else expect(right, word.word).toEqual([nameKey(acceptedSynonyms(word)[0])]);
    }
  });

  it('never offers a word that lists the target as a synonym of its own', { timeout: 60_000 }, () => {
    for (const word of askable) {
      const own = nameKey(word.word);
      for (const foil of foilsOf(roundOf(word))) {
        const listed = (byName(foil)?.synonyms ?? []).map(nameKey);
        expect(listed, `${word.word} → ${foil}`).not.toContain(own);
      }
    }
  });

  it('wrong options are other words of the same class', { timeout: 60_000 }, () => {
    for (const word of askable) {
      for (const foil of foilsOf(roundOf(word))) {
        expect(classOf(byName(foil)!), `${word.word} → ${foil}`).toBe(classOf(word));
      }
    }
  });

  it('offers three options below level 2 and four from level 2 on', () => {
    const perro = byName('perro')!;
    expect(roundOf(perro, 1).options).toHaveLength(3);
    expect(roundOf(perro, 1.9).options).toHaveLength(3);
    expect(roundOf(perro, 2).options).toHaveLength(4);
    expect(roundOf(perro, 5).options).toHaveLength(4);
  });

  it('grades the foils by level: unrelated at low level, closer later', () => {
    const isClose = (word: Word, foil: string) => {
      const candidate = byName(foil)!;
      return (
        candidate.categories.some((c) => word.categories.includes(c)) ||
        word.categories.some((c) => closeness(candidate, c) === 1)
      );
    };
    const negro = byName('negro')!;
    const low = foilsOf(roundOf(negro, 1));
    expect(low.some((foil) => isClose(negro, foil))).toBe(false);
    const mid = foilsOf(roundOf(negro, 3));
    expect(mid.filter((foil) => isClose(negro, foil))).toHaveLength(1);
    const high = foilsOf(roundOf(negro, 5));
    expect(high.filter((foil) => isClose(negro, foil))).toHaveLength(2);
    expect(CLOSER_FROM).toBe(2);
    expect(CLOSEST_ABOVE).toBe(3.5);
  });

  it('is repeatable for a given seed, and varies across seeds', () => {
    const perro = byName('perro')!;
    expect(roundOf(perro, 3, 7)).toEqual(roundOf(perro, 3, 7));
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => roundOf(perro, 3, seed).options.join()));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('returns null for a word with neither an opposite nor a synonym', () => {
    const bare: Word = { ...byName('perro')!, opposite: '', synonyms: [], accepted_names: [] };
    expect(relationRound(bare, 3, bank, seededRandom(1))).toBeNull();
  });

  it('accepts any synonym as the answer, never the word itself', () => {
    const cabeza = bank.find((w) => w.synonyms?.includes('cabeza') && (w.synonyms?.length ?? 0) > 1)!;
    expect(acceptedSynonyms(cabeza)).not.toContain(cabeza.word);
    expect(acceptedSynonyms(cabeza).length).toBeGreaterThan(0);
    expect(roundOf(cabeza).answer).toBe(acceptedSynonyms(cabeza)[0]);
    expect(sameName(roundOf(cabeza).answer, cabeza.word)).toBe(false);
  });
});
