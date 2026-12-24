// Single source of truth for persisting an exercise trial.
//
// Every trial of every exercise resolves to exactly one call here, which writes
// one attempt row and makes the only decision in the app about moving a
// scheduler card. A wrong first tap is final: retries within a trial are
// practice and are never recorded again.

import { db } from '$lib/db/database';
import { gradeOf, type Grade } from '$lib/engine/grading';
import { schedule } from '$lib/engine/spaced-repetition';
import { cueLevel, type TrialEvidence } from '$lib/engine/trial';
import { getExerciseMeta } from '$lib/exercises/registry';
import type { Attempt, Direction, ExerciseType, Language } from '$lib/types';
import { legacyGrade, type LegacyOutcome } from './legacy-outcome';

export interface TrialInput {
  itemId: string;
  exerciseType: ExerciseType;
  language: Language;
  /** What the patient selected first (empty string on skip). */
  response: string;
  evidence: TrialEvidence | LegacyOutcome;
  /** For exercises that train both directions; 'place' trials never move a card. */
  direction?: Direction;
  /** Whether the item came back after an earlier presentation in this session. */
  repeat?: boolean;
}

export async function recordTrial(input: TrialInput): Promise<void> {
  const { itemId, exerciseType, language, response, evidence, direction, repeat } = input;
  const now = new Date();

  await db.transaction('rw', db.attempts, db.spacedRepetition, async () => {
    await db.attempts.add({
      word_id: itemId,
      exercise_type: exerciseType,
      language,
      response,
      timestamp: now,
      ...evidenceColumns(evidence),
      ...(direction && { direction }),
      ...(repeat && { repeat }),
    });

    const { trialKind } = getExerciseMeta(exerciseType)!;
    const grade = nameGrade(evidence);
    if (trialKind === 'choice' || direction === 'place' || !grade) return;

    const card = await db.spacedRepetition.get({ word_id: itemId, language });
    const primed = trialKind === 'primed-naming';
    // The exercise itself just rehearsed the name, so naming it is no proof that
    // the patient knew it: at most partial, and no basis for a first card.
    if (primed && !card) return;
    const next = schedule(card, primed && grade === 'full' ? 'partial' : grade, now);
    if (next !== card) await db.spacedRepetition.put({ ...next, word_id: itemId, language });
  });
}

/** How well the name was retrieved; null when the trial did not ask for it. */
function nameGrade(evidence: TrialInput['evidence']): Grade | null {
  switch (evidence.kind) {
    case 'naming':
      return gradeOf(evidence);
    case 'choice':
    case 'judgement':
      return null;
    case 'legacy':
      return legacyGrade(evidence);
  }
}

type EvidenceColumns = Pick<
  Attempt,
  | 'correct'
  | 'cue_level_used'
  | 'response_time_ms'
  | 'cue_level_reached'
  | 'wrong_taps'
  | 'self_report'
  | 'report_time_ms'
  | 'asked_category'
>;

function evidenceColumns(evidence: TrialInput['evidence']): EvidenceColumns {
  if (evidence.kind === 'judgement') {
    return {
      correct: evidence.correct,
      response_time_ms: duration(evidence.responseMs),
      asked_category: evidence.category,
    };
  }
  if (evidence.kind === 'legacy') {
    return {
      correct: evidence.correct,
      cue_level_used: evidence.hintsUsed || undefined,
      response_time_ms: duration(evidence.responseMs),
    };
  }
  return {
    correct: evidence.firstTapCorrect,
    cue_level_used: cueLevel(evidence.cueAtFirstTap) || undefined,
    response_time_ms: duration(evidence.responseMs),
    cue_level_reached: cueLevel(evidence.highestCue),
    wrong_taps: evidence.wrongTaps,
    ...(evidence.kind === 'naming' && {
      self_report: evidence.have ? 'have' : 'not',
      report_time_ms: duration(evidence.reportMs),
    }),
  };
}

/** Never negative: the device clock may be set back while the patient answers. */
function duration(ms: number): number {
  return Math.max(0, ms);
}
