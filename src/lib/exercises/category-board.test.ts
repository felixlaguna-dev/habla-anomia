import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { resetDb } from '../../../tests/test-db';
import { WORDS_ES } from '$lib/data/words-es';
import { db } from '$lib/db/database';
import { closeness, couldBelongTo } from '$lib/engine/category-relations';
import { practiceByDay, totalPractice } from '$lib/engine/practice-time';
import { CATEGORIES, type Category, type Item, type Word } from '$lib/types';
import {
  buildBoards, endBoard, judgementOf, recordNew, resultOf, startBoard, tapCard, type Board,
} from './category-board';
import { loadContent } from './sources';
import { sameName } from './sources/source';
import { classOf, wordSource } from './sources/words';

const source = wordSource(WORDS_ES);
const isIn = (category: string) => (item: Item) => item.categories.includes(category);
const count = <T>(items: readonly T[], test: (item: T) => boolean) => items.filter(test).length;
const named = (word: string, category: string) =>
  WORDS_ES.find((w) => w.word === word && isIn(category)(w))!;

// Every category the exercise is about, as the app loads it.
await resetDb({ words: WORDS_ES });
const { usable } = await loadContent('generative-naming', 'es');
const PLAYABLE = CATEGORIES.filter((category) => usable.some(isIn(category)));

it('is played with every category but actions and feelings, whose words have no foil of their class', () => {
  expect(CATEGORIES.filter((c) => !PLAYABLE.includes(c))).toEqual(['actions', 'emotions']);
});

describe.each(PLAYABLE)('the boards of %s', (category) => {
  const members = WORDS_ES.filter(isIn(category));
  const words = members.slice(0, 15);
  const sessions = [1, 1.9, 2, 3.5, 3.6, 5].map((level) => {
    const boards = buildBoards({ words, category, source, level }, seededRandom(level * 10)) as Word[][];
    const cards = boards.flat();
    return { level, boards, cards, foils: cards.filter((card) => !isIn(category)(card)) };
  });

  it('have every word of the session once, at most four on each, and as many foils', () => {
    for (const { boards, cards } of sessions) {
      expect(cards.filter(isIn(category)).map((w) => w.id).sort()).toEqual(words.map((w) => w.id).sort());
      for (const board of boards) {
        const targets = count(board, isIn(category));
        expect(targets).toBeGreaterThan(0);
        expect(targets).toBeLessThanOrEqual(4);
        expect(board).toHaveLength(2 * targets);
      }
    }
  });

  it('have no foil that belongs, could belong, is of another word class, or comes twice', () => {
    for (const { cards, foils } of sessions) {
      for (const foil of foils) {
        expect(couldBelongTo(foil, category), foil.word).toBe(false);
        expect(members.some((member) => sameName(member.word, foil.word)), foil.word).toBe(false);
        expect(classOf(foil), foil.word).toBe(classOf(words[0]));
      }
      expect(new Set(cards.map((card) => card.word.toLowerCase())).size).toBe(cards.length);
    }
  });

  it('have foils as distant or as close as the level asks and the bank allows', () => {
    const pools = members.map((member) => new Set(source.foilPool(member, 'name')));
    const possible = WORDS_ES.filter((w) => !couldBelongTo(w, category) && pools.every((pool) => pool.has(w)));
    const hasDistant = possible.some((w) => closeness(w, category) === -1);
    const related = count(possible, (w) => closeness(w, category) === 1);
    for (const { level, boards, foils } of sessions) {
      const close = count(foils, (foil) => closeness(foil, category) === 1);
      if (level < 2) {
        expect(close).toBe(0);
        expect(foils.some((foil) => closeness(foil, category) === -1)).toBe(hasDistant);
      } else {
        const wanted = boards.reduce(
          (sum, { length }) => sum + (level <= 3.5 ? Math.round(length / 4) : length / 2), 0);
        expect(close, `level ${level}`).toBe(Math.min(wanted, related));
      }
    }
  });
});

