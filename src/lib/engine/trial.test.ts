import { describe, it, expect } from 'vitest';
import {
  cueLevel,
  evidenceOf,
  isAnswerRevealed,
  startTrial,
  stepTrial,
  type Hint,
  type RevealState,
  type TrialEvent,
  type TrialSetup,
  type TrialState,
} from './trial';

const NAMING: TrialSetup = {
  askFirst: true,
  hints: new Set(['meaning', 'sound']),
  optionCount: 4,
  answers: [2],
};
const CHOICE: TrialSetup = { ...NAMING, askFirst: false };

const HAVE: TrialEvent = { type: 'report', have: true };
const NOT: TrialEvent = { type: 'report', have: false };
const CUE: TrialEvent = { type: 'cue' };
const tap = (index: number): TrialEvent => ({ type: 'tap', index });

/** Start at t=1000 and apply one event per second. */
function run(setup: TrialSetup, ...events: TrialEvent[]): TrialState {
  return events.reduce<TrialState>(
    (state, event, i) => stepTrial(state, event, 2000 + i * 1000),
    startTrial(setup, 1000)
  );
}

function revealed(state: TrialState): RevealState {
  if (state.phase !== 'reveal') throw new Error(`expected reveal, got ${state.phase}`);
  return state;
}

describe('startTrial', () => {
  it('starts naming trials at the attempt, with nothing shown', () => {
    const state = startTrial(NAMING, 1000);
    expect(state).toMatchObject({ phase: 'attempt', cue: null, disabled: [] });
    expect(isAnswerRevealed(state)).toBe(false);
  });

  it('starts choice and place trials at the options, with no self-report', () => {
    expect(startTrial(CHOICE, 1000)).toMatchObject({
      phase: 'choose', cue: null, disabled: [], report: null,
    });
  });

  it.each([0, 1, 2.5, NaN])('rejects an option count of %s', (optionCount) => {
    expect(() => startTrial({ ...NAMING, optionCount, answers: [0] }, 0)).toThrow(RangeError);
  });

  it.each([[[]], [[-1]], [[4]], [[1.5]], [[NaN]], [[1, 1]]])('rejects the answers %o among 4 options', (answers) => {
    expect(() => startTrial({ ...NAMING, answers }, 0)).toThrow(RangeError);
  });

  it('accepts several right options', () => {
    expect(startTrial({ ...CHOICE, answers: [0, 2] }, 1000)).toMatchObject({ phase: 'choose', setup: { answers: [0, 2] } });
  });

  it('takes hints in any order, filtered by what the item has, and never the answer', () => {
    const available = (['sound', 'meaning'] as const).filter(() => true);
    const setup: TrialSetup = { ...NAMING, hints: new Set(available) };
    expect(run(setup, HAVE, CUE).cue).toBe('meaning');
    expect(run(setup, HAVE, CUE, CUE).cue).toBe('sound');
    // @ts-expect-error 'answer' always ends the ladder and is never listed
    const listed: ReadonlySet<Hint> = new Set(['answer'] as const);
    expect(listed.size).toBe(1);
  });
});

describe("state 'attempt'", () => {
  it('report have → options, no cue', () => {
    expect(run(NAMING, HAVE)).toMatchObject({
      phase: 'choose', cue: null, report: { have: true, at: 2000 },
    });
  });

  it('report not → options with the first cue', () => {
    expect(run(NAMING, NOT)).toMatchObject({
      phase: 'choose', cue: 'meaning', report: { have: false, at: 2000 },
    });
  });

  it('report not → the first cue the item can offer', () => {
    expect(run({ ...NAMING, hints: new Set(['sound']) }, NOT).cue).toBe('sound');
    expect(run({ ...NAMING, hints: new Set() }, NOT).cue).toBe('answer');
  });

  it.each([CUE, tap(2), tap(0)])('ignores %o', (event) => {
    const state = startTrial(NAMING, 1000);
    expect(stepTrial(state, event, 2000)).toBe(state);
  });
});

