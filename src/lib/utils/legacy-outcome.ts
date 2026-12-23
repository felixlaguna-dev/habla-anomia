// TEMPORARY. Exercises not yet on the shared trial flow (engine/trial.ts) only
// know whether the first tap was right and how many hints came before it. This
// adapter turns that into a grade. Each migration ticket of epic ha-0xsf moves
// its component to real trial evidence; the last one deletes this file.
//
// Components still reporting a legacy outcome:
//   naming:        PictureNaming, SentenceCompletion, GeoMap (world and Spain)
//   primed naming: SemanticFeatures, PhonologicalCueing
//   choice (recorded, never graded): CategorySorting, GenerativeNaming,
//     WordMatching, OppositesSynonyms, OddOneOut, ListenChoose, YesNo

import type { Grade } from '$lib/engine/grading';

export interface LegacyOutcome {
  readonly kind: 'legacy';
  /** Whether the FIRST tap was correct; false on a skip. Retries never change this. */
  readonly correct: boolean;
  /** Hints or cues shown before the first tap. */
  readonly hintsUsed?: number;
  readonly responseMs: number;
}

export function legacyGrade({ correct, hintsUsed = 0 }: LegacyOutcome): Grade {
  if (!correct) return 'lapse';
  return hintsUsed === 0 ? 'full' : 'partial';
}
