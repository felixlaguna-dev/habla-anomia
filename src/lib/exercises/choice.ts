// A choice trial — pick the right option — for the exercises that ask the
// patient to recognise, sort or match instead of naming. The trial machine is
// engine/trial.ts; this is what the six choice views need on top of it. Pure.

import {
  evidenceOf, isAnswerRevealed, startTrial,
  type ChoiceEvidence, type RevealState, type TrialEvent, type TrialState,
} from '$lib/engine/trial';

/** Starts a choice trial: the options are on show at once, with no self-report and no hints. */
export function startChoice(optionCount: number, answers: readonly number[], now: number): TrialState {
  return startTrial({ askFirst: false, hints: new Set(), optionCount, answers }, now);
}

/**
 * What each option looks like: a wrong tap crossed out, a right option marked
 * while it still has to be tapped, and green once the trial has ended on it.
 */
export type ChoiceCard = 'default' | 'crossed' | 'answer' | 'correct';

export function choiceCards(state: TrialState): ChoiceCard[] {
  const { optionCount, answers } = state.setup;
  const shown = isAnswerRevealed(state);
  return Array.from({ length: optionCount }, (_, i) => {
    if (state.disabled.includes(i)) return 'crossed';
    if (!shown || !answers.includes(i)) return 'default';
    return state.phase === 'reveal' ? 'correct' : 'answer';
  });
}

/** What Enter does while the answer is on show but still has to be tapped: tap it. */
export function tapAnswer(state: TrialState): TrialEvent | null {
  return state.phase === 'choose' && isAnswerRevealed(state)
    ? { type: 'tap', index: state.setup.answers[0] }
    : null;
}

export interface ChoiceOutcome {
  readonly evidence: ChoiceEvidence;
  /** The right answer on the first try: the only case that moves on by itself. */
  readonly clean: boolean;
}

/** How the trial went: its choice evidence, and whether the first try was clean. */
export function choiceOutcome(state: RevealState): ChoiceOutcome {
  const evidence = evidenceOf(state);
  if (evidence.kind !== 'choice') throw new Error('A choice trial has no self-report');
  // Choice trials carry no hints: a right first tap was made with no cue shown.
  return { evidence, clean: evidence.firstTapCorrect };
}