describe("state 'choose'", () => {
  it('correct tap → reveal, recorded as the first tap', () => {
    expect(run(NAMING, HAVE, tap(2))).toMatchObject({
      phase: 'reveal', firstTap: { index: 2, cue: null, at: 3000 },
    });
  });

  it('wrong tap → disables that option and shows the next cue', () => {
    const state = run(NAMING, HAVE, tap(0));
    expect(state).toMatchObject({
      phase: 'choose', disabled: [0], cue: 'meaning',
      firstTap: { index: 0, cue: null, at: 3000 },
    });
    expect(isAnswerRevealed(state)).toBe(false);
  });

  it('escalates meaning → sound → answer, keeping the first tap', () => {
    const state = run({ ...NAMING, optionCount: 5 }, HAVE, tap(0), tap(1), tap(3));
    expect(state).toMatchObject({
      phase: 'choose', disabled: [0, 1, 3], cue: 'answer',
      firstTap: { index: 0, cue: null, at: 3000 },
    });
  });

  it('jumps straight to the answer when one enabled option is left', () => {
    const two = run({ ...NAMING, optionCount: 2, answers: [1] }, HAVE, tap(0));
    expect(two.cue).toBe('answer');
    const three = { ...NAMING, optionCount: 3 };
    expect(run(three, HAVE, tap(0)).cue).toBe('meaning');
    expect(run(three, HAVE, tap(0), tap(1)).cue).toBe('answer');
  });

  it('any of several right options ends the trial, and is right as the first tap', () => {
    const several: TrialSetup = { ...CHOICE, hints: new Set(), answers: [1, 3] };
    expect(run(several, tap(3))).toMatchObject({ phase: 'reveal', firstTap: { index: 3 } });
    expect(run(several, tap(0))).toMatchObject({ phase: 'choose', disabled: [0], cue: 'answer' });
    const first = run(several, tap(0), tap(1));
    expect(evidenceOf(revealed(first))).toMatchObject({ firstTapIndex: 0, firstTapCorrect: false, wrongTaps: 1 });
    expect(evidenceOf(revealed(run(several, tap(1))))).toMatchObject({ firstTapIndex: 1, firstTapCorrect: true });
  });

  it('jumps to the answer once only right options are left, when there are several', () => {
    const several: TrialSetup = { ...NAMING, optionCount: 4, answers: [1, 3] };
    expect(run(several, HAVE, tap(0)).cue).toBe('meaning');
    expect(run(several, HAVE, tap(0), tap(2)).cue).toBe('answer');
  });

  it('ignores a disabled option', () => {
    const state = run(NAMING, HAVE, tap(0));
    expect(stepTrial(state, tap(0), 9000)).toBe(state);
  });

  it.each([-1, 4, 1.5])('ignores a tap on %s, which is not an option', (index) => {
    const state = run(NAMING, HAVE);
    expect(stepTrial(state, tap(index), 9000)).toBe(state);
  });

  it('"Pista" shows the next cue, and does nothing once the answer is shown', () => {
    expect(run(NAMING, HAVE, CUE).cue).toBe('meaning');
    expect(run(NAMING, HAVE, CUE, CUE).cue).toBe('sound');
    const shown = run(NAMING, HAVE, CUE, CUE, CUE);
    expect(shown).toMatchObject({ phase: 'choose', cue: 'answer', disabled: [], firstTap: null });
    expect(stepTrial(shown, CUE, 9000)).toBe(shown);
  });

  it('ignores a self-report', () => {
    const state = run(NAMING, HAVE);
    expect(stepTrial(state, NOT, 9000)).toBe(state);
  });

  it('exposes the revealed answer but still waits for the patient to tap it', () => {
    const shown = run(NAMING, HAVE, CUE, CUE, CUE);
    expect(isAnswerRevealed(shown)).toBe(true);
    const wrong = stepTrial(shown, tap(0), 9000);
    expect(wrong).toMatchObject({ phase: 'choose', cue: 'answer', disabled: [0] });
    expect(stepTrial(wrong, tap(2), 9500).phase).toBe('reveal');
  });

  it('runs the same way when the trial started at the options', () => {
    expect(run(CHOICE, tap(0), tap(2))).toMatchObject({
      phase: 'reveal', cue: 'meaning', disabled: [0], report: null,
    });
  });
});

describe("state 'reveal'", () => {
  it.each([HAVE, NOT, CUE, tap(0), tap(2)])('ignores %o', (event) => {
    const state = run(NAMING, HAVE, tap(2));
    expect(isAnswerRevealed(state)).toBe(true);
    expect(stepTrial(state, event, 9000)).toBe(state);
  });
});

describe('stepTrial', () => {
  it('does not mutate the state it is given', () => {
    const state = run(NAMING, HAVE);
    const before = structuredClone(state);
    stepTrial(state, tap(0), 9000);
    expect(state).toEqual(before);
  });
});

describe('evidenceOf', () => {
  it('describes a clean retrieval', () => {
    expect(evidenceOf(revealed(run(NAMING, HAVE, tap(2))))).toEqual({
      kind: 'naming', have: true, reportMs: 1000,
      firstTapIndex: 2, firstTapCorrect: true, cueAtFirstTap: null,
      highestCue: null, wrongTaps: 0, responseMs: 1000,
    });
  });

  it('separates the cue at the first tap from the highest cue', () => {
    expect(evidenceOf(revealed(run(NAMING, NOT, CUE, tap(0), tap(2))))).toEqual({
      kind: 'naming', have: false, reportMs: 1000,
      firstTapIndex: 0, firstTapCorrect: false, cueAtFirstTap: 'sound',
      highestCue: 'answer', wrongTaps: 1, responseMs: 2000,
    });
  });

  it('counts every wrong tap', () => {
    const state = run({ ...NAMING, optionCount: 5 }, HAVE, tap(0), tap(1), tap(3), tap(2));
    expect(evidenceOf(revealed(state))).toMatchObject({
      wrongTaps: 3, firstTapIndex: 0, cueAtFirstTap: null, highestCue: 'answer',
    });
  });

  it('never reports a negative time, even if the clock steps back', () => {
    const start = startTrial(NAMING, 5000);
    const state = stepTrial(stepTrial(start, HAVE, 4000), tap(2), 3000);
    expect(evidenceOf(revealed(state))).toMatchObject({ reportMs: 0, responseMs: 0 });
  });

  it('has no self-report for choice trials and times them from the start', () => {
    expect(evidenceOf(revealed(run(CHOICE, CUE, tap(2))))).toEqual({
      kind: 'choice',
      firstTapIndex: 2, firstTapCorrect: true, cueAtFirstTap: 'meaning',
      highestCue: 'meaning', wrongTaps: 0, responseMs: 2000,
    });
  });
});

describe('cueLevel', () => {
  it('is fixed whatever the ladder contains', () => {
    expect([null, 'meaning', 'sound', 'answer'].map((c) => cueLevel(c as never))).toEqual([0, 1, 2, 3]);
  });
});
