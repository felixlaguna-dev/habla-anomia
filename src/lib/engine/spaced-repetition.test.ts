import { describe, it, expect, afterEach } from 'vitest';
import {
  schedule,
  isDue,
  addDays,
  INITIAL_EASE,
  LEARNED,
  MASTERED,
  MAX_EASE,
  MAX_INTERVAL,
  MIN_EASE,
  type Card,
} from './spaced-repetition';
import type { Grade } from './grading';

const TODAY = new Date(2026, 5, 10, 10, 0);
const INTERVALS = Array.from({ length: MAX_INTERVAL }, (_, i) => i + 1);
const EASES = Array.from({ length: 25 }, (_, i) => (130 + 5 * i) / 100); // 1.30, 1.35 … 2.50

const dueCard = (interval: number, ease_factor = INITIAL_EASE): Card => ({
  interval,
  ease_factor,
  next_review: TODAY,
});
const intervalAfter = (interval: number, grade: Grade, ease?: number) =>
  schedule(dueCard(interval, ease), grade, TODAY).interval;

/** Name the item on every day it is due; returns [day, interval] after each trial. */
function run(grades: Grade[]): Array<[day: number, interval: number]> {
  let card: Card | undefined;
  let day = 0;
  return grades.map((grade) => {
    card = schedule(card, grade, addDays(TODAY, day));
    const step: [number, number] = [day, card.interval];
    day += card.interval;
    return step;
  });
}

describe('constants', () => {
  it('are the approved values', () => {
    expect([LEARNED, MASTERED, MAX_INTERVAL]).toEqual([7, 28, 90]);
    expect([MIN_EASE, INITIAL_EASE, MAX_EASE]).toEqual([1.3, 2.5, 2.5]);
  });
});

describe('first encounter', () => {
  it.each([
    ['full', 7],
    ['partial', 1],
    ['lapse', 1],
  ] as const)('%s creates a card due in %i day(s) with the initial ease', (grade, interval) => {
    const card = schedule(undefined, grade, TODAY);
    expect(card).toMatchObject({ interval, ease_factor: 2.5 });
    expect(card.next_review.toDateString()).toBe(addDays(TODAY, interval).toDateString());
  });
});

describe('grading table on a due card', () => {
  it.each([
    // grade, interval, ease → interval, ease
    ['full', 1, 2.5, 3, 2.5],
    ['full', 3, 2.0, 6, 2.1],
    ['full', 1, 1.3, 3, 1.4], // always longer than a partial would give
    ['full', 4, 1.3, 6, 1.4],
    ['full', 20, 2.5, 28, 2.5], // stops at 28 on the way up
    ['full', 27, 2.5, 28, 2.5],
    ['full', 28, 2.5, 70, 2.5],
    ['full', 70, 2.5, 90, 2.5], // ceiling
    ['full', 90, 2.5, 90, 2.5],
    ['partial', 1, 2.0, 2, 2.0],
    ['partial', 26, 2.0, 27, 2.0],
    ['partial', 27, 2.0, 27, 2.0],
    ['partial', 90, 2.0, 27, 2.0], // no longer mastered
    ['lapse', 1, 2.5, 1, 2.3],
    ['lapse', 7, 2.5, 3, 2.3],
    ['lapse', 12, 2.5, 6, 2.3],
    ['lapse', 90, 2.5, 6, 2.3],
    ['lapse', 5, 1.4, 2, 1.3], // ease floor
  ] as const)('%s: interval %i, ease %f → %i, %f', (grade, i, ease, interval, newEase) => {
    const next = schedule(dueCard(i, ease), grade, TODAY);
    expect(next.interval).toBe(interval);
    expect(next.ease_factor).toBeCloseTo(newEase, 10);
    expect(next.next_review.toDateString()).toBe(addDays(TODAY, interval).toDateString());
  });

  it('counts the new interval from the day of practice, not from the missed due day', () => {
    const overdue = { ...dueCard(3), next_review: addDays(TODAY, -20) };
    expect(schedule(overdue, 'full', TODAY).next_review.toDateString()).toBe(
      addDays(TODAY, 8).toDateString()
    );
  });
});

describe('paths', () => {
  it('failed first encounter, then only full successes', () => {
    const path = run(['lapse', 'full', 'full', 'full', 'full', 'full', 'full']);
    expect(path.map(([, interval]) => interval)).toEqual([1, 3, 8, 20, 28, 70, 90]);
  });

  it('always partial leaves the learning set at the 7th naming trial, on day 21', () => {
    const path = run(Array(7).fill('partial'));
    expect(path.map(([day]) => day)).toEqual([0, 1, 3, 6, 10, 15, 21]);
    expect(path.findIndex(([, interval]) => interval >= LEARNED)).toBe(6);
  });
});

