// What a naming exercise shows, says and does next, decided from the trial's
// state (engine/trial.ts) and the item's content (sources/). Pure:
// NamingExercise.svelte draws these answers and makes no decision of its own.

import { buildFoils } from '$lib/engine/foils';
import { gradeOf, type Grade } from '$lib/engine/grading';
import type { Random } from '$lib/engine/selection';
import type { Presentation, QueueProgress } from '$lib/engine/session-queue';
import {
  evidenceOf, isAnswerRevealed, startTrial, type Cue, type Hint, type TrialEvent, type TrialState,
} from '$lib/engine/trial';
import type { Item } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';
import type { SpeechOutcome } from '$lib/utils/tts.svelte';
import type { Content, ItemSource, Message, Stimulus } from './sources/source';

export interface NamingTrial<S extends Stimulus = Stimulus> {
  readonly presentation: Presentation<Item>;
  readonly content: Content<S>;
  readonly options: readonly Item[];
  /** The options as drawings to choose from; absent when they are words. */
  readonly tiles?: readonly S[];
  readonly state: TrialState;
}

/** Sets up the trial of a presentation: its content, its options and the first state. */
export function openTrial<S extends Stimulus>(
  presentation: Presentation<Item>,
  source: ItemSource<Item, S>,
  level: number,
  now: number,
  random: Random = Math.random
): NamingTrial<S> {
  const { item, direction } = presentation;
  const content = source.content(item, direction);
  const options = shuffleArray([item, ...buildFoils(item, source, level, direction, random)], random);
  const meanings = options.map((option) => source.content(option, direction).cues.meaning);
  const has: Record<Hint, boolean> = {
    meaning: !!content.cues.meaning && !areAllAlike(meanings),
    sound: !!content.cues.sound,
  };
  const hints = (['meaning', 'sound'] satisfies Hint[]).filter((hint) => has[hint]);
  const state = startTrial(
    {
      askFirst: direction === 'name',
      hints: new Set(hints),
      optionCount: options.length,
      answerIndex: options.indexOf(item),
    },
    now
  );
  const tiles = content.drawOption && options.map(content.drawOption);
  return { presentation, content, options, tiles, state };
}

/** Help that fits every option rules none of them out. */
const areAllAlike = (meanings: readonly Content['cues']['meaning'][]): boolean =>
  new Set(meanings.map((meaning) => JSON.stringify(meaning))).size === 1;

// ── Shown ──────────────────────────────────────────────────────────────

/** The one thing to read in each state: a sentence, or a few large letters under a short lead. */
export type Panel =
  | { kind: 'invitation' | 'instruction' | 'meaning'; text: string | Message }
  | { kind: 'sound' | 'answer'; lead: Message; text: string }
  | { kind: 'word'; text: string };

export function panelOf(trial: NamingTrial): Panel {
  const { state, content: { cues } } = trial;
  if (state.phase === 'attempt') {
    return { kind: 'invitation', text: { key: 'exercises.naming.invitation' } };
  }
  if (state.phase === 'reveal') return { kind: 'word', text: cues.answer };
  return helpFor(state.cue, trial);
}

function helpFor(cue: Cue | null, { tiles, content: { cues } }: NamingTrial): Panel {
  switch (cue) {
    case null:
      return {
        kind: 'instruction',
        text: { key: tiles ? 'exercises.naming.choose_drawing' : 'exercises.naming.choose' },
      };
    case 'meaning':
      return { kind: 'meaning', text: cues.meaning! };
    case 'sound':
      return { kind: 'sound', lead: { key: 'exercises.naming.starts_with' }, text: `${cues.sound}…` };
    case 'answer':
      return {
        kind: 'answer',
        lead: { key: tiles ? 'exercises.naming.tap_this_drawing' : 'exercises.naming.tap_this' },
        text: cues.answer,
      };
  }
}

/**
 * The panels to make room for: beside the options, every one that can come up, so
 * that the options never move under a finger on its way to one.
 */
export function panelsOf(trial: NamingTrial): Panel[] {
  if (trial.state.phase !== 'choose') return [panelOf(trial)];
  return ([null, ...trial.state.setup.hints, 'answer'] satisfies (Cue | null)[])
    .map((cue) => helpFor(cue, trial));
}

/**
 * Whether what is asked about is on show. A place question must not show it: it
 * is one of the options, and appears on its own once it has been found.
 */
export const showsStimulus = ({ tiles, state }: NamingTrial): boolean =>
  !tiles || state.phase === 'reveal';

/**
 * What names each option: its word. A drawing only has a number, the one that
 * chooses it on the keyboard: its name would answer the question.
 */
export const optionLabels = ({ tiles, options }: NamingTrial): (string | Message)[] =>
  options.map(({ word }, i) =>
    tiles ? { key: 'exercises.naming.option', params: { number: String(i + 1) } } : word
  );

