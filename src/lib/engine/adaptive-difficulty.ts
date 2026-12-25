/**
 * Gradual adaptive difficulty: one level per exercise type.
 *
 * - Each exercise type has a float level (1.0–5.0) persisted in settings KV.
 * - After every session the level updates via EMA (α = 0.3) from session accuracy.
 * - Selection (selection.ts) centres its choice of items on the level, and foils.ts
 *   chooses closer wrong options as it rises.
 */

import type { ExerciseType, Language } from '$lib/types';
import { EXERCISE_TYPES } from '$lib/exercises/registry';
import { getSetting, setSetting } from '$lib/db/settings';
import { getRecentFirstTries } from '$lib/db/attempts';

// ─── Constants ───────────────────────────────────────────────────────────

/** EMA smoothing factor — moderate responsiveness (30% new, 70% old). */
export const EMA_ALPHA = 0.3;

export const MIN_LEVEL = 1.0;
export const MAX_LEVEL = 5.0;

/** Settings KV key for the per-exercise-type difficulty levels. */
const SETTINGS_KEY = 'difficulty_levels';

// ─── Pure functions ──────────────────────────────────────────────────────

/** Clamp a level to the valid range [1.0, 5.0]. */
export function clampLevel(level: number): number {
  return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, level));
}

/**
 * Map a session accuracy (0–100) to a target difficulty level for EMA updates.
 * Returns a float at the center of each band so the EMA has a clear target:
 *
 *   < 60  → 1.5
 *   60–75 → 2.5
 *   75–85 → 3.5
 *   ≥ 85  → 4.5
 *
 * For legacy migration, `targetDifficultyFromAccuracy(accuracy) + 0.5` yields
 * the same integer levels (2–5) the old hard-cap system used.
 */
export function targetDifficultyFromAccuracy(accuracy: number): number {
  if (accuracy < 60) return 1.5;
  if (accuracy < 75) return 2.5;
  if (accuracy < 85) return 3.5;
  return 4.5;
}

/**
 * Apply EMA: blend a target onto an old level.
 * `newLevel = α * target + (1 − α) * oldLevel`
 */
export function computeEMAUpdate(
  oldLevel: number,
  target: number,
  alpha: number = EMA_ALPHA
): number {
  return clampLevel(alpha * target + (1 - alpha) * oldLevel);
}

// ─── DB-backed functions ─────────────────────────────────────────────────

/**
 * Read all per-exercise-type difficulty levels from settings KV.
 * Returns an empty object if never set (call `getDifficultyLevel` to
 * lazily initialize / migrate).
 */
export async function getDifficultyLevels(): Promise<Record<string, number>> {
  const stored = await getSetting<Record<string, number>>(SETTINGS_KEY);
  return stored ?? {};
}

/**
 * Get the difficulty level for a single exercise type.
 *
 * If no level is stored for the type yet, this triggers a one-time lazy
 * migration: seeds all uninitialized exercise types from the user's rolling
 * accuracy (matching the legacy accuracy→difficulty thresholds). New users
 * with no attempt history start at 1.0 across the board.
 */
export async function getDifficultyLevel(
  exerciseType: ExerciseType,
  language?: Language
): Promise<number> {
  const levels = await getDifficultyLevels();
  const existing = levels[exerciseType];
  if (existing !== undefined) return existing;

  // Seed missing types from accuracy, falling back to MIN_LEVEL for new users.
  const lang = language ?? 'es';
  const recent = await getRecentFirstTries(50, lang);
  let seedLevel: number;
  if (recent.length > 0) {
    const correct = recent.filter(a => a.correct).length;
    const accuracy = (correct / recent.length) * 100;
    seedLevel = targetDifficultyFromAccuracy(accuracy) + 0.5;
  } else {
    seedLevel = MIN_LEVEL;
  }

  // Seed all uninitialized types with the same value.
  const updated = { ...levels };
  for (const type of EXERCISE_TYPES) {
    if (updated[type] === undefined) {
      updated[type] = seedLevel;
    }
  }
  await setSetting(SETTINGS_KEY, updated);
  return updated[exerciseType];
}

/**
 * Persist all difficulty levels.
 */
export async function setDifficultyLevels(
  levels: Record<string, number>
): Promise<void> {
  await setSetting(SETTINGS_KEY, levels);
}

/**
 * Update a single exercise type's level via EMA after a session ends.
 *
 * Reads the stored level, maps session accuracy to a target, and applies
 * the EMA blend: `newLevel = α * target + (1−α) * oldLevel`.
 *
 * Returns the new stored level.
 */
export async function updateDifficultyAfterSession(
  exerciseType: ExerciseType,
  sessionAccuracy: number
): Promise<number> {
  const levels = await getDifficultyLevels();
  const oldLevel = levels[exerciseType] ?? MIN_LEVEL;
  const target = targetDifficultyFromAccuracy(sessionAccuracy);
  const newLevel = computeEMAUpdate(oldLevel, target);
  await setDifficultyLevels({ ...levels, [exerciseType]: newLevel });
  return newLevel;
}
