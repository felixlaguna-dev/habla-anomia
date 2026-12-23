import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { WORDS_ES } from '$lib/data/words-es';
import { FIGURE_BANKS, figureSource } from '$lib/exercises/sources/figures';
import type { Item } from '$lib/types';
import { computeEMAUpdate, targetDifficultyFromAccuracy } from './adaptive-difficulty';
import {
  LEARNING_SET_CAP,
  areRelated,
  interleave,
  learningSet,
  pickByLevel,
  pickCategories,
  planSession,
  type FocusKind,
} from './selection';
import { addDays, isDue, schedule, type Card } from './spaced-repetition';

const TODAY = new Date(2026, 11, 23, 9);
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

const item = (id: string, difficulty = 1, categories: string[] = [id]): Item => ({
  id, word: id, difficulty, categories,
});
const many = (prefix: string, n: number, difficulty = 1, categories?: string[]) =>
  Array.from({ length: n }, (_, i) => item(`${prefix}${i}`, difficulty, categories));
/** A card due `inDays` days from today (negative: overdue). */
const card = (interval: number, inDays: number): Card => ({
  interval, ease_factor: 2.5, next_review: addDays(TODAY, inDays),
});
const deck = (items: Item[], interval: number, inDays: number) =>
  items.map((i) => [i.id, card(interval, inDays)] as const);
const ids = (items: readonly Item[]) => items.map((i) => i.id);
const count = (items: readonly Item[], prefix: string) =>
  items.filter((i) => i.id.startsWith(prefix)).length;
const plan = (
  bank: readonly Item[], cards: Map<string, Card>, focus: FocusKind,
  { level = 1, length = 10, seed = 1, usable = bank } = {}
) => planSession({ bank, usable, cards, focus, level, length, today: TODAY }, seededRandom(seed));

describe('the learning set', () => {
  it('holds cards under 7 days that are at most 14 days overdue', () => {
    const bank = many('i', 5);
    const cards = new Map([
      ['i0', card(6, 3)],
      ['i1', card(7, 3)],
      ['i2', card(1, -14)],
      ['i3', card(1, -15)],
    ]);
    expect(ids(learningSet(bank, cards, TODAY))).toEqual(['i0', 'i2']);
  });
});

