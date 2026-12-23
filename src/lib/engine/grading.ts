import type { NamingEvidence } from './trial';

/**
 * How well a name was retrieved:
 * - full:    the patient had it, and the first tap was correct with no cue shown.
 * - partial: first tap correct, but after "No me sale" or after a cue.
 * - lapse:   first tap wrong.
 */
export type Grade = 'full' | 'partial' | 'lapse';

/** Grade a naming trial. Choice and place trials carry no retrieval evidence and have no grade. */
export function gradeOf({ have, cueAtFirstTap, firstTapCorrect }: NamingEvidence): Grade {
  if (!firstTapCorrect) return 'lapse';
  return have && cueAtFirstTap === null ? 'full' : 'partial';
}
