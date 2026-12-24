import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { WORDS_ES } from '$lib/data/words-es';
import { FIGURE_BANKS, figureSource, type FigureBank } from '$lib/exercises/sources/figures';
import type { ItemSource } from '$lib/exercises/sources/source';
import { classOf, wordSource } from '$lib/exercises/sources/words';
import type { Direction, Item } from '$lib/types';
import { syllableSounds, withoutArticle } from '$lib/utils/syllables';
import { buildFoils, soundsLike } from './foils';
import { areRelated } from './selection';

const figure = async (bank: FigureBank) => figureSource(bank, await bank.loadFigure(), 'es');
const SOURCES: Record<string, ItemSource> = {
  words: wordSource(WORDS_ES),
  world: await figure(FIGURE_BANKS.world),
  spain: await figure(FIGURE_BANKS.spain),
  skeleton: await figure(FIGURE_BANKS.skeleton),
};

describe.each(Object.entries(SOURCES))('foils for every item of %s', (name, source) => {
  const directions: Direction[] = name === 'words' ? ['name'] : ['name', 'place'];
  const starts = new Map(source.items.map((item) => [item, syllableSounds(withoutArticle(item.word))[0]]));
  const cases = directions.flatMap((d) => [1, 3, 5].map((level) => [d, level] as const));

  it.each(cases)('%s direction, level %d', { timeout: 30_000 }, (direction, level) => {
    const random = seededRandom(level);
    for (const target of source.items) {
      if (direction === 'place' && source.returns(target)[0] !== 'place') continue;
      const foils = buildFoils(target, source, level, direction, random);
      const message = `${target.word}: ${foils.map((f) => f.word).join()}`;
      const start = starts.get(target);
      const poolBeside = (chosen: Item[]) => source.foilPool(target, direction, chosen).filter(
        (item) => direction === 'place' || starts.get(item) !== start
      );
      const pool = poolBeside([]);
      const isSemantic = (item: Item) => areRelated(item, target);
      const isPhonological = soundsLike(target);
      const isUnrelated = (item: Item) => !isSemantic(item) && !isPhonological(item);

      expect(foils, message).toHaveLength(level < 2 ? 2 : 3);
      expect(new Set([target, ...foils].map((i) => i.word)).size, message).toBe(foils.length + 1);
      expect(foils.every((foil) => pool.includes(foil)), message).toBe(true);

      // Unrelated ones, as many as asked for and as the bank has: for a verb or a
      // feeling there are none, because its whole class is one category.
      const wanted = { 1: 2, 3: 2, 5: 1 }[level]!;
      const available = new Set(pool.filter(isUnrelated).map((i) => i.word)).size;
      expect(foils.filter(isUnrelated).length, message).toBeGreaterThanOrEqual(Math.min(wanted, available));
      // A place close in meaning gives way when it looks like the one close in sound, chosen first.
      if (level >= 2 && !foils.some(isSemantic)) {
        const left = level > 3.5 ? poolBeside(foils.slice(0, 1)) : pool;
        expect(left.some(isSemantic), message).toBe(false);
      }
      if (level > 3.5) expect(foils.some(isPhonological), message).toBe(pool.some(isPhonological));
    }
  });
});

describe('foils of the word bank', () => {
  const source = wordSource(WORDS_ES);

  it('are of the same class as the target at every level', { timeout: 30_000 }, () => {
    for (const level of [1, 1.9, 2, 3.5, 4, 5]) {
      const random = seededRandom(level * 10);
      for (const target of WORDS_ES) {
        const foils = buildFoils(target, source, level, 'name', random);
        expect(foils.map(classOf), `${target.word}: ${foils.map((f) => f.word)}`)
          .toEqual(foils.map(() => classOf(target)));
      }
    }
  });

  it('are related below level 2 only for the 29 verbs and 11 feelings', () => {
    const random = seededRandom(1);
    const related = WORDS_ES.filter((target) =>
      buildFoils(target, source, 1, 'name', random).some((foil) => areRelated(foil, target)));
    expect(related.map(classOf).sort()).toEqual([...Array(11).fill('feeling'), ...Array(29).fill('verb')]);
  });
});

describe('the kinds of foil', () => {
  // casa: one foil close in both ways, one in meaning only, one in sound only.
  const make = (word: string, category: string): Item => ({ id: word, word, difficulty: 1, categories: [category] });
  const target = make('casa', 'x');
  const unrelated = ['perro', 'tigre', 'cohete', 'limón'].map((w) => make(w, 'y'));
  const at = (level: number, close: Item[], seed: number) =>
    buildFoils(target, { foilPool: () => [...close, ...unrelated] }, level, 'name', seededRandom(seed))
      .map((f) => f.word).filter((w) => !unrelated.some((u) => u.word === w));
  const seeds = Array.from({ length: 20 }, (_, i) => i);
  const semantic = make('hotel', 'x');
  const phonological = make('mesa', 'y');
  const both = make('misa', 'x');

  it.each([
    [1.99, []],
    [2, ['hotel']],
    [2.4, ['hotel']],
    [3.5, ['hotel']],
    [3.51, ['hotel', 'mesa']],
  ])('at level %d', (level, expected) => {
    for (const seed of seeds) expect(at(level, [semantic, phonological], seed).sort()).toEqual(expected);
  });

  it('uses the only one close in sound for that, and another for the meaning', () => {
    for (const seed of seeds) expect(at(5, [semantic, both], seed).sort()).toEqual(['hotel', 'misa']);
  });
});

it('lets metacarpo and metatarso compete only for a place', () => {
  const { skeleton } = SOURCES;
  const target = skeleton.items.find((i) => i.word === 'metacarpo')!;
  const foils = (direction: Direction) =>
    buildFoils(target, skeleton, 5, direction, seededRandom(1)).map((f) => f.word);
  expect(foils('place')).toContain('metatarso');
  expect(foils('name')).not.toContain('metatarso');
});

const item = (word: string): Item => ({ id: word, word, difficulty: 1, categories: [] });

it('gives fewer foils rather than an invalid one', () => {
  const pool = ['camino', 'mesa'].map(item);
  const foils = buildFoils(item('casa'), { foilPool: () => pool }, 5, 'name');
  expect(foils.map((f) => f.word)).toEqual(['mesa']);
});

it('soundsLike: a rhyme, or the same length with the same start or end', () => {
  expect(soundsLike(item('gato'))(item('zapato'))).toBe(true);
  expect(soundsLike(item('metacarpo'))(item('metatarso'))).toBe(true);
  expect(soundsLike(item('mesa'))(item('camisa'))).toBe(false);
  expect(soundsLike(item('mesa'))(item('casa'))).toBe(true);
  expect(soundsLike(item('perro'))(item('mesa'))).toBe(false);
});