describe('a naming session', () => {
  it('starts with what is due, the longest overdue first, up to the whole session', () => {
    const due = many('due', 12);
    const cards = new Map(due.map((i, n) => [i.id, card(20, -n)]));
    const session = plan([...due, ...many('new', 20)], cards, 'naming');
    expect(ids(session).sort()).toEqual(ids(due.slice(2)).sort());
  });

  it('gives at most three places in ten to new items and the rest to what was seen', () => {
    const seen = many('seen', 20);
    const bank = [...seen, ...many('new', 20)];
    for (const [length, expected] of [[5, 1], [10, 3], [15, 4]]) {
      const session = plan(bank, new Map(deck(seen, 20, 5)), 'naming', { length });
      expect(session).toHaveLength(length);
      expect(count(session, 'new')).toBe(expected);
    }
  });

  it('introduces nothing that would push the learning set past its cap', () => {
    for (const learningNow of [8, 9, 10, 12]) {
      const learning = many('learning', learningNow);
      const seen = many('seen', 20);
      const cards = new Map([...deck(learning, 3, 1), ...deck(seen, 20, 5)]);
      const session = plan([...learning, ...seen, ...many('new', 20)], cards, 'naming');
      expect(session).toHaveLength(10);
      expect(count(session, 'new')).toBe(Math.max(0, LEARNING_SET_CAP - learningNow));
    }
  });

  it('adds new items beyond the share only while too little has been seen, under the cap', () => {
    const learning = many('learning', 4);
    const session = plan(
      [...learning, ...many('new', 20)], new Map(deck(learning, 3, 1)), 'naming', { length: 15 }
    );
    expect(count(session, 'learning')).toBe(4);
    expect(count(session, 'new')).toBe(6);
  });

  it('gets shorter rather than repeating an item', () => {
    const session = plan(many('only', 7), new Map(), 'naming');
    expect(ids(session).sort()).toEqual(ids(many('only', 7)));
  });

  it('introduces the easiest first and nothing out of reach of the level', () => {
    const bank = [...many('hard', 5, 3), ...many('easy', 2, 1), ...many('far', 9, 4)];
    const session = plan(bank, new Map(), 'naming');
    expect(count(session, 'easy')).toBe(2);
    expect(count(session, 'hard')).toBe(5);
    expect(count(session, 'far')).toBe(0);
    expect(count(plan(bank, new Map(), 'naming', { length: 2 }), 'easy')).toBe(2);
  });

  it('never introduces an item together with one it is confused with, or while that one is unsettled', () => {
    const pair = [
      { ...item('tibia'), confusableWith: ['peroné'] },
      { ...item('peroné'), confusableWith: ['tibia'] },
    ];
    for (const seed of SEEDS) {
      expect(plan([...pair, ...many('x', 3)], new Map(), 'naming', { seed })).toHaveLength(4);
    }
    const introducedWith = (tibia: Card) =>
      ids(plan(pair, new Map([['tibia', tibia]]), 'naming')).includes('peroné');
    expect(introducedWith(card(6, 2))).toBe(false);
    expect(introducedWith(card(6, -30))).toBe(false); // abandoned, but not settled
    expect(introducedWith(card(7, 2))).toBe(true);
  });

  it('reviews a card without a valid date first', () => {
    const due = many('due', 12);
    const cards = new Map(due.map((i, n) => [i.id, card(20, -n)]));
    cards.set('due0', { ...card(20, 0), next_review: new Date(NaN) });
    expect(ids(plan(due, cards, 'naming'))).toContain('due0');
  });

  it('fills up with items unrelated to those under review', () => {
    const due = many('due', 5, 1, ['a']);
    const seen = [...many('same', 20, 1, ['a']), ...many('apart', 5, 1, ['b'])];
    for (const seed of SEEDS) {
      const session = plan([...due, ...seen], new Map([...deck(due, 20, -1), ...deck(seen, 20, 5)]), 'naming', { seed });
      expect(count(session, 'apart')).toBe(5);
    }
  });

  it('keeps seen items for the end also when new ones fill the session', () => {
    const seen = many('seen', 4);
    for (const seed of SEEDS) {
      const session = plan([...seen, ...many('new', 20)], new Map(deck(seen, 3, 1)), 'naming', { seed });
      expect(count(session, 'new')).toBe(6);
      expect(count(session.slice(-3), 'seen')).toBe(3);
    }
  });

  it('puts new items in the first two thirds', () => {
    const seen = many('seen', 20, 1, ['a']);
    const bank = [...seen, ...many('new', 20, 1, ['b'])];
    for (const seed of SEEDS) {
      const session = plan(bank, new Map(deck(seen, 20, 5)), 'naming', { seed });
      expect(count(session, 'new')).toBe(3);
      expect(count(session.slice(-3), 'new')).toBe(0);
    }
  });
});

describe('the learning set is that of the whole source, whatever the session may show', () => {
  const learning = many('learning', 10);
  const unseen = many('unseen', 12);
  const bank = [...learning, ...unseen];
  const cards = new Map(deck(learning, 3, 1));

  it('still gives a few new items when there would be next to nothing to show', () => {
    for (const [length, expected] of [[5, 1], [10, 3], [15, 4]]) {
      const session = plan(bank, cards, 'naming', { usable: unseen, length });
      expect(session).toHaveLength(expected);
      expect(count(session, 'unseen')).toBe(expected);
    }
  });

  it('tops a session up to that share only', () => {
    const usable = (seen: number) => [...learning.slice(0, seen), ...unseen];
    const news = (seen: number) => count(plan(bank, cards, 'naming', { usable: usable(seen) }), 'unseen');
    expect([0, 1, 2, 3, 6].map(news)).toEqual([3, 2, 1, 0, 0]);
  });

  it('leaves only the places that are free in the source', () => {
    const eight = new Map(deck(learning.slice(0, 8), 3, 1));
    // Two enter, and one more brings the session up to three.
    expect(plan(bank, eight, 'naming', { usable: unseen })).toHaveLength(3);
    expect(count(plan(bank, eight, 'naming'), 'unseen')).toBeLessThanOrEqual(2);
  });

  it('counts the abandoned items under review: they are being learned again', () => {
    const abandoned = many('abandoned', 7);
    const cards = new Map([...deck(learning.slice(0, 8), 3, 1), ...deck(abandoned, 3, -20)]);
    expect(count(plan([...bank, ...abandoned], cards, 'naming'), 'unseen')).toBe(0);
    const one = new Map([...deck(learning.slice(0, 7), 3, 1), ...deck(abandoned.slice(0, 1), 3, -20)]);
    expect(count(plan([...learning.slice(0, 7), abandoned[0], ...unseen], one, 'naming'), 'unseen')).toBe(2);
  });
});