describe('invariants for every interval and ease', () => {
  const all = EASES.flatMap((ease) => INTERVALS.map((i) => ({ ease, i })));

  /** Interval/ease pairs that break a rule, in one assertion: there are thousands of pairs. */
  const violations = (holds: (i: number, ease: number) => boolean) => all.filter(({ i, ease }) => !holds(i, ease));

  it('orders lapse < partial < full, with no exception: no cap ever levels two grades', () => {
    expect(
      violations((i, ease) => {
        const partial = intervalAfter(i, 'partial', ease);
        return intervalAfter(i, 'lapse', ease) < partial && partial < intervalAfter(i, 'full', ease);
      })
    ).toEqual([]);
  });

  it('stops at exactly 28 before going past it', () => {
    expect(violations((i, ease) => i >= MASTERED || intervalAfter(i, 'full', ease) <= MASTERED)).toEqual([]);
  });

  it('keeps ease within 1.3–2.5 and the interval within 1–90', () => {
    const inRange = ({ interval, ease_factor }: Card) =>
      ease_factor >= MIN_EASE && ease_factor <= MAX_EASE && interval >= 1 && interval <= MAX_INTERVAL;
    expect(
      violations((i, ease) =>
        (['full', 'partial', 'lapse'] as const).every((grade) => inRange(schedule(dueCard(i, ease), grade, TODAY)))
      )
    ).toEqual([]);
  });
});

describe('a card moves only when it is due', () => {
  it.each(['full', 'partial', 'lapse'] as const)('%s leaves a card due tomorrow unchanged', (grade) => {
    const card = { ...dueCard(8), next_review: addDays(TODAY, 1) };
    expect(schedule(card, grade, TODAY)).toBe(card);
  });

  it('is due from 00:00 of the due day, whatever the time of practice', () => {
    for (const practisedAt of [new Date(2026, 5, 10, 0, 0), TODAY, new Date(2026, 5, 10, 23, 59, 59)]) {
      const card = schedule(undefined, 'lapse', practisedAt);
      expect(isDue(card, new Date(2026, 5, 10, 23, 59, 59))).toBe(false);
      expect(isDue(card, new Date(2026, 5, 11, 0, 0))).toBe(true);
    }
  });

  it('waits from the day after the last review until the due day', () => {
    const waiting = (daysAhead: number, interval: number) =>
      !isDue({ ...dueCard(interval), next_review: addDays(TODAY, daysAhead) }, TODAY);
    expect([-1, 0, 1, 6, 7, 8].map((d) => waiting(d, 7))).toEqual([false, false, true, true, true, false]);
  });

  it.each([
    ['an unusable date', { interval: 120_000_000, next_review: new Date(NaN) }],
    ['a date further away than its interval', { interval: 7, next_review: new Date(2031, 0, 1) }],
  ])('is due, and moves again, with %s', (_, over) => {
    const stuck = { ...dueCard(7), ...over };
    expect(isDue(stuck, TODAY)).toBe(true);
    const next = schedule(stuck, 'lapse', TODAY);
    expect(isDue(next, TODAY)).toBe(false);
    expect(isDue(next, addDays(TODAY, next.interval))).toBe(true);
  });

  it('stays due on every later day', () => {
    expect(isDue(schedule(undefined, 'lapse', TODAY), new Date(2027, 0, 1))).toBe(true);
  });
});

describe('daylight saving changes (Europe/Madrid)', () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    process.env.TZ = originalTz;
    if (originalTz === undefined) delete process.env.TZ;
  });

  it.each([
    ['spring, a 23-hour day', [2026, 2, 28], [2026, 2, 29], [2026, 2, 30]],
    ['autumn, a 25-hour day', [2026, 9, 24], [2026, 9, 25], [2026, 9, 26]],
  ] as const)('%s counts as one day', (_, before, change, after) => {
    process.env.TZ = 'Europe/Madrid';
    const at = ([y, m, d]: readonly [number, number, number], h: number, min = 0) =>
      new Date(y, m, d, h, min);
    // Guard: the clock really changes on that day.
    expect(at(before, 12).getTimezoneOffset()).not.toBe(at(after, 12).getTimezoneOffset());

    for (const hour of [0, 10, 23]) {
      const first = schedule(undefined, 'lapse', at(before, hour, 30)); // 1 day
      expect(isDue(first, at(before, 23, 59))).toBe(false);
      expect(isDue(first, at(change, 0))).toBe(true);

      const second = schedule({ ...first, interval: 1, ease_factor: 1.3 }, 'partial', at(change, hour, 30)); // 2 days
      expect(second.interval).toBe(2);
      expect(isDue(second, at(after, 23, 59))).toBe(false);
      expect(isDue(second, addDays(at(after, 0), 1))).toBe(true);
    }
  });

  it('stores the due day at local noon on both sides of the change', () => {
    process.env.TZ = 'Europe/Madrid';
    const card = schedule(undefined, 'full', new Date(2026, 2, 26, 23, 30)); // change on the 29th
    expect([card.next_review.getDate(), card.next_review.getHours()]).toEqual([2, 12]);
  });

  it('keeps the due day when the device moves to the next time zone', () => {
    process.env.TZ = 'Europe/Madrid';
    const card = schedule(undefined, 'lapse', new Date(2026, 2, 28, 10)); // due on the 29th
    process.env.TZ = 'Atlantic/Canary';
    expect(isDue(card, new Date(2026, 2, 28, 22))).toBe(false);
    expect(isDue(card, new Date(2026, 2, 29, 8))).toBe(true);
  });
});
