<script lang="ts">
  // "Clasificar por categorías": a word and its photo, and the bins of the
  // session to file it into. A bin the word could be said to belong to is a
  // right answer (see exercises/category-sorting.ts). Runs on the shared choice
  // trial (exercises/choice.ts, choice-run.svelte.ts).
  import { t } from '$lib/i18n';
  import type { Word, Language, ExerciseType, Category } from '$lib/types';
  import { sortingRounds } from '$lib/exercises/category-sorting';
  import { createChoiceSession, type ChoiceRound } from '$lib/exercises/choice-run.svelte';
  import { resolveImageUrl } from '$lib/utils/paths';
  import { longestWord } from '$lib/utils/longest-word';
  import Button from '$lib/components/ui/Button.svelte';
  import { ExerciseShell, SpeakButton } from './shared';
  import './shared/exercise-common.css';

  type Props = {
    words: Word[];
    allWords?: Word[];
    language?: Language;
    speechRate?: number;
    ttsVoiceUri?: string | null;
    speakButtonsEnabled?: boolean;
    oncomplete?: (results: {
      score: number;
      total: number;
      details: Array<{ word: Word; correct: boolean }>;
    }) => void;
  };

  let {
    words,
    language = 'es' as Language,
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
  }: Props = $props();

  const EXERCISE_TYPE = 'category-sorting' as ExerciseType;

  function translateCategory(category: Category): string {
    const key = `categories.${category}`;
    const translated = $t(key);
    return translated === key ? category : translated;
  }

  // The bins are the session's categories, the same in every round.
  const rounds: ChoiceRound<Category, Word>[] = sortingRounds(words).map((round) => ({
    item: round.word,
    options: round.bins,
    answers: round.answers,
    response: (index) => round.bins[index],
    opening: round.word.word,
    said: round.word.word,
  }));
  const run = createChoiceSession({
    exerciseType: EXERCISE_TYPE,
    rounds,
    language,
    speechRate,
    ttsVoiceUri,
    speakButtonsEnabled,
    oncomplete,
  });

  let word = $derived(run.round?.item as Word | undefined);
  let nextEl = $state<HTMLElement>();
  $effect(() => {
    if (run.revealed) nextEl?.scrollIntoView({ block: 'nearest' });
  });
  let answerLabels = $derived(
    run.trial && run.round
      ? run.trial.setup.answers.map((i) => translateCategory(run.round!.options[i])).join(', ')
      : ''
  );
  let announcement = $derived.by(() => {
    if (!run.round || !run.trial || !word) return '';
    if (run.revealed) return `${word.word}: ${answerLabels}`;
    if (run.answerShown) return `${$t('exercises.choice.tap_answer')}: ${answerLabels}`;
    return `${$t('exercises.category_sorting.prompt')}: ${word.word}`;
  });

  // Category colors for visual distinction: never green, which is the answer's.
  const categoryColors = [
    { bg: '#dbeafe', border: '#3b82f6', text: '#1d4ed8' },
    { bg: '#ede9fe', border: '#8b5cf6', text: '#5b21b6' },
    { bg: '#fef3c7', border: '#f59e0b', text: '#92400e' },
    { bg: '#fce7f3', border: '#ec4899', text: '#9d174d' },
  ];

  function getCategoryStyle(index: number): string {
    const c = categoryColors[index % categoryColors.length];
    return `background:${c.bg};border-color:${c.border};color:${c.text};`;
  }
</script>