describe('a support session', () => {
  const learning = many('learning', 10);
  const due = many('due', 10);
  const abandoned = many('abandoned', 5);
  const other = many('other', 40);
  const cards = new Map([
    ...deck(learning, 3, 0), ...deck(due, 20, -1), ...deck(abandoned, 3, -30), ...deck(other.slice(0, 20), 20, 9),
  ]);
  const bank = [...learning, ...due, ...abandoned, ...other];

  it('takes at most 60% from the learning set and never shows another due item', () => {
    for (const [length, focused] of [[5, 3], [10, 6], [15, 9]]) {
      for (const seed of SEEDS) {
        const session = plan(bank, cards, 'support', { length, seed });
        expect(session).toHaveLength(length);
        expect(count(session, 'learning')).toBe(focused);
        expect(count(session, 'due') + count(session, 'abandoned')).toBe(0);
      }
    }
  });

  it('shows items awaiting their review only when nothing else is left', () => {
    const session = plan([...learning, ...due, ...other.slice(0, 2)], cards, 'support');
    expect(count(session, 'learning')).toBe(6);
    expect(count(session, 'other')).toBe(2);
    expect(count(session, 'due')).toBe(2);
  });

  it('is full with a whole bank that is mature and due, and with every opposite due', () => {
    const allDue = new Map(WORDS_ES.map((w) => [w.id, card(28, -3)]));
    expect(plan(WORDS_ES, allDue, 'support')).toHaveLength(10);
    const usable = WORDS_ES.filter((w) => w.opposite);
    expect(plan(WORDS_ES, allDue, 'support', { usable })).toHaveLength(10);
  });

  it('is full in one category after a year of practice and 60 days away', () => {
    const cards = new Map<string, Card>();
    const random = seededRandom(1);
    for (let d = -425; d < -60; d++) {
      const today = addDays(TODAY, d);
      const session = planSession(
        { bank: WORDS_ES, usable: WORDS_ES, cards, focus: 'naming', level: 4, length: 10, today }, random
      );
      for (const w of session) cards.set(w.id, schedule(cards.get(w.id), 'full', today));
    }
    for (const category of ['colors', 'emotions', 'music']) {
      const usable = WORDS_ES.filter((w) => (w.categories as string[]).includes(category));
      expect(plan(WORDS_ES, cards, 'support', { usable, level: 4 }), category).toHaveLength(10);
    }
  });

  it('varies which learning items it takes', () => {
    const sessions = SEEDS.map((seed) => plan(bank, cards, 'support', { seed }));
    expect(new Set(sessions.flat().filter((i) => i.id.startsWith('learning'))).size).toBe(10);
  });
});