/** Whether nothing has happened yet: a place trial starts at the options, always without a cue. */
const isOpening = ({ state }: NamingTrial): boolean =>
  state.phase === 'attempt' ||
  (state.phase === 'choose' && !state.setup.askFirst && state.cue === null);

/**
 * What a screen reader is told on arriving at this state, as parts to be joined.
 * A new item starts with its question. The answer is given as the option to tap.
 */
export function announcementOf(trial: NamingTrial): (string | Message)[] {
  const panel = panelOf(trial);
  const { state, content, presentation } = trial;
  if (isOpening(trial)) {
    const label: Message[] = presentation.pass > 0 ? [{ key: 'exercises.naming.review' }] : [];
    return [...label, content.prompt, panel.text];
  }
  if (panel.kind === 'answer') return [panel.lead, optionLabels(trial)[state.setup.answerIndex]];
  return 'lead' in panel ? [panel.lead, panel.text] : [panel.text];
}

/** Letters of the longest word, which decides how large a text can be without breaking it. */
export const longestWord = (text: string): number =>
  Math.max(...text.split(/[\s-]/).map((word) => word.length));

export type OptionState = 'default' | 'crossed' | 'answer';

export function optionStates({ state }: NamingTrial): OptionState[] {
  return Array.from({ length: state.setup.optionCount }, (_, i) => {
    if (state.disabled.includes(i)) return 'crossed';
    return isAnswerRevealed(state) && i === state.setup.answerIndex ? 'answer' : 'default';
  });
}

/** Whether "Pista" still has something to give. */
export const hasMoreHelp = ({ state }: NamingTrial): boolean =>
  state.phase === 'choose' && state.cue !== 'answer';

/** What Enter does: the way forward in each state. `null` leaves the finished trial. */
export function primaryEvent(trial: NamingTrial): TrialEvent | null {
  switch (trial.state.phase) {
    case 'attempt':
      return { type: 'report', have: true };
    case 'choose':
      return hasMoreHelp(trial)
        ? { type: 'cue' }
        : { type: 'tap', index: trial.state.setup.answerIndex };
    case 'reveal':
      return null;
  }
}

/**
 * The position for the "3 of 10" progress. Only first presentations count, so a
 * return stays at the last item that was new.
 */
export const progressIndex = ({ done, isReturn }: QueueProgress): number =>
  isReturn ? done - 1 : done;

// ── Said ───────────────────────────────────────────────────────────────

/**
 * What to say on arriving at this state, whether by a cue, a mistake or the
 * right answer. A place trial opens with its question, which is all there is to
 * go by. A string is in the content language, a message in the interface's.
 */
export function utteranceOf(trial: NamingTrial): string | Message | undefined {
  const { state, tiles, content: { prompt, cues } } = trial;
  if (tiles && isOpening(trial)) return prompt;
  if (state.phase === 'reveal') return cues.answer;
  if (state.cue === 'sound') return speakableSyllable(cues.sound!);
  return state.cue ? cues[state.cue] : undefined;
}

/**
 * What the app says by itself on arriving at this state: nothing when the
 * patient has turned the speak buttons off. The listen buttons of the question,
 * the help and the word say it whenever they are tapped.
 */
export const automaticUtterance = (trial: NamingTrial, speakButtonsEnabled: boolean) =>
  speakButtonsEnabled ? utteranceOf(trial) : undefined;

/** Without its written accent: voices spell out a lone accented letter ("a acentuada" in Ávila). */
const speakableSyllable = (syllable: string) =>
  syllable.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC');

/** How well the name was retrieved; null when the trial is not over or did not ask for it. */
export function gradeOfTrial({ state }: NamingTrial): Grade | null {
  const evidence = state.phase === 'reveal' ? evidenceOf(state) : null;
  return evidence?.kind === 'naming' ? gradeOf(evidence) : null;
}

// ── When ───────────────────────────────────────────────────────────────

/** From the end of the word's audio to the next item. */
const AFTER_AUDIO_MS = 800;
/** The same without audio: time to read the word. */
const WITHOUT_AUDIO_MS = 2500;

/**
 * How long until a finished trial moves on by itself, or null when it waits for
 * "Siguiente": always, except after a clean success that nobody interrupted.
 */
export function advanceDelay(grade: Grade | null, speech: SpeechOutcome): number | null {
  if (grade !== 'full' || speech === 'interrupted') return null;
  return speech === 'finished' ? AFTER_AUDIO_MS : WITHOUT_AUDIO_MS;
}

const SETTLE_MS = 400;

/**
 * Whether a tap comes so soon after the screen changed that it was meant for
 * what was there before: the second tap of an unsteady hand must not choose an
 * option that has just appeared under the finger.
 */
export const isStrayTap = (changedAt: number, now: number): boolean => now - changedAt < SETTLE_MS;
