// Spaced returns inside one session, pure and immutable. An item whose name was
// not fully retrieved comes back after a few others, and once more at the end.
//
// Repetition only helps when it is spaced, so every return needs at least
// MIN_GAP other presentations since the item was last shown. A return without
// that room is dropped: the item is due again the next day anyway. A place on a
// figure returns first as a place trial, so when its naming return is dropped
// the item's last trial of the session is the place trial.

import type { Grade } from './grading';

/** 'name': see the item, find its name. 'place': see the name, find its place. */
export type Direction = 'name' | 'place';

/** Directions of an item's first and second return: of a word, or of a place on a figure. */
export type ReturnDirections = readonly [Direction, 'name'];
export const WORD_RETURNS: ReturnDirections = ['name', 'name'];
export const FIGURE_RETURNS: ReturnDirections = ['place', 'name'];

/** Fewest other presentations between two of the same item. */
const MIN_GAP = 3;
/** Other presentations before a first return, when that many remain. */
const FIRST_RETURN_GAP = 4;

export interface Presentation<T> {
  readonly item: T;
  readonly direction: Direction;
  /** 0 = first presentation, 1 and 2 = returns. */
  readonly pass: 0 | 1 | 2;
}

export interface SessionQueue<T> {
  readonly returns: (item: T) => ReturnDirections;
  /** Current presentation first. Holds at most one presentation per item. */
  readonly upcoming: readonly Presentation<T>[];
  /** Number of first presentations in the session. */
  readonly total: number;
  /** How many more items may start returning; at most half of the session's items do. */
  readonly returningItemsLeft: number;
}

export function createQueue<T extends { id: string }>(
  items: readonly T[],
  returns: (item: T) => ReturnDirections
): SessionQueue<T> {
  if (new Set(items.map((item) => item.id)).size !== items.length) {
    throw new Error('A session cannot contain repeated items');
  }
  return {
    returns,
    upcoming: items.map((item) => ({ item, direction: 'name', pass: 0 })),
    total: items.length,
    returningItemsLeft: Math.floor(items.length / 2),
  };
}

/** The presentation to show now, or undefined when the session is over. */
export function currentPresentation<T>(queue: SessionQueue<T>): Presentation<T> | undefined {
  return queue.upcoming[0];
}

/**
 * Finish the current presentation and schedule its item's return if it needs one.
 * `grade` is the naming trial's grade; a place trial has none and takes null.
 */
export function advanceQueue<T>(queue: SessionQueue<T>, grade: Grade | null): SessionQueue<T> {
  const [done, ...rest] = queue.upcoming;
  if (!done) return queue;
  if ((done.direction === 'name') !== (grade !== null)) {
    throw new Error(`A ${done.direction} trial cannot finish with grade ${grade}`);
  }

  const finished = grade === 'full' || done.pass === 2;
  if (finished || rest.length < MIN_GAP) return { ...queue, upcoming: rest };

  const comeBack = (pass: 1 | 2, position: number) => [
    ...rest.slice(0, position),
    { item: done.item, direction: queue.returns(done.item)[pass - 1], pass },
    ...rest.slice(position),
  ];
  if (done.pass === 1) return { ...queue, upcoming: comeBack(2, rest.length) };
  if (queue.returningItemsLeft === 0) return { ...queue, upcoming: rest };
  return {
    ...queue,
    upcoming: comeBack(1, FIRST_RETURN_GAP),
    returningItemsLeft: queue.returningItemsLeft - 1,
  };
}

/**
 * Drops the current presentation without a grade: the question could not be
 * shown (a photo that failed to load), so the item is neither recorded nor
 * brought back; it is simply left for the next session.
 */
export function skipCurrent<T>(queue: SessionQueue<T>): SessionQueue<T> {
  const [, ...rest] = queue.upcoming;
  return { ...queue, upcoming: rest };
}

export interface QueueProgress {
  /** First presentations completed; returns never move it. */
  readonly done: number;
  readonly total: number;
  readonly isReturn: boolean;
}

export function queueProgress<T>({ upcoming, total }: SessionQueue<T>): QueueProgress {
  return {
    done: total - upcoming.filter((p) => p.pass === 0).length,
    total,
    isReturn: upcoming.length > 0 && upcoming[0].pass > 0,
  };
}