describe('pickByLevel', () => {
  const draws = <T extends Item>(pool: readonly T[], level: number, sessions = 200) =>
    Array.from({ length: sessions }, (_, seed) => pickByLevel(pool, level, 10, seededRandom(seed)));

  it('makes an item one step from the level a bit less than half as likely, two steps rare', () => {
    const pool = [1, 2, 3].flatMap((d) => many(`d${d}-`, 60, d));
    const drawn = draws(pool, 1).flat();
    const share = (d: number) => count(drawn, `d${d}-`) / drawn.length;
    expect(share(1)).toBeGreaterThan(0.62);
    expect(share(1)).toBeLessThan(0.71);
    expect(share(2)).toBeGreaterThan(0.26);
    expect(share(3)).toBeGreaterThan(0.01);
    expect(share(3)).toBeLessThan(0.05);
  });

  it('shows the few hard words of the bank now and then at a high level, never all of them always', () => {
    const hard = draws(WORDS_ES, 4).map((s) => s.filter((w) => w.difficulty > 3).length);
    const withAny = hard.filter((n) => n > 0).length / hard.length;
    expect(withAny).toBeGreaterThan(0.4);
    expect(withAny).toBeLessThan(0.85);
    expect(hard.filter((n) => n === 4).length / hard.length).toBeLessThan(0.05);
    expect(draws(WORDS_ES, 1).flat().every((w) => w.difficulty <= 3)).toBe(true);
  });

  it('follows the level', () => {
    const mean = (level: number) => {
      const picked = SEEDS.flatMap((seed) => pickByLevel(WORDS_ES, level, 10, seededRandom(seed)));
      return picked.reduce((sum, i) => sum + i.difficulty, 0) / picked.length;
    };
    expect(mean(1)).toBeLessThan(mean(2));
    expect(mean(2)).toBeLessThan(mean(3));
  });

  it('gives different items, none more than two above the level, and fewer when they run out', () => {
    const pool = [1, 2, 3, 4, 5].flatMap((d) => many(`d${d}-`, 2, d));
    const picked = pickByLevel(pool, 1.5, 10, seededRandom(1));
    expect(ids(picked).sort()).toEqual(['d1-0', 'd1-1', 'd2-0', 'd2-1', 'd3-0', 'd3-1']);
  });
});

describe('interleave', () => {
  const clashes = (items: readonly Item[]) =>
    items.slice(1).filter((it, i) => areRelated(it, items[i])).length;
  const canBeApart = (left: Item[], previous?: Item): boolean =>
    left.length === 0 ||
    left.some((next) =>
      !(previous && areRelated(previous, next)) && canBeApart(left.filter((i) => i !== next), next));

  it('keeps related items apart whenever some order can', () => {
    const [animals, food, places] = ['animals', 'food', 'places'].map((c) =>
      WORDS_ES.filter((w) => w.categories.includes(c as never)));
    let possible = 0;
    for (const seed of SEEDS) {
      const random = seededRandom(seed);
      const some = (from: Item[], n: number) => pickByLevel(from, 2, n, random);
      const items = [...new Set([...some(animals, 4), ...some(food, 2), ...some(places, 2)])];
      const ordered = interleave(items, random);
      expect(ids(ordered).sort()).toEqual(ids(items).sort());
      if (!canBeApart(items)) continue;
      possible++;
      expect(clashes(ordered), ids(ordered).join()).toBe(0);
    }
    expect(possible).toBeGreaterThan(10);
  });
});

it('a support session fills up with items unrelated to its focus', () => {
  const learning = many('learning', 6, 1, ['a']);
  const rest = [...many('same', 16, 1, ['a']), ...many('apart', 4, 1, ['b'])];
  for (const daysLeft of [5, -1]) { // not due yet, and awaiting review
    const cards = new Map([...deck(learning, 3, 1), ...deck(rest, 20, daysLeft)]);
    for (const seed of SEEDS) {
      expect(count(plan([...learning, ...rest], cards, 'support', { seed }), 'apart')).toBe(4);
    }
  }
});

describe('pickCategories', () => {
  it('takes the main category of an item', () => {
    const bank = [item('huevo', 1, ['food', 'animals'])];
    expect(pickCategories(bank, new Map([['huevo', card(3, 1)]]), 1, 1, TODAY)).toEqual(['food']);
  });

  it('starts from the words being learned and adds others up to the count', () => {
    const bank = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((c) => many(c, 4, 1, [c]));
    for (const seed of SEEDS) {
      const cards = new Map([['a0', card(3, 1)], ['b0', card(3, 1)]]);
      const categories = pickCategories(bank, cards, 1, 4, TODAY, seededRandom(seed));
      expect(new Set(categories).size).toBe(4);
      expect(categories.slice(0, 2).sort()).toEqual(['a', 'b']);
    }
  });
});

