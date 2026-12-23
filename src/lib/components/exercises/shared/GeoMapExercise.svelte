<script module lang="ts">
  import type { Language, Word } from '$lib/types';
  import type { FigureData } from '$lib/types/figure-types';
  import type { MapExerciseType } from '$lib/data/geo/geo-data';

  export interface GeoMapExerciseConfig {
    exerciseType: MapExerciseType;
    /** Lazy path-module import — keeps the geo data out of the main bundle. */
    loadMap: () => Promise<FigureData>;
  }

  /** The props every map wrapper forwards verbatim — declared once here. */
  export interface GeoMapExerciseProps {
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
  import { getGeoEntity, geoName } from '$lib/data/geo/geo-data';
  import { getExerciseMeta } from '$lib/exercises/registry';
  import {
    getGeoBank,
    buildGeoOptions,
    geoQuestionKey,
    highlightRegionIds,
    acceptedAnswers,
  } from '$lib/data/geo/geo-session';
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
    language = 'es' as Language,
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
    onrestart,
  }: GeoMapExerciseProps & { config: GeoMapExerciseConfig } = $props();

  const EXERCISE_TYPE = config.exerciseType;
  const bank = getGeoBank(config.exerciseType);
  // Identity (accent colour, figure-label key) comes from the registry — the
  // single source of truth everywhere else in the app.
  const meta = getExerciseMeta(config.exerciseType)!;
  const accent = meta.color;
  const figureLabelKey = `exercises.${meta.i18nKey}.figure_label`;

  // --- State ---
  let currentIndex = $state(0);
  let selectedIndex = $state<number | null>(null);
  let feedbackState = $state<'none' | 'correct' | 'incorrect'>('none');
  let results = $state<Array<{ word: Word; correct: boolean }>>([]);
  let score = $derived(results.filter((r) => r.correct).length);
  let startTime = $state(Date.now());
  let map = $state<FigureData | null>(null);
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
  let validAnswers = $derived(entity ? acceptedAnswers(entity, language) : []);

  let prompt = $derived.by(() => {
    if (!entity) return '';
    const { key, params } = geoQuestionKey(entity, language);
    return params ? $t(key, params) : $t(key);
  });

  let highlight = $derived(
    entity && map ? highlightRegionIds(entity, map) : []
  );

  // Options are a pure function of the current entity — derive, don't store.
  let options = $derived(entity ? buildGeoOptions(entity, bank, language) : []);

  // Reset per-question state when the question changes. Keyed on the index,
  // not entity identity: a repeated entity (retry lists can theoretically
  // carry one) must still get a fresh round.
  $effect(() => {
    void currentIndex;
    if (!entity) return;
    advanceTimer.clear();
    selectedIndex = null;
    feedbackState = 'none';
    startTime = Date.now();
  });

  let correctIndex = $derived(
    options.findIndex((o) => validAnswers.includes(o.toLowerCase()))
  );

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

    const isCorrect = validAnswers.includes(options[index]?.toLowerCase() ?? '');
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
      <Figure figure={map} {highlight} figureLabel={$t(figureLabelKey)} {accent} loading={mapLoading} />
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
