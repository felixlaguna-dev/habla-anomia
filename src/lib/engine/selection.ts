// Which items a session presents, and in which order. Pure: the caller brings
// the cards, today's date and, in tests, the random source.
//
// One rule set serves every bank. What an exercise needs is an input: which
// items of the bank it can use, and its focus, which says what it is for.

import type { Item } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';
import { LEARNED, addDays, isDue, type Card } from './spaced-repetition';

/** Most items of a source being learned at a time. No new item enters while the set is full. */
export const LEARNING_SET_CAP = 10;
/** Most of a support session that comes from the learning set. */
export const SUPPORT_FOCUS_SHARE = 0.6;
/** Share of a naming session given to new items, unless there is nothing else to show. */
export const NEW_ITEM_SHARE = 0.3;

/** Days. A learning item overdue by more has been abandoned and frees its place. */
const MAX_OVERDUE = 14;
/** How far above the patient's level an item may be. */
const LEVEL_REACH = 2;
/** Width of the Gaussian over difficulty: one step from the level still weighs ~45%, two ~4%. */
const LEVEL_SIGMA = 0.8;

export type Random = () => number;

/** Cards by item id. An item without one is new: it has never been named. */
export type Cards = ReadonlyMap<string, Card>;

/**
 * - naming: the exercise measures unaided naming, so it reviews what is due and
 *   introduces new items.
 * - support: it practises the words being learned, and shows an item just before
 *   the naming review it is due for only when there is nothing else.
 */
export type FocusKind = 'naming' | 'support';

export interface SessionRequest<T extends Item> {
  /** Every item of the source. The learning set is counted over all of it. */
  bank: readonly T[];
  /** Those of the bank that this session may show. */
  usable: readonly T[];
  cards: Cards;
  focus: FocusKind;
  level: number;
  length: number;
  today: Date;
}

/** The items of a session, in order: at most `length`, never one twice. */
export function planSession<T extends Item>(
  request: SessionRequest<T>,
  random: Random = Math.random
): T[] {
  return request.focus === 'naming' ? planNaming(request, random) : planSupport(request, random);
}

function planNaming<T extends Item>(
  { bank, usable, cards, level, length, today }: SessionRequest<T>,
  random: Random
): T[] {
  const due = dueItems(usable, cards, today);
  const session = oldestFirst(due, cards, random).slice(0, length);
  const introduced = new Set<T>();
  const introduce = (count: number) => {
    for (const item of pickNew(usable, cards, level, count, random, session)) {
      introduced.add(item);
      session.push(item);
    }
  };

  const learning = learningSet(bank, cards, today);
  // Abandoned items under review here are being learned again after it.
  const resumed = session.filter(
    (item) => cards.get(item.id)!.interval < LEARNED && !learning.includes(item)
  );
  const places = LEARNING_SET_CAP - learning.length - resumed.length;
  const newShare = Math.floor(NEW_ITEM_SHARE * length);
  introduce(Math.min(newShare, places, length - session.length));

  const seen = without(usable.filter((item) => cards.has(item.id)), due);
  session.push(...pickByLevel(seen, level, length - session.length, random, session));

  // Too little seen so far to fill the session, as on the first day.
  introduce(Math.min(places - introduced.size, length - session.length));
  // Still next to nothing to show: a few new items, even past the cap.
  introduce(newShare - session.length);
  return interleave(session, random, introduced);
}

function planSupport<T extends Item>(
  { usable, cards, level, length, today }: SessionRequest<T>,
  random: Random
): T[] {
  const learning = learningSet(usable, cards, today);
  const awaitingReview = without(dueItems(usable, cards, today), learning);
  const others = without(usable, [...learning, ...awaitingReview]);

  const session = shuffleArray(learning, random).slice(0, Math.floor(SUPPORT_FOCUS_SHARE * length));
  // Showing an item just before its review spoils it, so those come last.
  for (const pool of [others, awaitingReview]) {
    session.push(...pickByLevel(pool, level, length - session.length, random, session));
  }
  return interleave(session, random);
}

/** The items being learned: named at least once, not yet kept for a week, not abandoned. */
export function learningSet<T extends Item>(bank: readonly T[], cards: Cards, today: Date): T[] {
  const oldestDueDay = addDays(today, -MAX_OVERDUE);
  return bank.filter((item) => {
    const card = cards.get(item.id);
    return !!card && card.interval < LEARNED && !(addDays(card.next_review, 0) < oldestDueDay);
  });
}

/**
 * Up to `count` different items around a level, each as likely as the distance
 * of its difficulty from the level allows; how many share that difficulty does
 * not change an item's own chance. Of the items equally difficult, those related
 * to what is already in the session (`alongside`, or picked before) are avoided.
 */
