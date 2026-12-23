<script module lang="ts">
  import type { Item, Language } from '$lib/types';
  import type { FigureSource } from '$lib/exercises/sources/figures';
  import type { MapExerciseType } from '$lib/data/geo/geo-data';

  export interface GeoMapExerciseConfig {
    exerciseType: MapExerciseType;
  }

  /** The props every map wrapper forwards verbatim — declared once here. */
  export interface GeoMapExerciseProps {
    words: Item[];
    source: FigureSource;
    /** Difficulty level (1–5): how close the wrong options are. */
    level: number;
    language?: Language;
    speechRate?: number;
    ttsVoiceUri?: string | null;
    speakButtonsEnabled?: boolean;
    oncomplete?: (results: {
      score: number;
      total: number;
      details: Array<{ word: Item; correct: boolean }>;
    }) => void;
    onrestart?: () => void;
  }
</script>

<script lang="ts">
  // Shared engine of the two map-naming exercises (world-map / spain-map).
  // The thin WorldMapExercise / SpainMapExercise wrappers pass the exercise
  // identity; the figure and what to highlight come from the item source.
  //
  // Question flow: the highlight->name pattern. A region is highlighted on
  // the map; the answer is its (or its capital's) localized name among
  // same-kind options (see buildFoils in engine/foils.ts). A wrong
  // answer reveals the correct name while the highlight stays visible.
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { getExerciseMeta } from '$lib/exercises/registry';
  import { buildFoils } from '$lib/engine/foils';
  import { shuffleArray } from '$lib/utils/shuffle';
  import { useTts, speechLangFor } from '$lib/utils/tts.svelte';
  import { recordTrial } from '$lib/utils/record-trial';
  import { createCancellableTimer } from '$lib/utils/timer';
  import { playFeedback } from '$lib/utils/feedback';
  import ExerciseShell from './ExerciseShell.svelte';
  import OptionGrid from './OptionGrid.svelte';
  import FeedbackBanner, { FEEDBACK_TIMINGS } from './FeedbackBanner.svelte';
  import SpeakButton from './SpeakButton.svelte';
  import Figure from './Figure.svelte';
  import './exercise-common.css';
  import type { KeyboardNavParams } from '$lib/utils/keyboard-nav';

  let {
    config,
    words,
    source,
    level,
    language = 'es' as Language,
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
    onrestart,
  }: GeoMapExerciseProps & { config: GeoMapExerciseConfig } = $props();

  const EXERCISE_TYPE = config.exerciseType;
  // Identity (accent colour, figure-label key) comes from the registry — the
  // single source of truth everywhere else in the app.
  const meta = getExerciseMeta(config.exerciseType)!;
  const accent = meta.color;
  const figureLabelKey = `exercises.${meta.i18nKey}.figure_label`;

  // --- State ---
  let currentIndex = $state(0);
  let selectedIndex = $state<number | null>(null);
  let feedbackState = $state<'none' | 'correct' | 'incorrect'>('none');
  let results = $state<Array<{ word: Item; correct: boolean }>>([]);
  let score = $derived(results.filter((r) => r.correct).length);
  let startTime = $state(Date.now());

  // --- TTS ---
  const tts = useTts();
  let speechLang = $derived(speechLangFor(language));
  onMount(() => {
    tts.init();
    return () => {
      tts.destroy();
      advanceTimer.clear();
    };
  });
  $effect(() => tts.setRate(speechRate));
  $effect(() => tts.setVoiceUri(ttsVoiceUri));

  function speak(text?: string) {
    tts.speak(text ?? currentWord?.word, speechLang);
  }

  let currentWord = $derived(words[currentIndex]);
  let isFinished = $derived(currentIndex >= words.length);
  let answerName = $derived(currentWord?.word ?? '');
  let content = $derived(currentWord && source.content(currentWord, 'name'));
  let prompt = $derived(content ? $t(content.prompt.key, content.prompt.params) : '');
  let highlight = $derived(content?.stimulus.kind === 'figure' ? content.stimulus.regions : []);

  // Options are a pure function of the current item — derive, don't store.
  let optionItems = $derived(
    currentWord ? shuffleArray([currentWord, ...buildFoils(currentWord, source, level, 'name')]) : []
  );
  let options = $derived(optionItems.map((item) => item.word));

  // Reset per-question state when the question changes.
  $effect(() => {
    if (!currentWord) return;
    advanceTimer.clear();
    selectedIndex = null;
    feedbackState = 'none';
    startTime = Date.now();
  });

  let correctIndex = $derived(optionItems.findIndex((item) => item.id === currentWord?.id));

  // Pending feedback→advance timer (reveal mode: one tap per question).
  const advanceTimer = createCancellableTimer();

  /** Every answer or skip goes through the single recording path. */
  function finishTrial(correct: boolean, response: string) {
    if (!currentWord) return;
    results.push({ word: currentWord, correct });
    recordTrial({
      itemId: currentWord.id,
      exerciseType: EXERCISE_TYPE,
      language,
      response,
      evidence: { kind: 'legacy', correct, responseMs: Date.now() - startTime },
    });
  }

  function handleSelect(index: number) {
    if (feedbackState !== 'none' || !currentWord) return;
    selectedIndex = index;

    const isCorrect = index === correctIndex;
    feedbackState = isCorrect ? 'correct' : 'incorrect';
    playFeedback(isCorrect);

    finishTrial(isCorrect, options[index] ?? '');
    advanceTimer.schedule(
      nextWord,
      isCorrect ? FEEDBACK_TIMINGS.correctAdvance : FEEDBACK_TIMINGS.incorrectRevealAdvance
    );
  }

  function skipWord() {
    if (!currentWord || feedbackState !== 'none') return;
    finishTrial(false, '');
    nextWord();
  }

  function nextWord() {
    advanceTimer.clear();
    currentIndex++;
    if (currentIndex >= words.length) {
      oncomplete?.({ score, total: words.length, details: results });
    }
  }

  let keyboardNavParams = $derived<KeyboardNavParams>({
    getFeedbackState: () => feedbackState,
    optionCount: options.length,
    onSelectOption: handleSelect,
    onConfirm: () => {
      if (feedbackState !== 'none') nextWord();
    },
    onSkip: skipWord,
    isActive: !isFinished,
  });
