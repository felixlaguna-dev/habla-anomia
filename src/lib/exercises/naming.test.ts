import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { advanceQueue, createQueue, queueProgress, WORD_RETURNS } from '$lib/engine/session-queue';
import { stepTrial, type TrialEvent } from '$lib/engine/trial';
import type { Direction, Item } from '$lib/types';
import {
  advanceDelay, announcementOf, automaticUtterance, gradeOfTrial, hasMoreHelp, isStrayTap, longestWord, openTrial, optionLabels,
  optionStates, panelOf, panelsOf, primaryEvent, progressIndex, showsStimulus, utteranceOf, type NamingTrial,
} from './naming';
import type { Content, ItemSource } from './sources/source';

const item = (word: string): Item => ({ id: word, word, difficulty: 1, categories: [word] });
const ITEMS = ['Ávila', 'Burgos', 'Soria', 'Teruel', 'Lugo'].map(item);
const MEANING = { key: 'some.cue', params: { name: 'x' } };
const meaningOf = (word: string) => (word === ITEMS[0].word ? MEANING : { ...MEANING, params: { name: word } });

/** The meaning, if any, is that of the first item: the others have their own. */
const sourceWith = (cues: Partial<Content['cues']>): ItemSource => ({
  items: ITEMS,
  returns: () => WORD_RETURNS,
  content: ({ word }) => ({
    prompt: { key: 'some.prompt' },
    stimulus: { kind: 'text', text: '?' },
    cues: { ...cues, ...(cues.meaning && { meaning: meaningOf(word) }), answer: word },
  }),
  foilPool: ({ id }) => ITEMS.filter((other) => other.id !== id),
});
const FULL = sourceWith({ meaning: MEANING, sound: 'Á' });

const open = (source = FULL, level = 3) =>
  openTrial({ item: ITEMS[0], direction: 'name', pass: 0 }, source, level, 0, seededRandom(1));
const play = (trial: NamingTrial, ...events: TrialEvent[]): NamingTrial =>
  events.reduce((t, event, i) => ({ ...t, state: stepTrial(t.state, event, 1000 * (i + 1)) }), trial);

const HAVE: TrialEvent = { type: 'report', have: true };
const NOT: TrialEvent = { type: 'report', have: false };
const CUE: TrialEvent = { type: 'cue' };
const trial = open();
const answer = trial.state.setup.answerIndex;
const [wrong1, wrong2, wrong3] = [0, 1, 2, 3].filter((i) => i !== answer);
const tap = (index: number): TrialEvent => ({ type: 'tap', index });

describe('openTrial', () => {
  it('starts with the attempt; the answer is one of the options', () => {
    expect(trial.state.phase).toBe('attempt');
    expect(trial.options).toHaveLength(4);
    expect(trial.options[answer]).toBe(ITEMS[0]);
    expect(open(FULL, 1).options).toHaveLength(3);
  });

  it('does not always put the answer in the same place', () => {
    const places = Array.from({ length: 30 }, (_, seed) =>
      openTrial({ item: ITEMS[0], direction: 'name', pass: 0 }, FULL, 3, 0, seededRandom(seed))
        .state.setup.answerIndex
    );
    expect(new Set(places).size).toBe(4);
  });

  it('offers the hints the item has, and no others', () => {
    expect([...trial.state.setup.hints]).toEqual(['meaning', 'sound']);
    expect([...open(sourceWith({ sound: 'Á' })).state.setup.hints]).toEqual(['sound']);
  });
});