export function pickByLevel<T extends Item>(
  pool: readonly T[],
  level: number,
  count: number,
  random: Random = Math.random,
  alongside: readonly Item[] = []
): T[] {
  const picked: T[] = [];
  let left = withinReach(pool, level);
  while (picked.length < count && left.length > 0) {
    const { difficulty } = left[drawIndex(left.map((item) => levelWeight(item, level)), random)];
    const tier = left.filter((item) => item.difficulty === difficulty);
    const item = leastRelated(tier, [...alongside, ...picked], random);
    picked.push(item);
    left = without(left, [item]);
  }
  return picked;
}

/**
 * The categories for an exercise that works on a given number of them: first
 * those of the words being learned, then those of other words around the level.
 */
export function pickCategories(
  bank: readonly Item[],
  cards: Cards,
  level: number,
  count: number,
  today: Date,
  random: Random = Math.random
): string[] {
  const learning = shuffleArray(learningSet(bank, cards, today), random);
  const others = pickByLevel(without(bank, learning), level, count, random, learning);
  const categories = [...learning, ...others].map((item) => item.categories[0]);
  return [...new Set(categories)].slice(0, count);
}

/**
 * Orders a session so that neighbours are unrelated where possible. The last
 * third is for items that are not `fresh`, as far as there are any: a new item
 * needs room to come back before the session ends.
 */
export function interleave<T extends Item>(
  items: readonly T[],
  random: Random = Math.random,
  fresh: ReadonlySet<T> = new Set()
): T[] {
  const left = shuffleArray(items, random);
  const ordered: T[] = [];
  const familiar = items.filter((item) => !fresh.has(item)).length;
  const closing = Math.min(Math.floor(items.length / 3), familiar);

  while (left.length > 0) {
    const previous = ordered.at(-1);
    const familiarLeft = left.filter((item) => !fresh.has(item)).length;
    const allowed = familiarLeft > closing || left.length <= closing
      ? left
      : left.filter((item) => fresh.has(item));
    const apart = allowed.filter((item) => !previous || !areRelated(item, previous));
    // The item with most relatives still to place is the hardest to place later.
    const relatives = (item: T) => left.filter((other) => areRelated(item, other)).length;
    const next = maxBy(apart.length > 0 ? apart : allowed, relatives);
    ordered.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return ordered;
}

export const areRelated = (a: Item, b: Item) =>
  a.categories.some((category) => b.categories.includes(category));

/** New items, easiest first, never one that is confusable with an item still being learned. */
function pickNew<T extends Item>(
  bank: readonly T[],
  cards: Cards,
  level: number,
  count: number,
  random: Random,
  alongside: readonly T[]
): T[] {
  const picked: T[] = [];
  const isUnsettled = (id: string) => {
    const card = cards.get(id);
    return card
      ? card.interval < LEARNED
      : [...alongside, ...picked].some((item) => item.id === id);
  };
  let unseen = without(withinReach(bank, level).filter((item) => !cards.has(item.id)), alongside);
  while (picked.length < count) {
    unseen = unseen.filter((item) => !item.confusableWith?.some(isUnsettled));
    if (unseen.length === 0) break;
    const easiest = Math.min(...unseen.map((item) => item.difficulty));
    const tier = unseen.filter((item) => item.difficulty === easiest);
    const item = leastRelated(tier, [...alongside, ...picked], random);
    picked.push(item);
    unseen = without(unseen, [item]);
  }
  return picked;
}

/** Longest overdue first. A date that is not one counts as the longest. */
function oldestFirst<T extends Item>(due: readonly T[], cards: Cards, random: Random): T[] {
  const dueDay = (item: T) => +addDays(cards.get(item.id)!.next_review, 0) || 0;
  return shuffleArray(due, random).sort((a, b) => dueDay(a) - dueDay(b));
}

const withinReach = <T extends Item>(pool: readonly T[], level: number) =>
  pool.filter((item) => item.difficulty <= level + LEVEL_REACH);

const levelWeight = ({ difficulty }: Item, level: number) =>
  Math.exp(-((difficulty - level) ** 2) / (2 * LEVEL_SIGMA ** 2));

/** An index drawn in proportion to the weights. */
function drawIndex(weights: readonly number[], random: Random): number {
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const drawn = weights.findIndex((weight) => (left -= weight) < 0);
  return drawn < 0 ? weights.length - 1 : drawn;
}

const dueItems = <T extends Item>(items: readonly T[], cards: Cards, today: Date) =>
  items.filter((item) => cards.has(item.id) && isDue(cards.get(item.id)!, today));

/** An item with the fewest relatives among those already chosen. */
function leastRelated<T extends Item>(pool: readonly T[], chosen: readonly Item[], random: Random): T {
  return maxBy(shuffleArray(pool, random), (item) => -chosen.filter((other) => areRelated(item, other)).length);
}

/** The first of the items that score highest. */
function maxBy<T>(items: readonly T[], score: (item: T) => number): T {
  return items
    .map((item) => ({ item, score: score(item) }))
    .reduce((best, candidate) => (candidate.score > best.score ? candidate : best)).item;
}

function without<T>(items: readonly T[], excluded: readonly T[]): T[] {
  const out = new Set(excluded);
  return items.filter((item) => !out.has(item));
}
