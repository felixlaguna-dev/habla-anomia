<script lang="ts">
  // The "name it" exercise, for any item source: see the item, try to say its
  // name, find it among the options with as much help as it takes, and end on
  // the whole word. Missed items come back later in the session.
  //
  // A thin view: the trial is engine/trial.ts, the order of items is
  // engine/session-queue.ts, and what to show, say and do next is
  // exercises/naming.ts.
  import { onMount } from 'svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import {
    advanceQueue, createQueue, currentPresentation, queueProgress, skipCurrent,
    type SessionQueue,
  } from '$lib/engine/session-queue';
  import { evidenceOf, stepTrial, type RevealState, type TrialEvent } from '$lib/engine/trial';
  import {
    advanceDelay, announcementOf, automaticUtterance, gradeOfTrial, hasMoreHelp, openTrial, optionLabels,
    optionStates, panelOf, panelsOf, primaryEvent, progressIndex, showsStimulus, utteranceOf, type NamingTrial,
  } from '$lib/exercises/naming';
  import { nextQuestion, quizOptionStates, quizStep, startQuiz, tapQuiz, type QuizState } from '$lib/exercises/questions';
  import { getExerciseMeta } from '$lib/exercises/registry';
  import type { FigureStimulus, ItemSource, Message, PhotoStimulus, TextStimulus } from '$lib/exercises/sources/source';
  import { locale, t } from '$lib/i18n';
  import type { ExerciseType, Item, Language } from '$lib/types';
  import { playFeedback } from '$lib/utils/feedback';
  import type { KeyboardNavParams } from '$lib/utils/keyboard-nav';
  import { longestWord } from '$lib/utils/longest-word';
  import { resolveImageUrl } from '$lib/utils/paths';
  import { recordTrial } from '$lib/utils/record-trial';
  import { isStrayTap } from '$lib/utils/stray-tap';
  import { createCancellableTimer } from '$lib/utils/timer';
  import { speechLangFor, useTts, type SpeechOutcome } from '$lib/utils/tts.svelte';
  import ExerciseShell from './ExerciseShell.svelte';
  import Figure from './Figure.svelte';
  import OptionGrid from './OptionGrid.svelte';
  import SpeakButton from './SpeakButton.svelte';
  import './exercise-common.css';

  type Result = { word: Item; correct: boolean };
  /** The kinds of stimulus this view draws: a new one here does not compile until it is drawn below. */
  type Drawn = FigureStimulus | PhotoStimulus | TextStimulus;
  type Trial = NamingTrial<Drawn>;
  type Props = {
    exerciseType: ExerciseType;
    words: Item[];
    source: ItemSource<Item, Drawn>;
    /** Difficulty level (1–5): how many wrong options there are, and how close. */
    level: number;
    /** Language of the names. */
    language?: Language;
    speechRate?: number;
    ttsVoiceUri?: string | null;
    /**
     * Whether options have a small listen button, and whether questions, help and
     * answers are said without asking. They can be heard on request either way.
     */
    speakButtonsEnabled?: boolean;
    /** First presentations only: returns are practice. */
    oncomplete?: (results: { score: number; total: number; details: Result[]; explanation?: Message }) => void;
  };

  let {
    exerciseType,
    words,
    source,
    level,
    language = 'es',
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
  }: Props = $props();

  // --- Session ---
  let queue = $state.raw(createQueue(words, source.returns));
  /** The current item's photo could not be loaded: it cannot be asked. */
  let photoFailed = $state(false);
  /** Questions that prime a naming trial: while one is up, the trial is not open yet. */
  let quiz = $state.raw<QuizState | null>(null);
  /** The stimulus the questions are asked over (the item's photo). */
  let quizStimulus = $state.raw<Drawn | null>(null);
  let trial = $state.raw(openCurrent());
  let progress = $derived(queueProgress(queue));
  const results: Result[] = [];
  /** When the screen last changed, on the trial's clock. */
  let changedAt = performance.now();

  /**
   * Opens what the queue holds next: the questions that prime an item's naming
   * (first presentations only), or the trial itself.
   */
  function openCurrent(): Trial | undefined {
    photoFailed = false;
    const presentation = currentPresentation(queue);
    const questions = presentation?.pass === 0 ? source.questions?.(presentation.item) : undefined;
    if (presentation && questions?.length) {
      quiz = startQuiz(questions);
      quizStimulus = source.content(presentation.item, presentation.direction).stimulus;
      return undefined;
    }
    quiz = null;
    quizStimulus = null;
    return presentation && openTrial(presentation, source, level, performance.now());
  }

  function act(event: TrialEvent) {
    const now = performance.now();
    if (!trial || photoFailed || isStrayTap(changedAt, now)) return;
    const state = stepTrial(trial.state, event, now);
    if (state === trial.state) return;
    trial = { ...trial, state };
    changedAt = now;

    if (state.phase === 'reveal') {
      finish(trial, state);
      return;
    }
    speak(trial);
  }

  /** Says what the state calls for, if anything, instead of what was being said. */
  async function speak(arrived: Trial, after?: Promise<void>): Promise<SpeechOutcome> {
    const utterance = automaticUtterance(arrived, speakButtonsEnabled);
    if (utterance) return say(utterance, after);
    tts.cancel();
    return 'unavailable';
  }

  async function finish(finished: Trial, state: RevealState) {
    // The word follows the chime, which would mask its first syllable.
    const spoken = speak(finished, playFeedback(true));
    const { options, presentation: { item, direction, pass } } = finished;
    const evidence = evidenceOf(state);
    if (pass === 0) results.push({ word: item, correct: evidence.firstTapCorrect });
    recordTrial({
      itemId: item.id,
      exerciseType,
      language,
      response: options[evidence.firstTapIndex].word,
      evidence,
      direction,
      repeat: pass > 0,
    });
    const delay = advanceDelay(gradeOfTrial(finished), await spoken);
    if (delay !== null && trial === finished) advanceTimer.schedule(next, delay);
  }

  function next() {
    if (trial) go(advanceQueue(queue, gradeOfTrial(trial)));
  }

  /**
   * The photo could not be loaded, so the item cannot be asked: the trial is
   * dropped, neither recorded nor counted, and its card stays due for the next
   * session.
   */
  function skip() {
    if (trial) go(skipCurrent(queue));
  }

  function go(nextQueue: SessionQueue<Item>) {
    advanceTimer.clear();
    queue = nextQueue;
    trial = openCurrent();
    changedAt = performance.now();
    if (trial) {
      speak(trial);
    } else {
      tts.cancel();
      // The questions that prime the next item are on show: the session goes on.
      if (quiz) return;
      const score = results.filter(({ correct }) => correct).length;
      // Nothing asked at all (no photo could be loaded): say so instead of scoring 0 of 0.
      const explanation = results.length === 0 ? { key: 'exercises.naming.photos_failed' } : undefined;
      oncomplete?.({ score, total: results.length, details: results, explanation });
    }
  }

  function tapNext() {
    if (!isStrayTap(changedAt, performance.now())) next();
  }

  function tapSkip() {
    if (!isStrayTap(changedAt, performance.now())) skip();
  }

  /** A beat to see the right option marked before the next question. */
  const QUIZ_BEAT_MS = 700;

  function quizTap(index: number) {
    const now = performance.now();
    if (!quiz || photoFailed || isStrayTap(changedAt, now)) return;
    const next = tapQuiz(quiz, index);
    if (next === quiz) return;
    quiz = next;
    changedAt = now;
    playFeedback(next.settled);
    if (next.settled) advanceTimer.schedule(advanceQuiz, QUIZ_BEAT_MS);
  }

  /** The next question, or the naming trial once they are over. */
  function advanceQuiz() {
    if (!quiz) return;
    const next = nextQuestion(quiz);
    changedAt = performance.now();
    if (next) {
      quiz = next;
      return;
    }
    quiz = null;
    const presentation = currentPresentation(queue);
    if (!presentation) return;
    trial = openTrial(presentation, source, level, performance.now());
    speak(trial);
    changedAt = performance.now();
  }

  /** Nothing to name without its picture: speech stops and the failure is shown. */
  function photoError() {
    photoFailed = true;
    tts.cancel();
  }

  // --- Speech ---
  const tts = useTts();
  const advanceTimer = createCancellableTimer();
  onMount(() => {
    tts.init();
    return () => {
      tts.destroy();
      advanceTimer.clear();
    };
  });
  $effect(() => tts.setRate(speechRate));
  $effect(() => tts.setVoiceUri(ttsVoiceUri));

  const textOf = (text: string | Message) => (typeof text === 'string' ? text : $t(text.key, text.params));
  const photoFailedText = $derived($t('exercises.naming.photo_failed'));
  const say = (text: string | Message, after?: Promise<void>) =>
    tts.say(textOf(text), speechLangFor(typeof text === 'string' ? language : $locale), after);

  /** A listen button: whoever asks to hear it again is not done with this screen. */
  function listen(text: string | Message | undefined) {
    advanceTimer.clear();
    if (text) say(text);
  }

  // --- View ---
  const accent = getExerciseMeta(exerciseType)!.color;

  /** For the kinds of stimulus that sources may give but `Drawn` leaves out. */
  function cannotDraw(stimulus: never): never {
    throw new Error(`NamingExercise cannot draw this stimulus: ${JSON.stringify(stimulus)}`);
  }

  function doPrimary() {
    if (photoFailed) {
      tapSkip();
      return;
    }
    const event = trial && primaryEvent(trial);
    if (event) act(event);
    else tapNext();
  }

  let keyboardNavParams = $derived<KeyboardNavParams>(
    quiz
      ? {
          getFeedbackState: () => 'none',
          optionCount: quizStep(quiz).options.length,
          onSelectOption: (index) => quizTap(index),
          onConfirm: () => {},
          isActive: !photoFailed,
        }
      : {
          getFeedbackState: () => 'none',
          optionCount: trial?.state.phase === 'choose' ? trial.options.length : 0,
          onSelectOption: (index) => act({ type: 'tap', index }),
          onConfirm: doPrimary,
          onToggleHint: trial && hasMoreHelp(trial) ? () => act({ type: 'cue' }) : undefined,
          isActive: !!trial,
        }
  );

  // When the control in use goes away with the change, the focus moves to what
  // came in its place. What does not fit is scrolled to: the controls above all.
  let promptEl = $state<HTMLElement>();
  let controlsEl = $state<HTMLElement>();
  $effect(() => {
    if (!(trial || quiz) || !controlsEl) return;
    const focused = document.activeElement;
    if (
      !focused || focused === document.body || focused.matches(':disabled') ||
      getComputedStyle(focused).visibility === 'hidden'
    ) {
      controlsEl.focus({ preventScroll: true });
    }
    promptEl?.scrollIntoView({ block: 'nearest' });
    controlsEl.scrollIntoView({ block: 'nearest' });
  });