/** Every state of the flow, with what is shown, said and done in it. */
describe.each([
  ['attempt', [], 'invitation', undefined, HAVE],
  ['options, no cue', [HAVE], 'instruction', undefined, CUE],
  ['"No me sale"', [NOT], 'meaning', MEANING, CUE],
  ['a cue asked for', [HAVE, CUE], 'meaning', MEANING, CUE],
  ['one mistake', [HAVE, tap(wrong1)], 'meaning', MEANING, CUE],
  ['two mistakes', [HAVE, tap(wrong1), tap(wrong2)], 'sound', 'A', CUE],
  ['one option left', [HAVE, tap(wrong1), tap(wrong2), tap(wrong3)], 'answer', 'Ávila', tap(answer)],
  ['every cue used', [NOT, CUE, CUE], 'answer', 'Ávila', tap(answer)],
  ['a mistake with the answer on show', [NOT, CUE, CUE, tap(wrong1)], 'answer', 'Ávila', tap(answer)],
  ['reveal', [HAVE, tap(answer)], 'word', 'Ávila', null],
  ['reveal after help', [NOT, tap(answer)], 'word', 'Ávila', null],
] as const)('%s', (_, events, panel, said, enter) => {
  const now = play(trial, ...events);
  it(`shows the ${panel}`, () => expect(panelOf(now).kind).toBe(panel));
  it('says it', () => expect(utteranceOf(now)).toEqual(said));
  it('Enter goes on', () => expect(primaryEvent(now)).toEqual(enter));
  it('offers help while there is some', () => expect(hasMoreHelp(now)).toBe(enter === CUE));
});

describe('a meaning that every option shares', () => {
  const [target, ...foils] = ITEMS.slice(0, 4);
  const hintsWith = (meanings: Content['cues']['meaning'][], direction: Direction, sound?: string) => {
    const source: ItemSource = {
      ...FULL,
      content: (option) => ({
        prompt: { key: 'some.prompt' },
        stimulus: { kind: 'text', text: '?' },
        cues: { meaning: meanings[ITEMS.indexOf(option)], sound, answer: option.word },
      }),
      foilPool: () => foils,
    };
    return [...openTrial({ item: target, direction, pass: 0 }, source, 3, 0).state.setup.hints];
  };
  const same = () => ({ key: 'some.cue', params: { name: 'x' } }); // equal, not identical
  const other = { key: 'some.cue', params: { name: 'y' } };

  it('is no help, so it is left out: sound is next for a name, the answer for a place', () => {
    expect(hintsWith([same(), same(), same(), same()], 'name', 'Á')).toEqual(['sound']);
    expect(hintsWith([same(), same(), same(), same()], 'place')).toEqual([]);
    expect(hintsWith(['a', 'a', 'a', 'a'], 'name')).toEqual([]);
  });

  it('stays as soon as one option has another, or none', () => {
    expect(hintsWith([same(), same(), same(), other], 'name', 'Á')).toEqual(['meaning', 'sound']);
    expect(hintsWith([same(), same(), other, same()], 'place')).toEqual(['meaning']);
    expect(hintsWith([same(), same(), same(), undefined], 'place')).toEqual(['meaning']);
  });
});

it('without a meaning to tell them apart, a mistake with a place shows the answer', () => {
  const alike: ItemSource = {
    ...FULL,
    content: ({ word }) => ({
      prompt: { key: 'some.where' }, stimulus: { kind: 'text', text: word }, cues: { meaning: MEANING, answer: word },
    }),
  };
  const place = openTrial({ item: ITEMS[0], direction: 'place', pass: 1 }, alike, 3, 0, seededRandom(2));
  const missed = play(place, tap(place.state.setup.answerIndex === 0 ? 1 : 0));
  expect(panelOf(missed).kind).toBe('answer');
  expect(panelsOf(place).map(({ kind }) => kind)).toEqual(['instruction', 'answer']);
});

it('speaks by itself only with the speak buttons on; what can be listened to stays', () => {
  const states = [play(trial, NOT), play(trial, NOT, CUE), play(trial, HAVE, tap(answer))];
  for (const state of states) {
    expect(utteranceOf(state)).toBeDefined();
    expect(automaticUtterance(state, true)).toEqual(utteranceOf(state));
    expect(automaticUtterance(state, false)).toBeUndefined();
  }
});

it('writes the syllable as the word has it, and says it without the accent', () => {
  const show = (sound: string) => {
    const now = play(open(sourceWith({ sound })), NOT);
    return [panelOf(now).text, utteranceOf(now)];
  };
  expect(show('Á')).toEqual(['Á…', 'A']); // "a acentuada" to some voices
  expect(show('Cór')).toEqual(['Cór…', 'Cor']);
  expect(show('Àn')).toEqual(['Àn…', 'An']);
  expect(show('ñu')).toEqual(['ñu…', 'ñu']);
  expect(show('güe')).toEqual(['güe…', 'güe']);
});

