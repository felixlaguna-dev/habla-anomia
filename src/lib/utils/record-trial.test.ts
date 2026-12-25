import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resetDb } from '../../../tests/test-db';
import type { ExerciseType, SpacedRepetitionEntry } from '$lib/types';
import type { ChoiceEvidence, JudgementEvidence, NamingEvidence } from '$lib/engine/trial';

import { db } from '$lib/db/database';
import { recordTrial, type TrialInput } from './record-trial';
import { addDays } from '$lib/engine/spaced-repetition';
import { getAccuracyByExercise } from '$lib/db/attempts';
import { EXERCISE_TYPES } from '$lib/exercises/registry';

const NOW = new Date(2026, 11, 23, 10, 0);

const card = (daysFromToday: number, interval = 3): SpacedRepetitionEntry => ({
  id: 1,
  word_id: 'gato',
  language: 'es',
  interval,
  ease_factor: 2.5,
  next_review: addDays(NOW, daysFromToday),
});

const seed = (...spacedRepetition: SpacedRepetitionEntry[]) => resetDb({ spacedRepetition });
const cards = () => db.spacedRepetition.toArray();
const attempts = () => db.attempts.toArray();

const named: NamingEvidence = {
  kind: 'naming',
  have: true,
  reportMs: 1500,
  firstTapIndex: 2,
  firstTapCorrect: true,
  cueAtFirstTap: null,
  highestCue: null,
  wrongTaps: 0,
  responseMs: 900,
};
const chosen: ChoiceEvidence = {
  kind: 'choice',
  firstTapIndex: 2,
  firstTapCorrect: true,
  cueAtFirstTap: null,
  highestCue: null,
  wrongTaps: 0,
  responseMs: 900,
};
const judged: JudgementEvidence = { kind: 'judgement', category: 'animals', correct: true, responseMs: 900 };
const tapped = (correct: boolean, hintsUsed = 0) =>
  ({ kind: 'legacy', correct, hintsUsed, responseMs: 900 }) as const;

const record = (exerciseType: ExerciseType, evidence: TrialInput['evidence'], extra: Partial<TrialInput> = {}) =>
  recordTrial({ itemId: 'gato', exerciseType, language: 'es', response: 'gato', evidence, ...extra });

// Written out, not read from the registry: this list is the specification.
const NAMING: ExerciseType[] = ['picture-naming', 'sentence-completion', 'world-map', 'spain-map', 'skeleton', 'faces', 'famous-faces'];
const PRIMED: ExerciseType[] = ['semantic-features', 'phonological-cueing'];
const CHOICE: ExerciseType[] = [
  'category-sorting',
  'generative-naming',
  'word-matching',
  'opposites-synonyms',
  'odd-one-out',
  'listen-choose',
  'yes-no',
];

