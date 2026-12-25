import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { nextQuestion, quizOptionStates, quizStep, startQuiz, tapQuiz, type Question } from './questions';

const QUESTIONS: Question[] = [
  { prompt: { key: 'q.one' }, answer: 'uno', wrong: ['dos', 'tres', 'cuatro'] },
  { prompt: '¿Y ahora?', answer: 'alfa', wrong: ['beta', 'gamma'] },
];
const start = () => startQuiz(QUESTIONS, seededRandom(1));
const answerOf = (state = start()) => quizStep(state).answerIndex;
const anyWrong = (state = start()) => quizStep(state).options.findIndex((_, i) => i !== answerOf(state));

describe('the questions before a naming trial', () => {
  it('shows the first question with its options shuffled, the right one in its own place', () => {
    const state = start();
    const step = quizStep(state);
    expect(step.prompt).toEqual({ key: 'q.one' });
    expect([...step.options].sort()).toEqual(['cuatro', 'dos', 'tres', 'uno']);
    expect(step.options[step.answerIndex]).toBe('uno');
    expect(state.at).toBe(0);
    expect(state.settled).toBe(false);
    expect(quizOptionStates(state)).toEqual(step.options.map(() => 'default'));
  });

  it('crosses out a wrong option and lets the patient try again; nothing else moves', () => {
    const state = start();
    const wrong = anyWrong(state);
    const after = tapQuiz(state, wrong);
    expect(after.crossed).toEqual([wrong]);
    expect(after.settled).toBe(false);
    expect(after.at).toBe(0);
    expect(quizOptionStates(after)[wrong]).toBe('crossed');
    // Tapping the same wrong option again changes nothing; the right one is still plain.
    expect(tapQuiz(after, wrong)).toBe(after);
    expect(quizOptionStates(after)[answerOf(after)]).toBe('default');
  });

  it('settles on the right option and marks it, with no option left to cross', () => {
    const settled = tapQuiz(start(), answerOf());
    expect(settled.settled).toBe(true);
    expect(quizOptionStates(settled)[answerOf(settled)]).toBe('correct');
    expect(tapQuiz(settled, anyWrong(settled))).toBe(settled);
  });

  it('moves to the next question after a settled one, and is over after the last', () => {
    const first = start();
    expect(nextQuestion(first)).toBe(first); // not settled: nothing moves
    const second = nextQuestion(tapQuiz(first, answerOf(first)))!;
    expect(second.at).toBe(1);
    expect(second.crossed).toEqual([]);
    expect(second.settled).toBe(false);
    expect(quizStep(second).prompt).toBe('¿Y ahora?');
    expect(quizStep(second).options[quizStep(second).answerIndex]).toBe('alfa');
    expect(nextQuestion(tapQuiz(second, answerOf(second)))).toBeNull();
  });

  it('refuses an empty quiz or a question without wrong options, and ignores taps out of range', () => {
    expect(() => startQuiz([])).toThrow(/at least one question/);
    expect(() => startQuiz([{ prompt: 'x', answer: 'a', wrong: [] }])).toThrow(/at least one wrong/);
    const state = start();
    expect(tapQuiz(state, 99)).toBe(state);
    expect(tapQuiz(state, -1)).toBe(state);
    expect(tapQuiz(state, 1.5)).toBe(state);
  });
});
