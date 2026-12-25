// The questions asked before a naming trial — the "questions, then naming"
// sequence of semantic features (and, later, sound work and faces). Pure: the
// view draws these answers and makes no decision of its own.

import type { Random } from '$lib/engine/selection';
import { shuffleArray } from '$lib/utils/shuffle';
import type { Message } from './sources/source';

/** One multiple-choice question about an item: what is asked, the right value and the wrong ones. */
export interface Question {
  readonly prompt: string | Message;
  readonly answer: string;
  readonly wrong: readonly string[];
}

/** A question with its options in the order they are shown. */
export interface QuizStep {
  readonly prompt: string | Message;
  readonly options: readonly string[];
  readonly answerIndex: number;
}

export interface QuizState {
  /** Every question of the item, in order, options shuffled. */
  readonly steps: readonly QuizStep[];
  /** The question on show. */
  readonly at: number;
  /** Wrong options tapped on it: out of play, the patient tries again. */
  readonly crossed: readonly number[];
  /** The right option was tapped and is on show for a beat before the next question. */
  readonly settled: boolean;
}

/** A quiz ready to show: the first question is up. */
export function startQuiz(questions: readonly Question[], random: Random = Math.random): QuizState {
  if (questions.length === 0) throw new RangeError('A quiz needs at least one question');
  return {
    steps: questions.map(({ prompt, answer, wrong }) => {
      if (wrong.length === 0) throw new RangeError('A question needs at least one wrong option');
      const options = shuffleArray([answer, ...wrong], random);
      return { prompt, options, answerIndex: options.indexOf(answer) };
    }),
    at: 0,
    crossed: [],
    settled: false,
  };
}

/** The question on show. */
export const quizStep = ({ steps, at }: QuizState): QuizStep => steps[at];

/** What each option looks like: a crossed-out wrong one, the right one once tapped, or plain. */
export type QuizOptionState = 'default' | 'crossed' | 'correct';

export function quizOptionStates(state: QuizState): QuizOptionState[] {
  const { options, answerIndex } = quizStep(state);
  return options.map((_, i) => {
    if (state.crossed.includes(i)) return 'crossed';
    return state.settled && i === answerIndex ? 'correct' : 'default';
  });
}

/** A tap: a wrong option is crossed out; the right one settles the question. */
export function tapQuiz(state: QuizState, index: number): QuizState {
  if (state.settled) return state;
  const { options, answerIndex } = quizStep(state);
  if (!Number.isInteger(index) || index < 0 || index >= options.length) return state;
  if (index === answerIndex) return { ...state, settled: true };
  if (state.crossed.includes(index)) return state;
  return { ...state, crossed: [...state.crossed, index] };
}

/** After a settled question: the next one, or null when they are over. */
export function nextQuestion(state: QuizState): QuizState | null {
  if (!state.settled) return state;
  if (state.at === state.steps.length - 1) return null;
  return { ...state, at: state.at + 1, crossed: [], settled: false };
}