</script>

{#if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if !isFinished && currentWord}
  <ExerciseShell
    current={currentIndex}
    total={words.length}
    ariaLabel={prompt}
    {keyboardNavParams}
    tabletColumns="1fr 1fr"
    active={!isFinished}
  >
    <!-- Prompt -->
    <div class="prompt-area">
      <p class="prompt-text">{prompt}</p>
      {#if speakButtonsEnabled}
        <SpeakButton isSpeaking={tts.isSpeaking} onclick={() => speak(prompt)} />
      {/if}
    </div>

    <!-- Feedback -->
    <div class="feedback-slot">
      {#if feedbackState !== 'none'}
        <FeedbackBanner
          state={feedbackState}
          text={$t('feedback.the_answer_was', { answer: answerName })}
          speakEnabled={speakButtonsEnabled}
          isSpeaking={tts.isSpeaking}
          onSpeak={() => speak(answerName)}
        />
      {/if}
    </div>

    <!-- Map + options -->
    <div class="map-slot">
      <Figure figure={source.figure} {highlight} figureLabel={$t(figureLabelKey)} {accent} />
    </div>

    <div class="options-slot">
      <OptionGrid
        {options}
        {feedbackState}
        {selectedIndex}
        {correctIndex}
        disabled={feedbackState !== 'none'}
        speakEnabled={speakButtonsEnabled}
        isSpeaking={tts.isSpeaking}
        onselect={handleSelect}
        onspeak={speak}
      />
    </div>

    <!-- Skip -->
    <button
      type="button"
      class="exercise-skip-button"
      onclick={skipWord}
      disabled={feedbackState !== 'none'}
      aria-label={$t('common.skip')}
    >
      ⏭️ {$t('common.skip')}
    </button>
  </ExerciseShell>
{/if}

<style>
  .prompt-area {
    width: 100%;
    padding: var(--space-md, 16px);
    background: var(--surface, #f9fafb);
    border-radius: var(--radius-lg, 16px);
    border: 2px solid var(--border, #e5e7eb);
    text-align: center;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-sm, 8px);
  }

  .prompt-text {
    font-size: var(--font-size-xl, 24px);
    font-weight: 800;
    color: var(--text, #1f2937);
    margin: 0;
    line-height: 1.4;
  }

  /* Tablet (grid provided by ExerciseShell): map left, options right. */
  @media (min-width: 768px) {
    .prompt-area,
    .feedback-slot,
    .exercise-skip-button {
      grid-column: 1 / -1;
    }

    .map-slot {
      grid-column: 1;
    }

    .options-slot {
      grid-column: 2;
    }
  }
</style>