{#if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if rounds.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('exercises.category_sorting.need_more_categories')}</p>
  </div>
{:else if run.trial && run.round && word}
  <ExerciseShell
    current={run.index}
    total={run.total}
    ariaLabel={$t('exercises.category_sorting.name') + ': ' + word.word}
    keyboardNavParams={run.keyboard}
    tabletColumns="260px 1fr"
  >
    <p class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>

    <!-- The word being sorted: photo, word, listen -->
    <div class="stimulus">
      <div class="item-card">
        <div class="item-image-wrapper">
          <img
            src={resolveImageUrl(word.image_url)}
            alt={$t('a11y.exercise_image')}
            class="item-image"
            onerror={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
          <div class="item-letter-fallback">
            <span>{word.word[0].toUpperCase()}</span>
          </div>
        </div>
      </div>
      <div class="word-row">
        <span class="word-label fitted" style:--longest-word={longestWord(word.word)}>{word.word}</span>
        <SpeakButton isSpeaking={run.isSpeaking} onclick={() => run.listen(word.word)} />
      </div>
    </div>

    <!-- The bins -->
    <div class="answer-area">
      <div class="prompt-row">
        <p class="prompt">{$t('exercises.category_sorting.prompt')}</p>
        <SpeakButton
          isSpeaking={run.isSpeaking}
          onclick={() => run.listen($t('exercises.category_sorting.prompt'))}
        />
      </div>
      <p class="lead" class:waiting={!run.answerShown || run.revealed}>{$t('exercises.choice.tap_answer')}</p>
      <div class="category-buttons">
        {#each run.round.options as category, i (category)}
          {@const card = run.cards[i]}
          <div
            class="category-card"
            style={getCategoryStyle(i)}
            class:crossed={card === 'crossed'}
            class:answer={card === 'answer'}
            class:correct-btn={card === 'correct'}
          >
            <button
              type="button"
              class="category-btn"
              style={getCategoryStyle(i)}
              onclick={() => run.tap(i)}
              disabled={card === 'crossed' || run.revealed}
              aria-label={translateCategory(category)}
            >
              <span class="btn-text">{translateCategory(category)}</span>
            </button>
            {#if speakButtonsEnabled}
              <SpeakButton
                size="inline"
                disabled={run.isSpeaking || card === 'crossed'}
                isSpeaking={run.isSpeaking}
                onclick={() => run.listen(translateCategory(category))}
              />
            {/if}
          </div>
        {/each}
      </div>
      {#if run.revealed}
        <div bind:this={nextEl}>
          <Button size="xl" fullWidth onclick={run.tapNext}>{$t('common.next')}</Button>
        </div>
      {/if}
    </div>
  </ExerciseShell>
{/if}

<style>
  .fitted {
    font-size: var(--size);
    font-size: min(var(--size), (100cqi - var(--beside, calc(56px + var(--space-sm)))) / (0.7 * var(--longest-word)));
  }

  .stimulus {
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-xs);
    width: 100%;
  }

  .item-card {
    width: 100%;
    max-width: 170px;
    aspect-ratio: 1;
    border-radius: var(--radius-lg, 16px);
    background: var(--surface, #f9fafb);
    box-shadow: var(--shadow-md, 0 4px 6px -1px rgba(0, 0, 0, 0.1));
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  .item-image-wrapper {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  .item-image {
    width: 100%;
    height: 100%;
    object-fit: contain;
    padding: var(--space-md, 16px);
    position: relative;
    z-index: 1;
  }

  .item-letter-fallback {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, var(--primary-light, #93c5fd), var(--primary, #3b82f6));
    z-index: 0;
  }

  .item-letter-fallback span {
    font-size: 72px;
    font-weight: 800;
    color: #fff;
  }

  .word-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
    width: 100%;
  }

  .word-label {
    --size: var(--font-size-2xl);
    font-size: min(var(--size), 100cqi / (0.7 * var(--longest-word)));
    font-weight: 800;
    color: var(--text);
    text-align: center;
    line-height: 1.2;
  }

  .answer-area {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
  }

  .prompt-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
  }

  .prompt {
    margin: 0;
    text-align: center;
    font-size: var(--font-size-lg);
    font-weight: 700;
    color: var(--text);
    line-height: 1.3;
  }

  /* Says what to do once a mistake has shown the answer; its room is kept when hidden. */
  .lead {
    margin: 0;
    text-align: center;
    font-size: var(--font-size-base);
    font-weight: 600;
    color: var(--text-dim);
    min-height: 1.4em;
  }

  .waiting {
    visibility: hidden;
  }

  .category-buttons {
    display: flex;
    gap: var(--space-sm, 8px);
    width: 100%;
    flex-wrap: wrap;
    justify-content: center;
  }

  .category-card {
    flex: 1;
    min-width: 8rem;
    display: flex;
    align-items: stretch;
    gap: var(--space-xs, 4px);
    padding: var(--space-xs, 4px);
    border: 3px solid;
    border-radius: var(--radius-lg, 16px);
    transition:
      filter var(--transition-fast, 0.15s),
      box-shadow var(--transition-fast, 0.15s),
      transform var(--transition-fast, 0.15s);
  }

  .category-btn {
    flex: 1;
    min-height: 56px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-sm, 8px);
    border: none;
    border-radius: var(--radius-md, 12px);
    cursor: pointer;
    font-family: var(--font-family, sans-serif);
    font-size: var(--font-size-lg, 20px);
    font-weight: 700;
    touch-action: manipulation;
    user-select: none;
    line-height: 1.2;
    text-align: center;
  }

  .category-card:has(.category-btn:hover:not(:disabled)) {
    filter: brightness(1.05);
    box-shadow: var(--shadow-md, 0 4px 6px -1px rgba(0, 0, 0, 0.1));
  }

  .category-card:has(.category-btn:active:not(:disabled)) {
    transform: scale(0.97);
  }

  .category-card.crossed {
    border-style: dashed !important;
    opacity: 0.55;
    filter: grayscale(0.7);
  }

  .category-card.crossed .category-btn {
    cursor: default;
  }

  .category-card.crossed .btn-text {
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }

  .category-card.crossed :global(.speak-btn) {
    visibility: hidden;
  }

  /* The right answer, marked while it still has to be tapped. */
  .category-card.answer {
    box-shadow: 0 0 0 4px var(--success, #22c55e);
  }

  /* Green once a tap on it has filed the word. */
  .category-card.correct-btn {
    border-color: var(--success, #22c55e) !important;
    background: var(--success, #22c55e) !important;
    animation: correctPulse 0.6s ease;
  }

  .category-card.correct-btn .category-btn {
    background: var(--success, #22c55e) !important;
    color: #fff !important;
    cursor: default;
  }

  .category-card.correct-btn :global(.speak-btn) {
    color: #fff;
  }

  .category-btn:focus-visible {
    outline: 3px solid var(--primary-light, #93c5fd);
    outline-offset: 2px;
  }

  @keyframes correctPulse {
    0% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.05);
    }
    100% {
      transform: scale(1);
    }
  }

  /* Tablet: the word on the left, the bins on the right (grid provided by ExerciseShell) */
  @media (min-width: 768px) {
    .stimulus {
      grid-column: 1;
      align-self: start;
    }

    .answer-area {
      grid-column: 2;
      gap: var(--space-sm);
    }

    .category-buttons {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm, 8px);
    }

    .word-label {
      --size: var(--font-size-3xl);
    }
  }
</style>
