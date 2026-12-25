import { describe, it, expect } from 'vitest';
import { stepTrial, type TrialEvent, type TrialState } from '$lib/engine/trial';
import { choiceCards, choiceOutcome, startChoice, tapAnswer } from './choice';

const start = (answers: number[] = [1], optionCount = 3): TrialState => startChoice(optionCount, answers, 1000);
const tap = (index: number): TrialEvent => ({ type: 'tap', index });
/** One event per second from t=2000. */
const play = (state: TrialState, ...events: TrialEvent[]): TrialState =>
  events.reduce((s, event, i) => stepTrial(s, event, 2000 + i * 1000), state);

describe('startChoice', () => {
  it('opens at the options: no self-report, no hints, no cue', () => {
    expect(start()).toMatchObject({ phase: 'choose', cue: null, disabled: [], report: null, firstTap: null });
    expect(start().setup.hints.size).toBe(0);
  });
});

describe('choiceCards', () => {
  it('starts plain, crosses a wrong tap and marks the answer, green on reveal', () => {
    const opened = start();
    expect(choiceCards(opened)).toEqual(['default', 'default', 'default']);

    const missed = play(opened, tap(0));
    expect(missed).toMatchObject({ phase: 'choose', cue: 'answer' });
    expect(choiceCards(missed)).toEqual(['crossed', 'answer', 'default']);

    const found = play(missed, tap(1));
    expect(found.phase).toBe('reveal');
    expect(choiceCards(found)).toEqual(['crossed', 'correct', 'default']);
  });

  it('is clean on the first tap: the answer green, the rest plain', () => {
    expect(choiceCards(play(start(), tap(1)))).toEqual(['default', 'correct', 'default']);
  });

  it('marks every right option when several are right, never a crossed one', () => {
    const opened = start([0, 2], 4);
    expect(choiceCards(play(opened, tap(1)))).toEqual(['answer', 'crossed', 'answer', 'default']);
    expect(choiceCards(play(opened, tap(1), tap(2)))).toEqual(['correct', 'crossed', 'correct', 'default']);
  });

  it('a second wrong tap crosses that one too, the answer still to be tapped', () => {
    const twice = play(start(), tap(0), tap(2));
    expect(twice).toMatchObject({ phase: 'choose', cue: 'answer', disabled: [0, 2] });
    expect(choiceCards(twice)).toEqual(['crossed', 'answer', 'crossed']);
  });
});

describe('tapAnswer', () => {
  it('is the marked answer while it still has to be tapped, and nothing otherwise', () => {
    const opened = start();
    expect(tapAnswer(opened)).toBeNull();
    const missed = play(opened, tap(0));
    expect(tapAnswer(missed)).toEqual({ type: 'tap', index: 1 });
    expect(tapAnswer(play(missed, tap(1)))).toBeNull();
  });

  it('leads to the reveal when applied', () => {
    const missed = play(start(), tap(0));
    const event = tapAnswer(missed)!;
    expect(stepTrial(missed, event, 5000).phase).toBe('reveal');
  });
});

describe('choiceOutcome', () => {
  it('a clean first tap: right, no cue, no wrong taps, timed to the tap', () => {
    const found = play(start(), tap(1));
    if (found.phase !== 'reveal') throw new Error('expected reveal');
    expect(choiceOutcome(found)).toEqual({
      clean: true,
      evidence: {
        kind: 'choice',
        firstTapIndex: 1,
        firstTapCorrect: true,
        cueAtFirstTap: null,
        highestCue: null,
        wrongTaps: 0,
        responseMs: 1000,
      },
    });
  });

  it('a wrong first tap is never clean: the answer shown, the trial finished on it', () => {
    const found = play(start(), tap(0), tap(1));
    if (found.phase !== 'reveal') throw new Error('expected reveal');
    expect(choiceOutcome(found)).toEqual({
      clean: false,
      evidence: {
        kind: 'choice',
        firstTapIndex: 0,
        firstTapCorrect: false,
        cueAtFirstTap: null,
        highestCue: 'answer',
        wrongTaps: 1,
        responseMs: 1000,
      },
    });
  });
});
