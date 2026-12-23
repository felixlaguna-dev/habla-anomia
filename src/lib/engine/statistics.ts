import { accuracyByCategory, accuracyByExercise } from '$lib/db/attempts';
import type { Attempt, Session } from '$lib/types';
import { dayKey } from '$lib/utils/day-key';
import { lastDays } from './practice-time';

/**
 * Finished sessions of the last `days` days, and their accuracy: the average of
 * the daily averages, so a day with many sessions weighs no more than another.
 */
export function summarizeSessions(
  sessions: readonly Session[],
  days: number,
  today: Date
): { totalSessions: number; overallAccuracy: number } {
  const range = new Set(lastDays(today, days));
  const byDay = new Map<string, number[]>();
  let totalSessions = 0;
  for (const { started_at, ended_at, accuracy } of sessions) {
    const day = dayKey(started_at);
    if (!ended_at || !range.has(day)) continue;
    totalSessions++;
    byDay.set(day, [...(byDay.get(day) ?? []), accuracy]);
  }
  return { totalSessions, overallAccuracy: average([...byDay.values()].map(average)) };
}

/** Accuracy per category with attempt counts, best first. */
export async function categoryBreakdownOf(
  attempts: readonly Attempt[]
): Promise<{ category: string; accuracy: number; attempts: number }[]> {
  const data = await accuracyByCategory(attempts);
  return data.map(({ category, accuracy, total }) => ({ category, accuracy, attempts: total }));
}

/** Accuracy per exercise type with attempt counts, best first. */
export function exerciseBreakdownOf(
  attempts: readonly Attempt[]
): { exercise: string; accuracy: number; attempts: number }[] {
  return accuracyByExercise(attempts).map(({ exercise_type, accuracy, total }) => ({
    exercise: exercise_type,
    accuracy,
    attempts: total,
  }));
}

/**
 * Determine whether performance is improving, stable, or declining by
 * comparing the average accuracy of the first half of the given daily
 * accuracy points to the second half. Days with no attempts (`total === 0`)
 * are ignored, and fewer than two active days reads as "stable".
 */
export function calculateImprovementTrend(
  dailyAccuracy: ReadonlyArray<{ accuracy: number; total: number }>
): 'improving' | 'stable' | 'declining' {
  // Filter out days with no attempts
  const active = dailyAccuracy.filter(d => d.total > 0);

  if (active.length < 2) return 'stable';

  const mid = Math.floor(active.length / 2);
  const firstHalf = active.slice(0, mid);
  const secondHalf = active.slice(mid);

  const avgFirst = average(firstHalf.map(d => d.accuracy));
  const avgSecond = average(secondHalf.map(d => d.accuracy));

  const THRESHOLD = 5; // percentage-point threshold for "stable"

  if (avgSecond - avgFirst > THRESHOLD) return 'improving';
  if (avgFirst - avgSecond > THRESHOLD) return 'declining';
  return 'stable';
}

// ─── Helpers ────────────────────────────────────────────────────────────

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}
