import { getAccuracyByExercise } from '$lib/db/attempts';
import { getExerciseMeta } from '$lib/exercises/registry';
import type { ExerciseType, Language } from '$lib/types';

/** Number of exercises recommended per day. */
const PLAN_SIZE = 3;

export interface DailyPlanEntry {
  type: ExerciseType;
  /** Whether the user had practised this type before today. */
  tried: boolean;
}

/**
 * Today's recommended exercises: untried types first (in `availableTypes`
 * order), then the weakest of the tried ones. Naming exercises are listed before
 * the others: rehearsing a name first would spoil its review.
 *
 * Derived only from attempts made before today, so practising never changes
 * the plan it belongs to: completed exercises stay in it and count as done.
 */
export async function getDailyPlan(
  language: Language,
  availableTypes: readonly ExerciseType[]
): Promise<DailyPlanEntry[]> {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const accuracies = await getAccuracyByExercise(language, startOfToday);

  const triedTypes = new Set(accuracies.map((a) => a.exercise_type));
  const untried = availableTypes.filter((type) => !triedTypes.has(type));
  const weakestFirst = accuracies
    .filter((a) => availableTypes.includes(a.exercise_type))
    .sort((a, b) => a.accuracy - b.accuracy)
    .map((a) => a.exercise_type);

  const isSupport = (type: ExerciseType) => getExerciseMeta(type)!.trialKind !== 'naming';
  return [...untried, ...weakestFirst]
    .slice(0, PLAN_SIZE)
    .sort((a, b) => Number(isSupport(a)) - Number(isSupport(b)))
    .map((type) => ({ type, tried: triedTypes.has(type) }));
}