it('the same random source gives the same session', () => {
  const session = (seed: number) => ids(plan(WORDS_ES, new Map(), 'naming', { seed }));
  expect(session(7)).toEqual(session(7));
  expect(session(7)).not.toEqual(session(8));
});

describe('a new user, on the real word bank', () => {
  it('begins with ten easy words of several categories', () => {
    for (const seed of SEEDS) {
      const session = plan(WORDS_ES, new Map(), 'naming', { seed });
      expect(session).toHaveLength(10);
      expect(Math.max(...session.map((w) => w.difficulty))).toBeLessThanOrEqual(2);
      expect(new Set(session.flatMap((w) => w.categories)).size).toBeGreaterThanOrEqual(6);
    }
  });

  it('keeps getting varied words over twelve sessions in one day', () => {
    const cards = new Map<string, Card>();
    const random = seededRandom(1);
    const introduced: Item[][] = [];
    for (let i = 0; i < 12; i++) {
      const session = planSession(
        { bank: WORDS_ES, usable: WORDS_ES, cards, focus: 'naming', level: 1, length: 10, today: TODAY }, random
      );
      introduced.push(session.filter((w) => !cards.has(w.id)));
      for (const w of session) if (!cards.has(w.id)) cards.set(w.id, card(7, 7));
    }
    expect(introduced.map((s) => s.length)).toEqual([10, ...Array(11).fill(3)]);
    expect(new Set(introduced.flat().flatMap((w) => w.categories)).size).toBeGreaterThanOrEqual(15);
    expect(cards.size).toBe(43);
  });

  it('gets category practice within the category and near their level', () => {
    const tools = WORDS_ES.filter((w) => w.categories.includes('tools'));
    const session = plan(tools, new Map(), 'naming');
    expect(session).toHaveLength(10);
    expect(Math.max(...session.map((w) => w.difficulty))).toBeLessThanOrEqual(2);
  });
});

it('category practice starts with the due words of the category', () => {
  const food = WORDS_ES.filter((w) => w.categories.includes('food'));
  const cards = new Map([
    ...deck(WORDS_ES.filter((w) => w.categories.includes('animals')), 3, -5),
    ...deck(food.slice(0, 40), 20, 9),
    ...deck(food.slice(40, 43), 20, -1),
  ]);
  const session = plan(food, cards, 'naming');
  expect(session).toHaveLength(10);
  expect(ids(session)).toEqual(expect.arrayContaining(ids(food.slice(40, 43))));
  expect(isDue(cards.get(food[41].id)!, TODAY)).toBe(true);
});

describe('the world map after a first session of the seven continents', async () => {
  const world = figureSource(FIGURE_BANKS.world, await FIGURE_BANKS.world.loadFigure(), 'es');
  const countriesAfter = (right: number, seed: number) => {
    const random = seededRandom(seed);
    const cards = new Map<string, Card>();
    const session = (level: number, today: Date) =>
      planSession({ bank: world.items, usable: world.items, cards, focus: 'naming', level, length: 10, today }, random);
    const first = session(1, TODAY);
    expect(first).toHaveLength(7);
    first.forEach((it, i) => cards.set(it.id, schedule(undefined, i < right ? 'full' : 'lapse', TODAY)));
    const level = computeEMAUpdate(1, targetDifficultyFromAccuracy((100 * right) / 7));
    return count(session(level, addDays(TODAY, 1)), 'country-');
  };

  it('brings no country under 60%, and at most three from 85%', () => {
    for (const seed of SEEDS) {
      for (const right of [0, 2, 4]) expect(countriesAfter(right, seed)).toBe(0);
      for (const right of [6, 7]) {
        expect(countriesAfter(right, seed)).toBeGreaterThan(0);
        expect(countriesAfter(right, seed)).toBeLessThanOrEqual(3);
      }
    }
  });
});
