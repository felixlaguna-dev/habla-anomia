// Trial state machine shared by every exercise trial.
//
// Pure: the caller passes the time in, and drives audio, animation and
// persistence from the states that come out. `now` is in milliseconds and must
// come from one monotonic clock for the whole trial (performance.now(), not
// Date.now(), which jumps when the device corrects its time). A trial never ends on an error:
// the only way out of 'choose' is tapping the correct option.

import type { Category } from '$lib/types';

/** Help the patient can be shown, in its fixed escalation order. */
export type Cue = 'meaning' | 'sound' | 'answer';
/** Cues an item may or may not have. The answer is always available, after all of them. */
export type Hint = Exclude<Cue, 'answer'>;

const HINT_ORDER: readonly Hint[] = ['meaning', 'sound'];

const CUE_LEVELS: Record<Cue, number> = { meaning: 1, sound: 2, answer: 3 };

/** Ordinal of a cue for storage: the same number whatever the item's ladder contains. */
export function cueLevel(cue: Cue | null): number {
  return cue === null ? 0 : CUE_LEVELS[cue];
}

export interface TrialSetup {
  /** Naming trials ask "can you say it?" before showing options; choice and place trials do not. */
  readonly askFirst: boolean;
  /** Which hints this item has. They are always shown in the fixed order, then the answer. */
  readonly hints: ReadonlySet<Hint>;
  readonly optionCount: number;
  /** The options that are right: a tap on any of them ends the trial (a word may fit more than one bin). */
  readonly answers: readonly number[];
}

export type TrialEvent =
  | { readonly type: 'report'; readonly have: boolean }
  | { readonly type: 'tap'; readonly index: number }
  | { readonly type: 'cue' };

interface SelfReport {
  readonly have: boolean;
  readonly at: number;
}

interface FirstTap {
  readonly index: number;
  /** Cue on screen when the tap was made. */
  readonly cue: Cue | null;
  readonly at: number;
}

interface TrialBase {
  readonly setup: TrialSetup;
  readonly startedAt: number;
  /** Cue currently shown. Cues only escalate, so this is also the highest one reached. */
  readonly cue: Cue | null;
  /** Options already tapped by mistake. */
  readonly disabled: readonly number[];
  readonly report: SelfReport | null;
  readonly firstTap: FirstTap | null;
}

/** Stimulus and invitation only; no options yet. */
export interface AttemptState extends TrialBase {
  readonly phase: 'attempt';
}
/** Options visible. */
export interface ChooseState extends TrialBase {
  readonly phase: 'choose';
}
/** Terminal: the stimulus with its whole written word. */
export interface RevealState extends TrialBase {
  readonly phase: 'reveal';
  readonly firstTap: FirstTap;
}
export type TrialState = AttemptState | ChooseState | RevealState;

export function startTrial(setup: TrialSetup, now: number): AttemptState | ChooseState {
  const { askFirst, optionCount, answers } = setup;
  if (!Number.isInteger(optionCount) || optionCount < 2) {
    throw new RangeError(`A trial needs at least 2 options, got ${optionCount}`);
  }
  if (answers.length === 0 || answers.some((index) => !isOption(setup, index)) || new Set(answers).size !== answers.length) {
    throw new RangeError(`Answers ${JSON.stringify(answers)} are not distinct options of ${optionCount}`);
  }
  return {
    phase: askFirst ? 'attempt' : 'choose',
    setup,
    startedAt: now,
    cue: null,
    disabled: [],
    report: null,
    firstTap: null,
  };
}

/** Apply one event. Events that mean nothing in the current state return it unchanged. */
export function stepTrial(state: TrialState, event: TrialEvent, now: number): TrialState {
  switch (state.phase) {
    case 'attempt':
      if (event.type !== 'report') return state;
      return {
        ...state,
        phase: 'choose',
        report: { have: event.have, at: now },
        cue: event.have ? null : nextCue(state),
      };
    case 'choose':
      if (event.type === 'tap') return tapOption(state, event.index, now);
      if (event.type === 'cue' && state.cue !== 'answer') return { ...state, cue: nextCue(state) };
      return state;
    case 'reveal':
      return state;
  }
}

/** Whether the view should mark the answer option and show and speak the whole word. */
export function isAnswerRevealed(state: TrialState): boolean {
  return state.phase === 'reveal' || state.cue === 'answer';
}

function tapOption(state: ChooseState, index: number, now: number): TrialState {
  const { setup, disabled } = state;
  if (!isOption(setup, index) || disabled.includes(index)) return state;

  const firstTap = state.firstTap ?? { index, cue: state.cue, at: now };
  if (setup.answers.includes(index)) return { ...state, phase: 'reveal', firstTap };

  const nowDisabled = [...disabled, index];
  const onlyAnswerLeft = nowDisabled.length === setup.optionCount - setup.answers.length;
  return {
    ...state,
    firstTap,
    disabled: nowDisabled,
    cue: onlyAnswerLeft ? 'answer' : nextCue(state),
  };
}

function nextCue({ setup, cue }: TrialBase): Cue {
  return HINT_ORDER.find((hint) => setup.hints.has(hint) && cueLevel(hint) > cueLevel(cue)) ?? 'answer';
}

function isOption({ optionCount }: TrialSetup, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < optionCount;
}

interface TapEvidence {
  readonly firstTapIndex: number;
  readonly firstTapCorrect: boolean;
  readonly cueAtFirstTap: Cue | null;
  readonly highestCue: Cue | null;
  readonly wrongTaps: number;
  /** Options shown → first tap. */
  readonly responseMs: number;
}
export interface NamingEvidence extends TapEvidence {
  readonly kind: 'naming';
  /** Self-report: true for "La tengo", false for "No me sale". */
  readonly have: boolean;
  /** Trial start → self-report. */
  readonly reportMs: number;
}
export interface ChoiceEvidence extends TapEvidence {
  readonly kind: 'choice';
}
/** Whether one item belongs to a category: a yes or a no, without options or cues. */
export interface JudgementEvidence {
  readonly kind: 'judgement';
  readonly category: Category;
  readonly correct: boolean;
  /** Since the previous judgement, or since the item appeared. */
  readonly responseMs: number;
}
export type TrialEvidence = NamingEvidence | ChoiceEvidence | JudgementEvidence;

/** What a finished trial showed about the patient's retrieval. */
export function evidenceOf(state: RevealState): NamingEvidence | ChoiceEvidence {
  const { setup, startedAt, report, firstTap, cue, disabled } = state;
  const taps: TapEvidence = {
    firstTapIndex: firstTap.index,
    firstTapCorrect: setup.answers.includes(firstTap.index),
    cueAtFirstTap: firstTap.cue,
    highestCue: cue,
    wrongTaps: disabled.length,
    responseMs: elapsed(report?.at ?? startedAt, firstTap.at),
  };
  return report
    ? { kind: 'naming', have: report.have, reportMs: elapsed(startedAt, report.at), ...taps }
    : { kind: 'choice', ...taps };
}

/** A clock that stepped back anyway yields 0, never a negative time that would skew averages. */
function elapsed(from: number, to: number): number {
  return Math.max(0, to - from);
}
