// Practice time, derived from the attempts that are already stored. Pure: no
// database, and the caller passes today's date in.
//
// Within a sitting every attempt is worth the time since the previous one: that
// spans the answer, its feedback and the retries. Returns within a session count
// too, and so do sessions left half way, because their attempts are kept.

import { addDays } from './spaced-repetition';
import type { Attempt } from '$lib/types';
import { dayKey } from '$lib/utils/day-key';

const HOUR_MS = 60 * 60 * 1000;

/**
 * The most one attempt can be worth, so that an idle tablet does not count as
 * practice. It fits the longest trial, semantic features: five choices at about
 * 15 s each, plus about 2 s of feedback after every one.
 */
export const MAX_TRIAL_MS = 90 * 1000;

/** Without an answer for longer than this, the patient had left: a new sitting starts. */
const SITTING_BREAK_MS = 5 * 60 * 1000;

/** Total practice at which naming gains are expected; every further one is a new milestone. */
const MILESTONE_HOURS = 20;

/** Days since the last practice from which the patient is welcomed back. */
const RETURN_DAYS = 3;

export type TimedAttempt = Pick<Attempt, 'timestamp' | 'response_time_ms' | 'report_time_ms'>;

/** Milliseconds practised per local calendar day. Every day with an attempt has an entry. */
export type PracticeByDay = ReadonlyMap<string, number>;

export function practiceByDay(attempts: readonly TimedAttempt[]): PracticeByDay {
  const sorted = [...attempts].sort((a, b) => +a.timestamp - +b.timestamp);
  const byDay = new Map<string, number>();
  let previous = -Infinity;
  for (const attempt of sorted) {
    const day = dayKey(attempt.timestamp);
    byDay.set(day, (byDay.get(day) ?? 0) + practiceOf(attempt, previous));
    previous = +attempt.timestamp;
  }
  return byDay;
}

function practiceOf(attempt: TimedAttempt, previous: number): number {
  const gap = +attempt.timestamp - previous;
  if (gap <= SITTING_BREAK_MS) return Math.min(gap, MAX_TRIAL_MS);
  // The first attempt of a sitting: only the time spent answering it is known.
  // Stored times can be negative: the device clock may have been set back.
  const answering = Math.max(0, attempt.report_time_ms ?? 0) + Math.max(0, attempt.response_time_ms ?? 0);
  return Math.min(answering, MAX_TRIAL_MS);
}

export function totalPractice(byDay: PracticeByDay): number {
  return practiceIn(byDay, [...byDay.keys()]).ms;
}

/** Time practised over the given days, and on how many of them there was practice. */
export function practiceIn(byDay: PracticeByDay, days: readonly string[]): { ms: number; days: number } {
  const practised = days.filter((day) => byDay.has(day));
  return { ms: practised.reduce((sum, day) => sum + byDay.get(day)!, 0), days: practised.length };
}

/** The seven days, Monday first, of the week `today` is in. */
export function weekOf(today: Date): string[] {
  const sinceMonday = (today.getDay() + 6) % 7;
  return lastDays(addDays(today, 6 - sinceMonday), 7);
}

/** `count` days in a row, ending on `today`. */
export function lastDays(today: Date, count: number): string[] {
  return Array.from({ length: count }, (_, i) => dayKey(addDays(today, i - count + 1)));
}

export interface Milestone {
  /** Milestones already behind; they are never lost. */
  reached: number;
  reachedHours: number;
  nextHours: number;
  /** Total practice as a share of the next milestone, 0 to 100. There is always a next one. */
  percent: number;
}

export function milestoneOf(totalMs: number): Milestone {
  const hours = totalMs / HOUR_MS;
  const reached = Math.floor(hours / MILESTONE_HOURS);
  const nextHours = (reached + 1) * MILESTONE_HOURS;
  return { reached, reachedHours: reached * MILESTONE_HOURS, nextHours, percent: (hours / nextHours) * 100 };
}

/** Whether the last practice was three or more calendar days ago. */
export function isReturning(lastPractice: Date | undefined, today: Date): boolean {
  return !!lastPractice && dayKey(lastPractice) <= dayKey(addDays(today, -RETURN_DAYS));
}