it('every exercise type is covered below', () => {
  expect([...NAMING, ...PRIMED, ...CHOICE].sort()).toEqual([...EXERCISE_TYPES].sort());
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterEach(() => vi.useRealTimers());

describe('trials that are not naming never touch a card', () => {
  it.each(CHOICE)('%s', async (type) => {
    for (const evidence of [tapped(true), tapped(false), chosen, judged]) {
      await seed(card(0));
      const before = await cards();
      await record(type, evidence);
      expect(await cards()).toEqual(before);
      expect(await attempts()).toHaveLength(1);

      await seed();
      await record(type, evidence);
      expect(await cards()).toEqual([]);
    }
  });

  it.each(['world-map', 'spain-map', 'skeleton'] as const)('a place trial in %s', async (type) => {
    for (const evidence of [chosen, { ...chosen, firstTapCorrect: false }, named, tapped(true), tapped(false)]) {
      await seed(card(0));
      const before = await cards();
      await record(type, evidence, { direction: 'place' });
      expect(await cards()).toEqual(before);
      expect(await attempts()).toMatchObject([{ direction: 'place' }]);

      await seed();
      await record(type, evidence, { direction: 'place' });
      expect(await cards()).toEqual([]);
    }
  });
});

describe.each(NAMING)('naming in %s', (type) => {
  it.each([
    ['full', named, 7, 8],
    ['partial', { ...named, have: false, cueAtFirstTap: 'meaning' }, 1, 4],
    ['lapse', { ...named, firstTapCorrect: false }, 1, 1],
    ['legacy full', tapped(true), 7, 8],
    ['legacy partial', tapped(true, 1), 1, 4],
    ['legacy lapse', tapped(false), 1, 1],
    ['legacy lapse after a hint', tapped(false, 2), 1, 1],
  ] as const)('%s creates a card or moves a due one', async (_, evidence, first, fromThree) => {
    await seed();
    await record(type, evidence);
    expect(await cards()).toMatchObject([{ word_id: 'gato', language: 'es', interval: first }]);

    await seed(card(0, 3));
    await record(type, evidence);
    expect(await cards()).toMatchObject([{ id: 1, interval: fromThree }]);
  });

  it('records the attempt but leaves a card that is not due alone', async () => {
    await seed(card(1));
    const before = await cards();
    await record(type, named);
    expect(await cards()).toEqual(before);
    expect(await attempts()).toHaveLength(1);
  });
});

describe.each(PRIMED)('primed naming in %s', (type) => {
  it('never creates a card', async () => {
    for (const evidence of [named, tapped(true), tapped(false)]) {
      await seed();
      await record(type, evidence);
      expect(await cards()).toEqual([]);
      expect(await attempts()).toHaveLength(1);
    }
  });

  it('moves a due card, at most as partial', async () => {
    for (const [evidence, interval] of [[named, 4], [tapped(true), 4], [tapped(false), 1]] as const) {
      await seed(card(0, 3));
      await record(type, evidence);
      expect(await cards()).toMatchObject([{ interval }]);
    }
  });
});

describe('several trials on the same day', () => {
  it('only the first success moves the card', async () => {
    await seed(card(0, 3));
    await record('picture-naming', tapped(true));
    const moved = await cards();
    await record('picture-naming', tapped(true));
    await record('sentence-completion', tapped(false));
    expect(await cards()).toEqual(moved);
    expect(await attempts()).toHaveLength(3);
  });

  it('a new item missed and then retried stays due tomorrow', async () => {
    await seed();
    await record('picture-naming', tapped(false));
    await record('picture-naming', tapped(true));
    expect(await cards()).toMatchObject([{ interval: 1 }]);
  });

  it('moves only the card of the language practised', async () => {
    await seed({ ...card(0), language: 'ca' }, { ...card(0), id: 2 });
    await record('picture-naming', named);
    expect(await cards()).toMatchObject([{ language: 'ca', interval: 3 }, { language: 'es', interval: 8 }]);
  });

  it('two trials recorded at once still make one card', async () => {
    await seed();
    await Promise.all([record('picture-naming', named), record('sentence-completion', named)]);
    expect(await cards()).toHaveLength(1);
  });
});

describe('a trial is recorded whole or not at all', () => {
  it.each(['creating', 'updating'] as const)('a failure %s the card leaves no attempt', async (event) => {
    await seed(...(event === 'updating' ? [card(0)] : []));
    const before = await cards();
    const fail = () => {
      throw new Error('disk full');
    };
    db.spacedRepetition.hook(event as 'creating', fail);
    try {
      await expect(record('picture-naming', named)).rejects.toThrow('disk full');
    } finally {
      db.spacedRepetition.hook(event).unsubscribe(fail);
    }
    expect(await attempts()).toEqual([]);
    expect(await cards()).toEqual(before);
  });
});

describe('the attempt row', () => {
  it('holds only what a legacy component knows', async () => {
    await seed();
    await record('picture-naming', tapped(true, 2));
    expect(JSON.parse(JSON.stringify(await attempts()))).toEqual([
      {
        id: expect.any(Number), word_id: 'gato', exercise_type: 'picture-naming', language: 'es', response: 'gato',
        timestamp: NOW.toISOString(), correct: true, cue_level_used: 2, response_time_ms: 900,
      },
    ]);
  });

  it('never holds a negative time, even if the clock was set back during the trial', async () => {
    await seed();
    await record('picture-naming', { ...tapped(true), responseMs: -5000 });
    await record('picture-naming', { ...named, reportMs: -1, responseMs: -1 });
    const [legacy, naming] = await attempts();
    expect(legacy.response_time_ms).toBe(0);
    expect(naming).toMatchObject({ response_time_ms: 0, report_time_ms: 0 });
  });

  it('holds the whole evidence of a naming trial', async () => {
    await seed();
    await record(
      'world-map',
      { ...named, have: false, cueAtFirstTap: 'meaning', highestCue: 'answer', firstTapCorrect: false, wrongTaps: 2 },
      { direction: 'name', repeat: true }
    );
    expect(await attempts()).toMatchObject([
      {
        correct: false, response_time_ms: 900, cue_level_used: 1, cue_level_reached: 3,
        wrong_taps: 2, self_report: 'not', report_time_ms: 1500, direction: 'name', repeat: true,
      },
    ]);
  });

  it('of a return is ignored by accuracy', async () => {
    await seed();
    await record('picture-naming', { ...named, firstTapCorrect: false });
    await record('picture-naming', named, { repeat: true });
    expect((await attempts())[1].repeat).toBe(true);
    expect(await getAccuracyByExercise('es')).toEqual([
      { exercise_type: 'picture-naming', accuracy: 0, correct: 0, total: 1 },
    ]);
  });
});