describe('the boards', () => {
  const build = (words: Item[], category: Category, level = 1, seed = 1) =>
    buildBoards({ words, category, source, level }, seededRandom(seed));
  const animals = WORDS_ES.filter(isIn('animals'));

  it.each([
    [5, [3, 2]], [8, [4, 4]], [9, [3, 3, 3]], [10, [4, 3, 3]], [15, [4, 4, 4, 3]],
  ])('share out %d targets evenly', (targets, expected) => {
    const boards = build(animals.slice(0, targets), 'animals');
    expect(boards.map((board) => count(board, isIn('animals')))).toEqual(expected);
  });

  it('never offer the colour naranja as wrong for food or nature', () => {
    const naranja = named('naranja', 'colors');
    for (const category of ['food', 'nature'] as const) {
      const words = WORDS_ES.filter(isIn(category)).slice(0, 15);
      for (let seed = 0; seed < 10; seed++) {
        expect(build(words, category, 5, seed).flat()).not.toContain(naranja);
      }
    }
  });

  it('are shuffled', () => {
    const orders = new Set<string>();
    for (let seed = 0; seed < 20; seed++) {
      orders.add(build(animals.slice(0, 4), 'animals', 1, seed)[0].map(isIn('animals')).join());
    }
    expect(orders.size).toBeGreaterThan(8);
  });

  // What "retry mistakes" asks for: missed targets and wrongly tapped foils.
  it.each([
    ['one missed word', [['perro', 'animals']], [4]],
    ['one wrong foil', [['mesa', 'household']], [4]],
    ['some of each', [['perro', 'animals'], ['mesa', 'household'], ['silla', 'household']], [4]],
    ['more foils than targets', [
      ['perro', 'animals'], ['mesa', 'household'], ['silla', 'household'], ['coche', 'vehicles'],
      ['tren', 'vehicles'], ['camisa', 'clothing'], ['falda', 'clothing'],
    ], [3, 3]],
  ] as const)('contain %s, completed to balanced boards', (_, given, targets) => {
    const words = given.map(([word, category]) => named(word, category));
    for (const level of [1, 3, 5]) {
      const boards = build(words, 'animals', level);
      expect(words.every((word) => boards.flat().includes(word))).toBe(true);
      expect(boards.map((board) => count(board, isIn('animals')))).toEqual(targets);
      expect(boards.map((board) => board.length)).toEqual(targets.map((n) => 2 * n));
    }
  });
});

describe('the foils', () => {
  const make = (word: string, category: string, id = word): Item => ({ id, word, difficulty: 1, categories: [category] });
  const members = ['a', 'b', 'c', 'd'].map((word) => make(word, 'music'));
  const foilsOf = (words: Item[], others: Item[], category: Category, level: number, seed: number) => {
    const items = [...members, ...others];
    const source = { ...wordSource([]), items, foilPool: (item: Item) => items.filter((other) => other !== item) };
    return buildBoards({ words, category, source, level }, seededRandom(seed)).flat().filter((card) => !isIn(category)(card));
  };
  const seeds = Array.from({ length: 30 }, (_, i) => i);

  it('that are given are not drawn again for another board', () => {
    const vehicles = ['v1', 'v2', 'v3', 'v4', 'v5'].map((word) => make(word, 'vehicles'));
    const more = [...members, make('e', 'music')];
    for (const seed of seeds) {
      const foils = foilsOf([...more, vehicles[0]], [more[4], ...vehicles], 'music', 1, seed);
      expect(foils.map(({ word }) => word).sort()).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
    }
  });

  it('never show one name twice', () => {
    const others = [make('sal', 'vehicles', '1'), make('Sal', 'vehicles', '2'), ...['x', 'y', 'z'].map((w) => make(w, 'vehicles'))];
    for (const seed of seeds) {
      const names = foilsOf(members, others, 'music', 1, seed).map(({ word }) => word.toLowerCase());
      expect(names.sort()).toEqual(['sal', 'x', 'y', 'z']);
    }
  });

  it('come from a neither-related-nor-distant category before a distant one when none is related', () => {
    const near = ['n1', 'n2', 'n3'].map((word) => make(word, 'places'));
    const distant = ['d1', 'd2', 'd3', 'd4'].map((word) => make(word, 'vehicles'));
    for (const seed of seeds) {
      const names = foilsOf(members, [...distant, ...near], 'music', 5, seed).map(({ word }) => word);
      expect(names).toEqual(expect.arrayContaining(['n1', 'n2', 'n3']));
      expect(names).toHaveLength(4);
    }
  });

  it('are of other categories than the given ones where possible', () => {
    const words = ['manzana', 'pera', 'sopa', 'arroz'].map((word) => named(word, 'food'));
    const given = ['coche', 'tren'].map((word) => named(word, 'vehicles'));
    for (const seed of seeds.slice(0, 10)) {
      const foils = buildBoards({ words: [...words, ...given], category: 'food', source, level: 1 }, seededRandom(seed))
        .flat().filter((card) => !isIn('food')(card));
      expect(foils.filter(isIn('vehicles'))).toHaveLength(2);
    }
  });

  it.each([
    ['nature', 'limón'], ['school', 'autobús escolar'], ['toys', 'monopatín'], ['tools', 'gato'],
  ] as const)('of %s are never %s', (category, word) => {
    const words = WORDS_ES.filter(isIn(category)).slice(0, 15);
    for (const level of [1, 3, 5]) {
      for (const seed of seeds.slice(0, 8)) {
        const cards = buildBoards({ words, category, source, level }, seededRandom(seed)).flat();
        expect(cards.map((card) => card.word)).not.toContain(word);
      }
    }
  });
});

