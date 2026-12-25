<script lang="ts">
  // "El intruso": four pictures with their words, three of one category and one
  // that cannot belong to it. Once answered, the round says which category the
  // other three share (see exercises/odd-one-out.ts). Runs on the shared choice
  // trial (exercises/choice.ts, choice-run.svelte.ts).
  import { t } from '$lib/i18n';
  import type { Word, Language, ExerciseType, Category } from '$lib/types';
  import { oddRounds } from '$lib/exercises/odd-one-out';
  import { createChoiceSession, type ChoiceRound } from '$lib/exercises/choice-run.svelte';
  import { resolveImageUrl } from '$lib/utils/paths';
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
    allWords = [],
    language = 'es' as Language,
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
  }: Props = $props();

  const EXERCISE_TYPE = 'odd-one-out' as ExerciseType;

  // Session words are a subset of allWords (same table): dedupe before grouping.
  const pool = [...new Map([...words, ...allWords].map((w) => [w.id, w])).values()];
  const odd = oddRounds(words, pool);
  const categoryOf = new Map(odd.map((round) => [round.intruder.id, round.category]));

  const rounds: ChoiceRound<Word, Word>[] = odd.map((round) => ({
    item: round.intruder,
    options: round.cards,
    answers: [round.intruderIndex],
    response: (index) => round.cards[index].word,
    opening: $t('exercises.odd_one_out.prompt'),
    said: round.intruder.word,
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

  /** The three others' shared category, and the sentence that says so. */
  function explainedOf(round: ChoiceRound<Word, Word>): string {
    const category = categoryOf.get(round.item.id) as Category;
    return $t('exercises.odd_one_out.explained', {
      word: round.item.word,
      category: $t(`categories.${category}`),
    });
  }

  let explained = $derived(run.round ? explainedOf(run.round) : '');
  let tailEl = $state<HTMLElement>();
  let nextEl = $state<HTMLElement>();
  $effect(() => {
    if (run.answerShown) tailEl?.scrollIntoView({ block: 'nearest' });
  });
  $effect(() => {
    if (run.revealed) nextEl?.scrollIntoView({ block: 'nearest' });
  });
  let announcement = $derived.by(() => {
    if (!run.round || !run.trial) return '';
    if (run.revealed) return run.round.item.word;
    if (run.answerShown) return `${$t('exercises.choice.tap_answer')}. ${explained}`;
    return $t('exercises.odd_one_out.prompt');
  });
</script>

{#if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if rounds.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('exercises.odd_one_out.need_more_words')}</p>
  </div>
{:else if run.trial && run.round}
  <ExerciseShell
    current={run.index}
    total={run.total}
    ariaLabel={$t('exercises.odd_one_out.name')}
    keyboardNavParams={run.keyboard}
  >
    <p class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>

    <!-- Prompt -->
    <div class="prompt-row">
      <p class="prompt">{$t('exercises.odd_one_out.prompt')}</p>
      <SpeakButton isSpeaking={run.isSpeaking} onclick={() => run.listen($t('exercises.odd_one_out.prompt'))} />
    </div>

    <!-- 2×2 grid of image cards -->
    <div class="card-grid">
      {#each run.round.options as card, i (card.id)}
        {@const state = run.cards[i]}
        <div class="image-card" class:crossed={state === 'crossed'} class:answer={state === 'answer'} class:correct={state === 'correct'}>
          <button
            type="button"
            class="card-button"
            onclick={() => run.tap(i)}
            disabled={state === 'crossed' || run.revealed}
            aria-label={card.word}
          >
            <div class="card-image-wrapper">
              <img
                src={resolveImageUrl(card.image_url)}
                alt={card.word}
                class="card-image"
                onerror={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
              <div class="card-letter-fallback">
                <span>{card.word[0]?.toUpperCase() ?? '?'}</span>
              </div>
              {#if state === 'crossed'}
                <svg class="card-cross" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              {/if}
            </div>
          </button>
          <div class="card-foot">
            <span class="card-label">{card.word}</span>
            {#if speakButtonsEnabled}
              <SpeakButton
                size="inline"
                disabled={run.isSpeaking || state === 'crossed'}
                isSpeaking={run.isSpeaking}
                onclick={() => run.listen(card.word)}
              />
            {/if}
          </div>
        </div>
      {/each}
    </div>

    <!-- Why, once the answer is out: below the cards, so that they never move -->
    {#if run.answerShown}
      <div class="explained-panel" class:revealed={run.revealed} bind:this={tailEl}>
        <p class="explained-text">
          <span class="lead" class:waiting={run.revealed}>{$t('exercises.choice.tap_answer')}</span>
          <span class="explained">{explained}</span>
        </p>
        <SpeakButton isSpeaking={run.isSpeaking} onclick={() => run.listen(explained)} />
      </div>
    {/if}

    {#if run.revealed}
      <div class="next-slot" bind:this={nextEl}>
        <Button size="xl" fullWidth onclick={run.tapNext}>{$t('common.next')}</Button>
      </div>
    {/if}
  </ExerciseShell>
{/if}

<style>
  .prompt-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
  }

  .prompt {
    font-size: var(--font-size-xl, 24px);
    font-weight: 700;
    color: var(--text, #1f2937);
    text-align: center;
    margin: 0;
  }

  .explained-panel {
    width: 100%;
    max-width: 500px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
    padding: var(--space-sm) var(--space-md);
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: var(--radius-lg);
    text-align: center;
  }

  .explained-panel.revealed {
    border-color: var(--success);
  }

  .explained-text {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    line-height: 1.3;
  }

  .lead {
    font-size: var(--font-size-base);
    font-weight: 600;
    color: var(--text-dim);
  }

  .explained {
    font-size: var(--font-size-lg);
    font-weight: 700;
    color: var(--text);
  }

  .waiting {
    visibility: hidden;
  }

  .next-slot {
    width: 100%;
  }

  /* The picture takes the whole width of the card; the word and its listen
     button share the line below it. */
  .image-card {
    flex-direction: column;
    align-items: stretch;
  }

  .card-button {
    min-width: 0;
  }

  .card-foot {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: 44px;
  }

  .card-label {
    min-width: 0;
  }

  .card-grid {
    max-width: 500px;
  }

  @media (min-width: 768px) {
    .card-grid {
      max-width: 600px;
    }

    .explained-panel {
      max-width: 600px;
    }
  }
</style>