it('finds the longest stretch that cannot be broken', () => {
  expect(longestWord('Francia')).toBe(7);
  expect(longestWord('Donostia-San Sebastián')).toBe(9);
});

describe('panels', () => {
  const kinds = (t: NamingTrial) => panelsOf(t).map(({ kind }) => kind);

  it('keep room for every help from the first moment of the options to the last', () => {
    const all = ['instruction', 'meaning', 'sound', 'answer'];
    expect(kinds(play(trial, HAVE))).toEqual(all);
    expect(kinds(play(trial, HAVE, tap(wrong1), CUE, CUE))).toEqual(all);
    expect(kinds(play(open(sourceWith({})), HAVE))).toEqual(['instruction', 'answer']);
  });

  it('are just the one shown before and after the options', () => {
    expect(kinds(trial)).toEqual(['invitation']);
    expect(kinds(play(trial, HAVE, tap(answer)))).toEqual(['word']);
  });

  it('say what to do in the words of the interface', () => {
    expect(panelOf(trial).text).toEqual({ key: 'exercises.naming.invitation' });
    expect(panelOf(play(trial, HAVE)).text).toEqual({ key: 'exercises.naming.choose' });
    expect(panelOf(play(trial, NOT, CUE))).toMatchObject({ lead: { key: 'exercises.naming.starts_with' } });
    expect(panelOf(play(trial, NOT, CUE, CUE))).toMatchObject({ lead: { key: 'exercises.naming.tap_this' } });
  });
});

describe('announcementOf', () => {
  const INVITATION = { key: 'exercises.naming.invitation' };
  it('starts every item with its question, and a return with its label', () => {
    expect(announcementOf(trial)).toEqual([{ key: 'some.prompt' }, INVITATION]);
    const back = openTrial({ item: ITEMS[0], direction: 'name', pass: 1 }, FULL, 3, 0);
    expect(announcementOf(back)).toEqual([{ key: 'exercises.naming.review' }, { key: 'some.prompt' }, INVITATION]);
  });

  it('tells each help, and the final word even when it was already on show', () => {
    expect(announcementOf(play(trial, NOT))).toEqual([MEANING]);
    const shown = play(trial, NOT, CUE, CUE);
    expect(announcementOf(shown)).toEqual([{ key: 'exercises.naming.tap_this' }, 'Ávila']);
    expect(announcementOf(play(shown, tap(answer)))).toEqual(['Ávila']);
  });
});

