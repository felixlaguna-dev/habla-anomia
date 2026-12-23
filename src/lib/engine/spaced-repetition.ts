// Spaced-repetition scheduler (SM-2 intervals, graded by how the name was
// retrieved). Pure: no database, and the caller passes today's date in.

import type { Grade } from './grading';

/** Days. From this interval on, an item has left the learning set. */
export const LEARNED = 7;
/** Days. From this interval on, an item counts as mastered. */
export const MASTERED = 28;
/** Days. Longest wait between reviews. */
export const MAX_INTERVAL = 90;

export const MIN_EASE = 1.3;
export const MAX_EASE = 2.5;
export const INITIAL_EASE = 2.5;

export interface Card {
  /** Days between the last review and the next one. */
  interval: number;
  ease_factor: number;
  /**
   * The day the card is due. Only the local calendar day means anything:
   * compare it with {@link isDue}, never by the hour.
   */
  next_review: Date;
}

/**
 * The card after a naming trial graded `grade` on `today`. Without a card this
 * is the item's first encounter. A card that is not due yet is returned as it
 * is: repeating an item on the same day proves nothing about the next one.
 */
export function schedule<C extends Card>(card: C | undefined, grade: Grade, today: Date): C | Card {
  if (!card) {
    const interval = grade === 'full' ? LEARNED : 1;
    return { interval, ease_factor: INITIAL_EASE, next_review: addDays(today, interval) };
  }
  if (!isDue(card, today)) return card;

  const interval = nextInterval(card, grade);
  return {
    ...card,
    interval,
    ease_factor: clampEase(card.ease_factor + EASE_CHANGE[grade]),
    next_review: addDays(today, interval),
  };
}

const EASE_CHANGE: Record<Grade, number> = { full: 0.1, partial: 0, lapse: -0.2 };

function nextInterval({ interval, ease_factor }: Card, grade: Grade): number {
  switch (grade) {
    case 'full': {
      // Mastery is confirmed at exactly MASTERED days before the wait grows further.
      const limit = interval < MASTERED ? MASTERED : MAX_INTERVAL;
      // At least a day longer than a partial success would give, even at low ease.
      return Math.min(Math.max(interval + 2, Math.round(interval * ease_factor)), limit);
    }
    case 'partial':
      return Math.min(interval + 1, MASTERED - 1);
    case 'lapse':
      return Math.min(Math.max(Math.floor(interval / 2), 1), LEARNED - 1);
  }
}

export function clampEase(ease: number): number {
  return Math.min(Math.max(ease, MIN_EASE), MAX_EASE);
}

/**
 * Whether to review the card on `today`, by local calendar day. The only due
 * rule in the app. A card waits while its day is ahead, but never longer than
 * its own interval: a date beyond that (or no valid date) comes from a wrong
 * device clock or damaged data, and waiting for it would freeze the card.
 */
export function isDue({ next_review, interval }: Card, today: Date): boolean {
  const dueDay = addDays(next_review, 0);
  const isWaiting = addDays(today, 0) < dueDay && dueDay <= addDays(today, interval);
  return !isWaiting;
}

/**
 * The local calendar day `days` after `date`, as a Date at noon. Noon keeps the
 * day the same across clock changes and when the device moves a few time zones.
 */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}
