import { describe, it, expect } from 'vitest';
import { gradeOf } from './grading';
import {
  evidenceOf, startTrial, stepTrial,
  type ChoiceEvidence, type NamingEvidence, type TrialEvent, type TrialState,
} from './trial';

const tap = (index: number): TrialEvent => ({ type: 'tap', index });
const report = (have: boolean): TrialEvent => ({ type: 'report', have });
const CUE: TrialEvent = { type: 'cue' };

/** Naming evidence from a played trial whose answer is option 0. */
function play(...events: TrialEvent[]): NamingEvidence {
  const state = events.reduce<TrialState>(
    (s, e, i) => stepTrial(s, e, i),
    startTrial({ askFirst: true, hints: new Set(['meaning', 'sound']), optionCount: 4, answerIndex: 0 }, 0)
  );
  if (state.phase !== 'reveal') throw new Error('trial did not finish');
  const evidence = evidenceOf(state);
  if (evidence.kind !== 'naming') throw new Error('not a naming trial');
  return evidence;
}

describe('gradeOf', () => {
  it('full: "La tengo", no cue, first tap correct', () => {
    expect(gradeOf(play(report(true), tap(0)))).toBe('full');
  });

  it('partial: first tap correct after "No me sale"', () => {
    expect(gradeOf(play(report(false), tap(0)))).toBe('partial');
    // The report alone rules out 'full', not just the cue that comes with it.
    expect(gradeOf({ ...play(report(true), tap(0)), have: false })).toBe('partial');
  });

  it('partial: first tap correct after "La tengo" and any cue', () => {
    expect(gradeOf(play(report(true), CUE, tap(0)))).toBe('partial');
    expect(gradeOf(play(report(true), CUE, CUE, CUE, tap(0)))).toBe('partial');
  });

  it('lapse: first tap wrong, whatever came before it', () => {
    expect(gradeOf(play(report(true), tap(1), tap(0)))).toBe('lapse');
    expect(gradeOf(play(report(true), CUE, tap(1), tap(0)))).toBe('lapse');
    expect(gradeOf(play(report(false), tap(1), tap(0)))).toBe('lapse');
  });

  it('cannot be given choice evidence', () => {
    // @ts-expect-error only naming trials are graded
    const grade: (e: ChoiceEvidence) => unknown = gradeOf;
    expect(grade).toBe(gradeOf);
  });
});