describe('a place trial', () => {
  const source: ItemSource = {
    ...FULL,
    content: ({ word }) => ({
      prompt: { key: 'some.where' },
      stimulus: { kind: 'text', text: word },
      cues: { meaning: meaningOf(word), answer: word },
      drawOption: (option) => ({ kind: 'text', text: `drawing of ${option.word}` }),
    }),
  };
  const place = openTrial({ item: ITEMS[0], direction: 'place', pass: 1 }, source, 3, 0, seededRandom(2));
  const right = place.state.setup.answerIndex;
  const wrong = right === 0 ? 1 : 0;
  const option = (index: number) => ({ key: 'exercises.naming.option', params: { number: String(index + 1) } });

  it('goes straight to the options, drawn by the source', () => {
    expect(place.state.phase).toBe('choose');
    expect(place.tiles).toEqual(place.options.map(({ word }) => ({ kind: 'text', text: `drawing of ${word}` })));
    expect(trial.tiles).toBeUndefined();
  });

  it('shows what it asks for only once it has been found', () => {
    expect(showsStimulus(place)).toBe(false);
    expect(showsStimulus(play(place, CUE, CUE))).toBe(false);
    expect(showsStimulus(play(place, tap(right)))).toBe(true);
    expect(showsStimulus(trial)).toBe(true);
    expect(showsStimulus(play(trial, HAVE))).toBe(true);
  });

  it('names the options by their number, not to give the answer away', () => {
    expect(optionLabels(place)).toEqual([0, 1, 2, 3].map(option));
    expect(optionLabels(trial)).toEqual(trial.options.map(({ word }) => word));
  });

  it('opens by saying its question, and announces it as a return', () => {
    expect(utteranceOf(place)).toEqual({ key: 'some.where' });
    expect(automaticUtterance(place, false)).toBeUndefined();
    expect(announcementOf(place)).toEqual([
      { key: 'exercises.naming.review' }, { key: 'some.where' }, { key: 'exercises.naming.choose_drawing' },
    ]);
  });

  it('helps with the meaning, then with the answer, told by its number', () => {
    const once = play(place, tap(wrong));
    expect(utteranceOf(once)).toEqual(MEANING);
    expect(announcementOf(once)).toEqual([MEANING]);
    const twice = play(once, CUE);
    expect(panelOf(twice)).toEqual({
      kind: 'answer', lead: { key: 'exercises.naming.tap_this_drawing' }, text: 'Ávila',
    });
    expect(utteranceOf(twice)).toBe('Ávila');
    expect(announcementOf(twice)).toEqual([{ key: 'exercises.naming.tap_this_drawing' }, option(right)]);
    expect(panelsOf(place).map(({ kind }) => kind)).toEqual(['instruction', 'meaning', 'answer']);
  });

  it('ends on the name and has no grade, so it waits to be left', () => {
    const over = play(place, tap(right));
    expect([panelOf(over).kind, utteranceOf(over), announcementOf(over)]).toEqual(['word', 'Ávila', ['Ávila']]);
    expect(gradeOfTrial(over)).toBeNull();
  });
});

describe('optionStates', () => {
  const at = (...events: TrialEvent[]) => optionStates(play(trial, HAVE, ...events));

  it('crosses out a wrong option without giving the right one away', () => {
    const states = at(tap(wrong1));
    expect(states[wrong1]).toBe('crossed');
    expect(states.filter((s) => s === 'default')).toHaveLength(3);
  });

  it('marks the right one once the answer is on show', () => {
    const states = at(CUE, CUE, CUE);
    expect(states[answer]).toBe('answer');
    expect(states.filter((s) => s === 'default')).toHaveLength(3);
  });
});

it('progress counts first presentations: a return stays at the last new item', () => {
  let queue = createQueue([...ITEMS, item('Jaén')], () => WORD_RETURNS);
  const shown: string[] = [];
  while (queue.upcoming.length > 0) {
    const { isReturn } = queueProgress(queue);
    shown.push(`${progressIndex(queueProgress(queue)) + 1}${isReturn ? 'r' : ''}`);
    queue = advanceQueue(queue, shown.length === 1 ? 'lapse' : 'full');
  }
  expect(shown).toEqual(['1', '2', '3', '4', '5', '5r', '6']);
});

it('grades a finished trial only', () => {
  expect(gradeOfTrial(play(trial, HAVE))).toBeNull();
  expect(gradeOfTrial(play(trial, HAVE, tap(answer)))).toBe('full');
  expect(gradeOfTrial(play(trial, NOT, tap(answer)))).toBe('partial');
  expect(gradeOfTrial(play(trial, HAVE, tap(wrong1), tap(answer)))).toBe('lapse');
});

describe('advanceDelay', () => {
  it('moves on after a clean success, leaving longer to read when there was no audio', () => {
    expect(advanceDelay('full', 'finished')).toBe(800);
    expect(advanceDelay('full', 'unavailable')).toBe(2500);
  });

  it('waits after help or a mistake, and when the audio was interrupted', () => {
    for (const grade of ['partial', 'lapse', null] as const) {
      for (const speech of ['finished', 'interrupted', 'unavailable'] as const) {
        expect(advanceDelay(grade, speech)).toBeNull();
      }
    }
    expect(advanceDelay('full', 'interrupted')).toBeNull();
  });
});

it('a tap right after the screen changed is not meant for the new screen', () => {
  expect(isStrayTap(1000, 1399)).toBe(true);
  expect(isStrayTap(1000, 1400)).toBe(false);
});