</script>

{#snippet attemptButton(have: boolean, label: string, mark: string)}
  <button type="button" class="attempt-button" onclick={() => act({ type: 'report', have })}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 11.5a8.4 8.4 0 0 1-12.2 7.6L3 21l1.9-5.8A8.4 8.4 0 1 1 21 11.5z" />
      <path d={mark} />
    </svg>
    <span class="fitted">{label}</span>
  </button>
{/snippet}

{#snippet drawing(stimulus: Drawn)}
  {#if stimulus.kind === 'figure'}
    <Figure
      figure={stimulus.figure}
      highlight={stimulus.regions}
      view={stimulus.view}
      figureLabel={textOf(stimulus.label)}
      {accent}
    />
  {:else if stimulus.kind === 'photo'}
    <div class="photo">
      {#if photoFailed}
        <span class="photo-missing" aria-hidden="true">📷</span>
      {:else}
        <img src={resolveImageUrl(stimulus.url)} alt="" onerror={photoError} />
      {/if}
    </div>
  {:else if stimulus.kind === 'text'}
    <p class="text-stimulus">{stimulus.text}</p>
  {:else}
    {cannotDraw(stimulus)}
  {/if}
{/snippet}

{#if trial || quiz}
  <ExerciseShell
    current={progressIndex(progress)}
    total={progress.total}
    ariaLabel={textOf(quiz ? quizStep(quiz).prompt : trial!.content.prompt)}
    {keyboardNavParams}
  >
    {#if photoFailed}
      <!-- The one thing read out by screen readers. What is on screen is not live:
           it would be read twice, or not at all when it was already there. -->
      <p class="sr-only" aria-live="polite" aria-atomic="true">{photoFailedText}</p>
      <div class="trial">
        <div class="stimulus">{@render drawing((quiz ? quizStimulus : trial!.content.stimulus)!)}</div>
        <div
          class="controls"
          role="group"
          aria-label={$t('exercises.naming.answer_area')}
          tabindex="-1"
          bind:this={controlsEl}
        >
          <div class="panel photo-failed">
            <p><span class="text fitted" style:--longest-word={longestWord(photoFailedText)}>{photoFailedText}</span></p>
          </div>
          <Button size="xl" fullWidth onclick={tapSkip}>{$t('common.next')}</Button>
        </div>
      </div>
    {:else if quiz}
      {@const step = quizStep(quiz)}
      <p class="sr-only" aria-live="polite" aria-atomic="true">{textOf(step.prompt)}</p>
      <div class="prompt" bind:this={promptEl}>
        <p class="fitted" style:--longest-word={longestWord(textOf(step.prompt))}>{textOf(step.prompt)}</p>
        <SpeakButton onclick={() => listen(step.prompt)} />
      </div>
      <div class="trial">
        {#if quizStimulus}<div class="stimulus">{@render drawing(quizStimulus)}</div>{/if}
        <div
          class="controls"
          role="group"
          aria-label={$t('exercises.naming.answer_area')}
          tabindex="-1"
          bind:this={controlsEl}
        >
          <!-- Feature values are phrases: two columns, one when a value is too wide for half a row. -->
          <OptionGrid
            options={step.options}
            states={quizOptionStates(quiz)}
            speakEnabled={speakButtonsEnabled}
            twoColumns
            onselect={(index) => quizTap(index)}
            onspeak={listen}
          />
        </div>
      </div>
    {:else if trial}
      {@const { state: { phase }, tiles, content: { prompt, stimulus } } = trial}
      {@const utterance = utteranceOf(trial)}
      <p class="sr-only" aria-live="polite" aria-atomic="true">{announcementOf(trial).map(textOf).join('. ')}</p>
    <div class="prompt" bind:this={promptEl}>
      <p class="fitted" style:--longest-word={longestWord(textOf(prompt))}>
        {#if progress.isReturn}<span class="return-label">{$t('exercises.naming.review')}</span>{/if}
        {textOf(prompt)}
      </p>
      <SpeakButton onclick={() => listen(prompt)} />
    </div>

    <div class="trial">
      {#if showsStimulus(trial)}
        <div class="stimulus">{@render drawing(stimulus)}</div>
      {/if}

      <div
        class="controls"
        role="group"
        aria-label={$t('exercises.naming.answer_area')}
        tabindex="-1"
        bind:this={controlsEl}
      >
        <div class="help">
          {#each panelsOf(trial) as panel (panel.kind)}
            {@const text = textOf(panel.text)}
            <div class="panel {panel.kind}" class:waiting={panel.kind !== panelOf(trial).kind}>
              <p>
                {#if 'lead' in panel}<span class="lead">{textOf(panel.lead)}</span>{/if}
                <span class="text fitted" style:--longest-word={longestWord(text)}>{text}</span>
              </p>
              {#if panel.kind !== 'invitation' && panel.kind !== 'instruction'}
                <SpeakButton onclick={() => listen(utterance)} />
              {/if}
            </div>
          {/each}
          {#if phase === 'choose'}
            <button
              type="button"
              class="exercise-action-button hint"
              class:waiting={!hasMoreHelp(trial)}
              onclick={() => act({ type: 'cue' })}
            >
              <span aria-hidden="true">💡</span>
              {$t('exercises.naming.hint')}
            </button>
          {/if}
        </div>

        {#if phase === 'attempt'}
          {@const [have, notHave] = [$t('exercises.naming.have'), $t('exercises.naming.not_have')]}
          <div class="attempt" style:--longest-word={longestWord(`${have} ${notHave}`)}>
            {@render attemptButton(true, have, 'M8.5 11.5l2.5 2.5 4.5-5')}
            {@render attemptButton(false, notHave, 'M8 11.5h.01M12 11.5h.01M16 11.5h.01')}
          </div>
        {:else if phase === 'choose'}
          {#snippet tile(index: number)}{@render drawing(tiles![index])}{/snippet}
          <div class="options">
            <OptionGrid
              options={optionLabels(trial).map(textOf)}
              states={optionStates(trial)}
              draw={tiles && tile}
              speakEnabled={speakButtonsEnabled}
              onselect={(index) => act({ type: 'tap', index })}
              onspeak={listen}
            />
          </div>
        {:else}
          <Button size="xl" fullWidth onclick={tapNext}>{$t('common.next')}</Button>
        {/if}
      </div>
    </div>
    {/if}
  </ExerciseShell>
{:else if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{/if}

<style>
  /* As large as the text size asks (--size), but never so large that a word would
     have to be broken: 0.7em is a wide bold letter; --beside is the room that
     something next to the text takes in its container. */
  .fitted {
    font-size: var(--size);
    font-size: min(var(--size), (100cqi - var(--beside, calc(56px + var(--space-sm)))) / (0.7 * var(--longest-word)));
  }

  .prompt {
    container-type: inline-size;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
    width: 100%;
    text-align: center;
  }

  /* On a narrow screen the largest text sizes stop at some 18 letters a line, or
     the question would take the room of its answers. */
  .prompt p {
    --size: min(var(--font-size-xl), 7.4cqi);
    font-weight: 700;
    line-height: 1.3;
    text-wrap: balance;
  }

  .return-label {
    display: block;
    width: fit-content;
    margin: 0 auto var(--space-xs);
    padding: 0 var(--space-sm);
    border: 2px solid var(--border-light);
    border-radius: var(--radius-full);
    font-size: var(--font-size-sm);
    font-weight: 600;
  }

  .trial {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    width: 100%;
  }

  /* The figure takes what the header, four options and the help leave (in rem,
     since those grow with the text size), and keeps that size through the whole
     trial so that it never jumps. */
  .stimulus {
    width: 100%;
    --figure-min-height: 0;
    --figure-max-height: clamp(130px, 100dvh - 35rem, 46dvh);
  }

  /* A sentence with a gap: one readable paragraph where the picture would be. */
  .text-stimulus {
    margin: 0 auto;
    max-width: 100%;
    padding: var(--space-sm);
    font-size: var(--font-size-2xl);
    font-weight: 600;
    line-height: 1.45;
    text-align: center;
    text-wrap: balance;
    overflow-wrap: break-word;
  }

  /* The photos are square (512 x 512) and fill the same box in every phase: the
     height comes from the stimulus room, not from what is shown beside it. */
  .photo {
    width: min(100%, var(--figure-max-height));
    aspect-ratio: 1;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-2);
    border: 2px solid var(--border);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }

  .photo img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .photo-missing {
    font-size: var(--font-size-2xl);
  }

  .photo-failed {
    grid-area: auto;
    min-height: 60px;
  }

  .controls {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    width: 100%;
  }

  /* Focused by the program only, to give the keyboard and screen readers a place
     to go on from. */
  .controls:focus {
    outline: none;
  }

  /* All panels lie in the same place and the tallest sets the height, so moving
     from one to the next moves nothing else. */
  .help {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--space-sm);
    min-height: 60px;
  }

  .panel {
    grid-area: 1 / 1;
    container-type: inline-size;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
    text-align: center;
  }

  .panel.invitation,
  .panel.answer,
  .panel.word {
    grid-column: 1 / -1;
  }

  .waiting {
    visibility: hidden;
  }

  .hint {
    grid-area: 1 / 2;
    flex-direction: column;
    justify-content: center;
    gap: 0;
    line-height: 1.3;
    padding: var(--space-xs) var(--space-sm);
    min-width: 72px;
  }

  .panel p {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.25;
    text-wrap: balance;
  }

  .text {
    --size: var(--font-size-lg);
  }

  .lead {
    font-size: 1rem;
    color: var(--text-dim);
  }

  .meaning .text {
    font-weight: 700;
  }

  .sound .text,
  .answer .text,
  .word .text {
    font-weight: 800;
  }

  .answer .text {
    --size: var(--font-size-xl);
  }

  .sound .text {
    --size: var(--font-size-2xl);
  }

  .word .text {
    --size: var(--font-size-3xl);
  }

  .word {
    padding: var(--space-md) var(--space-sm);
    background: var(--surface);
    border: 3px solid var(--success);
    border-radius: var(--radius-lg);
  }

  /* Drawn options take what the header, the question and the help leave. */
  .options {
    --drawings-height: clamp(260px, 100dvh - 22rem, 460px);
  }

  .attempt {
    display: flex;
    gap: 24px;
  }

  /* Both alike, down to the size of the text: neither answer is the better one. */
  .attempt-button {
    container-type: inline-size;
    flex: 1 1 0;
    min-width: 0;
    min-height: 120px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
    padding: var(--space-sm) 4px;
    background: var(--surface);
    color: var(--text);
    border: 3px solid var(--primary);
    border-radius: var(--radius-lg);
    font-family: var(--font-family);
    font-weight: 700;
    line-height: 1.2;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
  }

  .attempt-button span {
    --size: var(--font-size-xl);
    --beside: 0px;
  }

  .attempt-button:hover {
    background: var(--surface-2);
  }

  .attempt-button svg {
    width: 40px;
    height: 40px;
    flex: none;
    fill: none;
    stroke: var(--primary);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  @media (min-width: 768px) {
    .prompt p {
      --size: var(--font-size-2xl);
    }

    .trial,
    .controls {
      gap: var(--space-md);
    }

    .stimulus {
      --figure-max-height: clamp(200px, 100dvh - 40rem, 62dvh);
    }

    .options {
      --drawings-height: clamp(260px, 100dvh - 24rem, 620px);
    }

    .text {
      --size: var(--font-size-xl);
    }

    .answer .text {
      --size: var(--font-size-2xl);
    }

    .hint {
      padding: var(--space-xs) var(--space-md);
    }

    .attempt-button {
      min-height: 160px;
    }
  }

  /* A wide screen: figure on one side, everything to read and touch on the other. */
  @media (min-width: 768px) and (orientation: landscape) {
    .trial {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      align-items: start;
    }

    .stimulus {
      --figure-max-height: 62dvh;
    }

    /* Nothing beside them while the options are the figures. */
    .controls:only-child {
      grid-column: 1 / -1;
    }
  }
</style>
