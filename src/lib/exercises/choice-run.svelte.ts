// The run of a session of choice trials: which round is in play, its trial, its
// speech, its timers and its record. The six choice exercises build their rounds
// and draw them; the flow is the same for all of them and lives here and in
// choice.ts. Uses runes: call it while the view component initialises.

import { onMount } from 'svelte';
import { isAnswerRevealed, stepTrial, type RevealState, type TrialEvent, type TrialState } from '$lib/engine/trial';
import type { ExerciseType, Item, Language } from '$lib/types';
import { playFeedback } from '$lib/utils/feedback';
import type { KeyboardNavParams } from '$lib/utils/keyboard-nav';
import { recordTrial } from '$lib/utils/record-trial';
import { isStrayTap } from '$lib/utils/stray-tap';
import { createCancellableTimer } from '$lib/utils/timer';
import { speechLangFor, useTts, type SpeechOutcome } from '$lib/utils/tts.svelte';
import { choiceCards, choiceOutcome, startChoice, tapAnswer, type ChoiceCard } from './choice';
import { cleanSuccessDelay } from './naming';

/** What one round of a choice exercise asks: its options, its right answer, and what it says. */
export interface ChoiceRound<O = string, T extends Item = Item> {
  /** The item the round is about: the attempts key and the results entry. */
  readonly item: T;
  /** The options on show, in the order drawn. */
  readonly options: readonly O[];
  /** The right options: a tap on any of them ends the trial. */
  readonly answers: readonly number[];
  /** What tapping option i records as the attempt's response. */
  readonly response: (index: number) => string;
  /** Said when the round opens, if anything: its question read out, or the word to listen to. */
  readonly opening?: string;
  /** Said as soon as the answer is out and again on reveal: the whole word, or the truth told. */
  readonly said: string;
}

export interface ChoiceSessionOptions<O, T extends Item> {
  exerciseType: ExerciseType;
  rounds: readonly ChoiceRound<O, T>[];
  language: Language;
  speechRate?: number;
  ttsVoiceUri?: string | null;
  /** Whether questions and answers are said without asking: the speak-buttons setting. */
  speakButtonsEnabled?: boolean;
  oncomplete?: (results: { score: number; total: number; details: Array<{ word: T; correct: boolean }> }) => void;
}

export function createChoiceSession<O, T extends Item>({
  exerciseType,
  rounds,
  language,
  speechRate = 0.8,
  ttsVoiceUri = null,
  speakButtonsEnabled = true,
  oncomplete,
}: ChoiceSessionOptions<O, T>) {
  const tts = useTts();
  const advanceTimer = createCancellableTimer();
  const lang = speechLangFor(language);
  const results: Array<{ word: T; correct: boolean }> = [];

  let index = $state(0);
  let trial = $state.raw<TrialState | null>(null);
  /** When the screen last changed, on the trial's clock. */
  let changedAt = 0;
  let mounted = false;
  let completed = false;

  const round = $derived(rounds[index]);
  const cards = $derived<ChoiceCard[]>(trial ? choiceCards(trial) : []);
  /** The answer is on show: marked to be tapped, or already tapped (green). */
  const answerShown = $derived(!!trial && isAnswerRevealed(trial));
  const revealed = $derived(trial?.phase === 'reveal');

  /** Says it aloud now, cutting off whatever was being said; none stops the speech. */
  function say(text: string | undefined): void {
    if (text) void tts.say(text, lang);
    else tts.cancel();
  }

  /** Says what the round would say by itself: nothing when the speak buttons are off. */
  function speak(text: string | undefined, after?: Promise<void>): Promise<SpeechOutcome> {
    if (!speakButtonsEnabled || !text) {
      tts.cancel();
      return Promise.resolve('unavailable');
    }
    return tts.say(text, lang, after);
  }

  function open(i: number) {
    const next = rounds[i];
    index = i;
    trial = next ? startChoice(next.options.length, next.answers, performance.now()) : null;
    changedAt = performance.now();
    if (next && mounted) speak(next.opening);
  }

  function act(event: TrialEvent) {
    const now = performance.now();
    if (!trial || completed || isStrayTap(changedAt, now)) return;
    const state = stepTrial(trial, event, now);
    if (state === trial) return;
    trial = state;
    changedAt = now;
    if (state.phase === 'reveal') {
      finish(state);
      return;
    }
    // A choice trial has no hints: after a wrong tap the answer is out at once.
    speak(round?.said);
  }

  function finish(state: RevealState) {
    const { evidence, clean } = choiceOutcome(state);
    const answered = round!;
    results.push({ word: answered.item, correct: evidence.firstTapCorrect });
    recordTrial({
      itemId: answered.item.id,
      exerciseType,
      language,
      response: answered.response(evidence.firstTapIndex),
      evidence,
    });
    // The word follows the chime, which would mask its first syllable.
    const spoken = speak(answered.said, playFeedback(true));
    void spoken.then((speech) => {
      const delay = cleanSuccessDelay(clean, speech);
      if (delay !== null && trial === state) advanceTimer.schedule(next, delay);
    });
  }

  function next() {
    if (completed) return;
    advanceTimer.clear();
    tts.cancel();
    if (index + 1 >= rounds.length) {
      completed = true;
      trial = null;
      const score = results.filter((result) => result.correct).length;
      oncomplete?.({ score, total: results.length, details: results });
      return;
    }
    open(index + 1);
  }

  function tapOption(i: number) {
    act({ type: 'tap', index: i });
  }

  /** The "Siguiente" button: never a stray tap. */
  function tapNext() {
    if (!isStrayTap(changedAt, performance.now())) next();
  }

  /** Enter: the marked answer while it waits to be tapped, then "Siguiente" on the reveal. */
  function confirm() {
    if (!trial) return;
    if (trial.phase === 'reveal') {
      tapNext();
      return;
    }
    const event = tapAnswer(trial);
    if (event) act(event);
  }

  const keyboard = $derived<KeyboardNavParams>({
    getFeedbackState: () => (trial && isAnswerRevealed(trial) ? 'answer' : 'none'),
    optionCount: trial?.phase === 'choose' ? trial.setup.optionCount : 0,
    onSelectOption: tapOption,
    onConfirm: confirm,
    isActive: !!trial,
  });

  onMount(() => {
    tts.init();
    mounted = true;
    if (trial) speak(round?.opening);
    return () => {
      mounted = false;
      advanceTimer.clear();
      tts.destroy();
    };
  });
  $effect(() => tts.setRate(speechRate));
  $effect(() => tts.setVoiceUri(ttsVoiceUri));

  open(0);

  return {
    get index() {
      return index;
    },
    get total() {
      return rounds.length;
    },
    get round() {
      return round as ChoiceRound<O, T> | undefined;
    },
    get trial() {
      return trial;
    },
    get cards() {
      return cards;
    },
    get answerShown() {
      return answerShown;
    },
    get revealed() {
      return revealed;
    },
    get isSpeaking() {
      return tts.isSpeaking;
    },
    get keyboard() {
      return keyboard;
    },
    tap: tapOption,
    tapNext,
    confirm,
    /** A listen button: whoever asks to hear it again is not done with this screen. */
    listen(text: string | undefined) {
      advanceTimer.clear();
      say(text);
    },
  };
}
