<script module lang="ts">
  import type { GeoMapData } from '$lib/types/geo-types';

  export interface GeoMapExerciseConfig {
    exerciseType: 'world-map' | 'spain-map';
    /** Accent CSS var for the map highlight + identity. */
    accent: string;
    /** Neutral, answer-free label for the map figure. */
    figureLabelKey: string;
    /** Lazy path-module import — keeps the geo data out of the main bundle. */
    loadMap: () => Promise<GeoMapData>;
  }
</script>

<script lang="ts">
  // Shared engine of the two map-naming exercises (world-map / spain-map).
  // The thin WorldMapExercise / SpainMapExercise wrappers pass a config:
  // exercise identity, accent colour, and a lazy loader for the generated
  // path module — the heavy path data is dynamically imported from HERE so
  // the main bundle never pays for it.
  //
  // Question flow: the highlight->name pattern. A region is highlighted on
  // the map; the answer is its (or its capital's) localized name among 4
  // same-kind options (see buildGeoOptions in geo-session.ts). A wrong
  // answer reveals the correct name while the highlight stays visible.
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import type { ExerciseType, Language, Word } from '$lib/types';
  import { getGeoEntity, geoName } from '$lib/data/geo/geo-data';
  import {
    getGeoBank,
    buildGeoOptions,
    geoQuestionKey,
    highlightRegionIds,
  } from '$lib/data/geo/geo-session';
  import { useTts, speechLangFor } from '$lib/utils/tts.svelte';
  import { recordTrial } from '$lib/utils/record-trial';
  import { createCancellableTimer } from '$lib/utils/timer';
  import { playFeedback } from '$lib/utils/feedback';
  import ExerciseShell from './ExerciseShell.svelte';
  import OptionGrid from './OptionGrid.svelte';
  import FeedbackBanner, { FEEDBACK_TIMINGS } from './FeedbackBanner.svelte';
  import SpeakButton from './SpeakButton.svelte';
  import MapFigure from './MapFigure.svelte';
  import './exercise-common.css';
  import type { KeyboardNavParams } from '$lib/utils/keyboard-nav';

  type Props = {
    config: GeoMapExerciseConfig;
    words: Word[];
    language?: Language;
    speechRate?: number;
    ttsVoiceUri?: string | null;
    speakButtonsEnabled?: boolean;
    oncomplete?: (results: {
      score: number;
      total: number;
      details: Array<{ word: Word; correct: boolean }>;
    }) => void;
    onrestart?: () => void;
  };

  let {
    config,
    words,
    language = 'es' as Language,
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
    onrestart,
  }: Props = $props();

  const EXERCISE_TYPE = config.exerciseType as ExerciseType;
  const bank = getGeoBank(config.exerciseType);

  // --- State ---
  let currentIndex = $state(0);
  let selectedIndex = $state<number | null>(null);
  let feedbackState = $state<'none' | 'correct' | 'incorrect'>('none');
  let options = $state<string[]>([]);
  let results = $state<Array<{ word: Word; correct: boolean }>>([]);
  let score = $derived(results.filter((r) => r.correct).length);
  let startTime = $state(Date.now());
  let map = $state<GeoMapData | null>(null);
  let mapLoading = $state(true);

  // --- TTS ---
  const tts = useTts();
  let speechLang = $derived(speechLangFor(language));
  onMount(() => {
    tts.init();
    // Heavy path data arrives as a lazy chunk; the exercise is fully usable
    // the moment it lands (questions can render against the placeholder).
    config
      .loadMap()
      .then((m) => {
        map = m;
      })
      .catch((e) => console.warn('Failed to load map paths:', e))
      .finally(() => (mapLoading = false));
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
  let entity = $derived(currentWord ? getGeoEntity(currentWord.id) : undefined);
  let isFinished = $derived(currentIndex >= words.length);

  let answerName = $derived(entity ? geoName(entity, language) : '');
  let validAnswers = $derived.by(() => {
    if (!entity) return [] as string[];
    return (entity.capitals ?? [answerName]).map((c) => c.toLowerCase());
  });

  let prompt = $derived.by(() => {
    if (!entity) return '';
    const { key, params } = geoQuestionKey(entity, language);
    return params ? $t(key, params) : $t(key);
  });

  let highlight = $derived(
    entity && map ? highlightRegionIds(entity, map) : []
  );

  // Reset per-word state when the question changes.
  $effect(() => {
    if (!entity) return;
    advanceTimer.clear();
    selectedIndex = null;
    feedbackState = 'none';
    startTime = Date.now();
    options = buildGeoOptions(entity, bank, language);
  });

  let correctIndex = $derived(
    options.findIndex((o) => validAnswers.includes(o.toLowerCase()))
  );

  // Pending feedback→advance timer (reveal mode: one tap per question).
  const advanceTimer = createCancellableTimer();

  function handleSelect(index: number) {
    if (feedbackState !== 'none' || !currentWord) return;
    selectedIndex = index;

    const isCorrect = validAnswers.includes(options[index]?.toLowerCase() ?? '');
    const word = currentWord;

    feedbackState = isCorrect ? 'correct' : 'incorrect';
    playFeedback(isCorrect);

    results.push({ word, correct: isCorrect });
    recordTrial({
      wordId: word.id,
      exerciseType: EXERCISE_TYPE,
      language,
      correct: isCorrect,
      response: options[index] ?? '',
      responseTimeMs: Date.now() - startTime,
    });

    advanceTimer.schedule(
      nextWord,
      isCorrect ? FEEDBACK_TIMINGS.correctAdvance : FEEDBACK_TIMINGS.incorrectRevealAdvance
    );
  }

  function skipWord() {
    if (!currentWord || feedbackState !== 'none') return;
    const word = currentWord;
    results.push({ word, correct: false });
    recordTrial({
      wordId: word.id,
      exerciseType: EXERCISE_TYPE,
      language,
      correct: false,
      response: '',
      responseTimeMs: Date.now() - startTime,
    });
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
    optionCount: Math.min(options.length, 4),
    onSelectOption: (index) => handleSelect(index),
    onConfirm: () => {
      if (feedbackState !== 'none') nextWord();
    },
    onSkip: skipWord,
    isActive: !isFinished && !!entity,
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
      {#if feedbackState === 'correct'}
        <FeedbackBanner
          state="correct"
          text={$t('feedback.the_answer_was', { answer: answerName })}
          speakEnabled={speakButtonsEnabled}
          isSpeaking={tts.isSpeaking}
          onSpeak={() => speak(answerName)}
        />
      {:else if feedbackState === 'incorrect'}
        <FeedbackBanner
          state="incorrect"
          text={$t('feedback.the_answer_was', { answer: answerName })}
          speakEnabled={speakButtonsEnabled}
          isSpeaking={tts.isSpeaking}
          onSpeak={() => speak(answerName)}
        />
      {/if}
    </div>

    <!-- Map + options -->
    <div class="map-slot">
      <MapFigure
        {map}
        {highlight}
        figureLabel={$t(config.figureLabelKey)}
        accent={config.accent}
        loading={mapLoading}
      />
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
      class="skip-button"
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

  .skip-button {
    min-height: 56px;
    padding: var(--space-sm, 8px) var(--space-md, 16px);
    font-size: var(--font-size-md, 16px);
    font-weight: 600;
    font-family: var(--font-family, sans-serif);
    background: transparent;
    color: var(--text-muted, #6b7280);
    border: 2px solid var(--border, #e5e7eb);
    border-radius: var(--radius-md, 12px);
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
  }

  .skip-button:hover:not(:disabled) {
    background: var(--surface-2, #f3f4f6);
  }

  .skip-button:focus-visible {
    outline: 3px solid var(--primary-light, #93c5fd);
    outline-offset: 2px;
  }

  /* Tablet (grid provided by ExerciseShell): map left, options right. */
  @media (min-width: 768px) {
    .prompt-area,
    .feedback-slot,
    .skip-button {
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