describe('playing a board', () => {
  const targets = ['perro', 'gato', 'vaca', 'pez'].map((word) => named(word, 'animals'));
  const foils = ['mesa', 'silla', 'cama', 'puerta'].map((word) => named(word, 'household'));
  const [perro, gato, vaca, pez] = targets;
  const [mesa, silla] = foils;
  const start = () => startBoard('animals', [...foils, ...targets], 1000);
  const play = (board: Board, items: readonly Item[]) =>
    items.reduce((state, item, i) => tapCard(state, item, 1000 * (i + 2)), board);
  const summary = (board: Board) => board.judgements.map((j) => [j.item.word, j.verdict, j.responseMs]);

  it('judges each card once, timed from the previous tap', () => {
    let board = tapCard(start(), perro, 3000);
    board = tapCard(board, mesa, 3500);
    expect(tapCard(board, perro, 9000)).toBe(board);
    expect(tapCard(board, mesa, 9000)).toBe(board);
    board = tapCard(board, gato, 10_000);
    expect(summary(board)).toEqual([['perro', 'found', 2000], ['mesa', 'wrong', 500], ['gato', 'found', 6500]]);
    expect(board.ended).toBe(false);
    expect(judgementOf(board, silla)).toBeUndefined();
  });

  it('ends when the patient says so, with nothing about untapped foils', () => {
    const allFound = play(start(), targets);
    expect(allFound.ended).toBe(false);
    const board = endBoard(allFound, 7000);
    expect(board.ended).toBe(true);
    expect(resultOf([board])).toEqual({
      score: 4, total: 4, details: targets.map((word) => ({ word, correct: true })),
    });
    expect(tapCard(board, mesa, 99_000)).toBe(board);
    expect(endBoard(board, 99_000)).toBe(board);
  });

  it('ends by itself when no card is left', () => {
    expect(play(start(), [...targets, ...foils]).ended).toBe(true);
  });

  it('counts the untapped targets as missed when it is ended', () => {
    const board = endBoard(play(start(), [perro, mesa]), 7000);
    expect(summary(board).slice(2)).toEqual([['gato', 'missed', 4000], ['vaca', 'missed', 4000], ['pez', 'missed', 4000]]);
  });

  describe('scores the session out of its targets', () => {
    it.each([
      ['a perfect board', targets, 4],
      ['nothing tapped', [], 0],
      ['every card tapped', [...foils, ...targets], 0],
      ['every card tapped, the targets first', [...targets, ...foils], 0],
      ['some missed', [perro, gato], 2],
      ['a wrong tap', [mesa, ...targets], 3],
      ['a wrong tap and one missed', [perro, mesa, gato, vaca], 2],
      ['more wrong than found', [perro, mesa, silla], 0],
    ])('%s', (_, taps, score) => {
      expect(resultOf([endBoard(play(start(), taps), 99_000)])).toMatchObject({ score, total: 4 });
    });

    it('over all its boards: 8 found of 10 and one wrong tap is 7', () => {
      const words = WORDS_ES.filter(isIn('animals')).slice(0, 10);
      const dealt = buildBoards({ words, category: 'animals', source, level: 1 }, seededRandom(1));
      const inBoards = dealt.map((cards, i) => {
        const members = cards.filter(isIn('animals'));
        const wrongTap = cards.filter((card) => !isIn('animals')(card)).slice(0, 1);
        const taps = i === 0 ? [...wrongTap, ...members] : members.slice(1);
        return endBoard(play(startBoard('animals', cards, 1000), taps), 99_000);
      });
      const { score, total, details, explanation } = resultOf(inBoards);
      expect([score, total]).toEqual([7, 10]);
      expect(explanation?.params).toEqual({ found: '8', wrong: '1', score: '7', total: '10' });
      expect(details.filter(({ correct }) => !correct)).toHaveLength(3);
    });
  });

  describe('recording', () => {
    const NOW = new Date(2026, 11, 23, 10);
    beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
    afterEach(() => vi.useRealTimers());

    it('writes one attempt per tap when it happens, the misses at the end, and moves no card', async () => {
      const due = { word_id: perro.id, language: 'es', interval: 3, ease_factor: 2.5, next_review: NOW };
      await resetDb({ spacedRepetition: [due] });
      const cards = await db.spacedRepetition.toArray();
      let board = start();
      const step = async (next: Board, ms: number) => {
        vi.setSystemTime(+NOW + ms);
        await recordNew(board, next, 'es');
        board = next;
      };
      await step(tapCard(board, perro, 3000), 2000);
      await step(tapCard(board, perro, 3100), 2100);
      await step(tapCard(board, mesa, 8000), 7000);
      expect(await db.attempts.count()).toBe(2);
      await step(tapCard(board, gato, 9000), 8000);
      await step(endBoard(board, 12_000), 11_000);

      const row = (item: Item, correct: boolean, response: string, response_time_ms: number, ms: number) => ({
        id: expect.any(Number), word_id: item.id, exercise_type: 'generative-naming', language: 'es',
        correct, response, response_time_ms, asked_category: 'animals', timestamp: new Date(+NOW + ms),
      });
      const attempts = await db.attempts.toArray();
      expect(attempts).toEqual([
        row(perro, true, 'perro', 2000, 2000),
        row(mesa, false, 'mesa', 5000, 7000),
        row(gato, true, 'gato', 1000, 8000),
        row(vaca, false, '', 3000, 11_000),
        row(pez, false, '', 3000, 11_000),
      ]);
      expect(await db.spacedRepetition.toArray()).toEqual(cards);
      // The whole board counts as practice, once.
      expect(totalPractice(practiceByDay(attempts))).toBe(11_000);
    });
  });
});
