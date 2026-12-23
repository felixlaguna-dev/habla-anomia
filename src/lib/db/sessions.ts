import { db } from './database';
import { dayKey } from '$lib/utils/day-key';
import type { Session, Language, ExerciseType } from '$lib/types';

/**
 * Build a Set of exercise types completed today from pre-fetched sessions.
 * Pure function — no extra IDB round-trip. Uses local date components to stay
 * consistent with `dayKey` and streak logic (not UTC `toISOString`).
 */
export function completedTypesToday(sessions: Session[]): Set<ExerciseType> {
  const now = new Date();
  const todayKey = dayKey(now);
  const types = new Set<ExerciseType>();
  for (const s of sessions) {
    if (!s.ended_at) continue;
    if (dayKey(s.ended_at) === todayKey) {
      for (const t of s.exercise_types ?? []) types.add(t);
    }
  }
  return types;
}

/**
 * Create a new session and return its auto-generated id.
 */
export async function startSession(
  language: Language,
  exerciseType: ExerciseType
): Promise<number> {
  return db.sessions.add({
    started_at: new Date(),
    exercises_completed: 0,
    accuracy: 0,
    language,
    exercise_types: [exerciseType]
  });
}

/**
 * Finalize a session with final accuracy and exercise count.
 */
export async function endSession(
  id: number,
  accuracy: number,
  exercisesCompleted: number
): Promise<void> {
  await db.sessions.update(id, {
    ended_at: new Date(),
    accuracy,
    exercises_completed: exercisesCompleted
  });
}

/**
 * Delete a session that was abandoned before completion.
 *
 * Invariant: a session row with no `ended_at` is transient — it is deleted on
 * abandon (restart, back-button navigation, component destroy). Only sessions
 * finalised via `endSession` should persist. The destroy callback cannot fire
 * on tab-close, so `cleanupAbandonedSessions` runs at startup to sweep any
 * stragglers and enforce the invariant.
 */
export async function deleteSession(id: number): Promise<void> {
  await db.sessions.delete(id);
}

/**
 * Delete all sessions that were never finalised (no `ended_at`).
 * Called once at startup to clean up orphans left by tab-close or crash.
 */
export async function cleanupAbandonedSessions(): Promise<void> {
  const orphaned = await db.sessions.filter(s => !s.ended_at).primaryKeys();
  if (orphaned.length > 0) {
    await db.sessions.bulkDelete(orphaned);
  }
}

/**
 * Get recent sessions for a language, most recent first.
 */
export async function getSessions(
  language: Language,
  limit: number = 20
): Promise<Session[]> {
  return db.sessions
    .where('language')
    .equals(language)
    .reverse()
    .sortBy('started_at')
    .then(arr => arr.slice(0, limit));
}

/**
 * Get a single session by id.
 */
export async function getSessionById(id: number): Promise<Session | undefined> {
  return db.sessions.get(id);
}
