<script lang="ts">
  // "Verdadero o falso": a statement about a word — its category, where it is
  // found, what it is for — written and read aloud, to judge Sí or No. Half are
  // true (see exercises/yes-no.ts). Runs on the shared choice trial
  // (exercises/choice.ts, choice-run.svelte.ts).
  import { t } from '$lib/i18n';
  import type { Word, Language, ExerciseType } from '$lib/types';
  import { yesNoRounds, type Translate } from '$lib/exercises/yes-no';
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

  const EXERCISE_TYPE = 'yes-no' as ExerciseType;

  const translate: Translate = (key, params) => $t(key, params);
  const generated = yesNoRounds(words, allWords, translate);
  // Each round's statement and its truth, looked up by the word on show.
  const byItem = new Map(generated.map((round) => [round.word.id, round]));
  const rounds: ChoiceRound<string, Word>[] = generated.map((round) => {
    const options = [$t('exercises.yes_no.yes'), $t('exercises.yes_no.no')];
    return {
      item: round.word,
      options,
      answers: [round.isTrue ? 0 : 1],
      response: (index) => options[index],
      opening: round.statement,
      said: round.correction,
    };
  });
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
  let round = $derived(word ? byItem.get(word.id) : undefined);
  let nextEl = $state<HTMLElement>();
  $effect(() => {
    if (run.revealed) nextEl?.scrollIntoView({ block: 'nearest' });
  });
  let imageError = $state(false);
  $effect(() => {
    // Reset the image fallback of the round before when the next one comes up.
    word?.id;
    imageError = false;
  });

  let announcement = $derived.by(() => {
    if (!round || !run.trial) return '';
    if (run.revealed) return `${round.word.word}. ${round.correction}`;
    if (run.answerShown) return `${$t('exercises.choice.tap_answer')}. ${round.correction}`;
    return `${$t('exercises.yes_no.prompt')} ${round.statement}`;
  });
</script>

{#if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if run.trial && run.round && round}
  {@const state = run.trial}
  <ExerciseShell
    current={run.index}
    total={run.total}
    ariaLabel={$t('exercises.yes_no.name')}
    keyboardNavParams={run.keyboard}
  >
    <p class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>

    <!-- Stimulus: the photo and the word it shows -->
    <div class="stimulus-area">
      <div
        class="exercise-image-area"
        class:correct-flash={run.revealed}
        class:shake={run.answerShown && !run.revealed}
      >
        {#if !imageError}
          <img
            src={resolveImageUrl(round.word.image_url)}
            alt={round.word.word}
            class="stimulus-image"
            onerror={() => { imageError = true; }}
          />
        {:else}
          <div class="image-fallback">
            <span class="fallback-letter">{round.word.word[0]?.toUpperCase() ?? '?'}</span>
            <span class="fallback-hint" aria-hidden="true">📷</span>
          </div>
        {/if}
      </div>
      <div class="word-label-row">
        <span class="word-label">{round.word.word}</span>
        <SpeakButton size="inline" isSpeaking={run.isSpeaking} onclick={() => run.listen(round.word.word)} />
      </div>
    </div>

    <!-- The statement, written and read aloud; once the answer is out, the truth
         in its place (the same box, so nothing moves). -->
    <div class="statement-card" class:true={round.isTrue && run.answerShown} class:false={!round.isTrue && run.answerShown}>
      <div class="statement-head">
        <p class="statement-prompt">{$t('exercises.yes_no.prompt')}</p>
        <SpeakButton
          size="inline"
          isSpeaking={run.isSpeaking}
          onclick={() => run.listen(run.answerShown ? round.correction : round.statement)}
        />
      </div>
      <div class="statement-stack">
        <p class="statement-text" class:waiting={run.answerShown}>{round.statement}</p>
        <p class="statement-text" class:waiting={!run.answerShown}>
          <span class="lead" class:waiting={run.revealed}>{$t('exercises.choice.tap_answer')}</span>
          {round.correction}
        </p>
      </div>
    </div>

    <!-- Giant Sí / No buttons -->
    <div class="answer-buttons">
      {#each run.round.options as option, i (option)}
        {@const card = run.cards[i]}
        <button
          type="button"
          class="answer-btn"
          class:yes-btn={i === 0}
          class:no-btn={i === 1}
          class:crossed={card === 'crossed'}
          class:answer={card === 'answer'}
          class:correct={card === 'correct'}
          onclick={() => run.tap(i)}
          disabled={card === 'crossed' || run.revealed}
          aria-label={option}
        >
          <span class="answer-icon" aria-hidden="true">
            {#if i === 0}
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            {:else}
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            {/if}
          </span>
          <span class="answer-label">{option}</span>
        </button>
      {/each}
    </div>

    {#if run.revealed}
      <div class="next-slot" bind:this={nextEl}>
        <Button size="xl" fullWidth onclick={run.tapNext}>{$t('common.next')}</Button>
      </div>
    {/if}
  </ExerciseShell>
{/if}

<style>
  /* Stimulus area: image + word label */
  .stimulus-area {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-xs);
    width: 100%;
  }

  .word-label-row {
    display: flex;
    align-items: center;
    gap: var(--space-sm, 8px);
  }

  .word-label {
    font-size: var(--font-size-2xl, 30px);
    font-weight: 700;
    color: var(--text);
    text-align: center;
  }

  /* A smaller photo on a phone: the statement and the two big buttons need the room. */
  .exercise-image-area {
    max-width: min(220px, 60vw);
    max-height: 22dvh;
  }

  /* Statement card */
  .statement-card {
    width: 100%;
    max-width: 500px;
    padding: var(--space-sm) var(--space-md);
    background: var(--surface);
    border: 3px solid var(--border);
    border-radius: var(--radius-lg, 16px);
    text-align: center;
    transition:
      border-color var(--transition-fast, 0.15s),
      background var(--transition-fast, 0.15s);
  }

  .statement-card.true {
    border-color: var(--success, #22c55e);
    background: rgba(34, 197, 94, 0.1);
  }

  .statement-card.false {
    border-color: var(--error, #ef4444);
    background: rgba(239, 68, 68, 0.1);
  }

  .statement-head {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
  }

  .statement-prompt {
    font-size: var(--font-size-sm, 14px);
    color: var(--text-dim, #94a3b8);
    margin: 0;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  /* The statement and the truth share one cell: the tallest sets the height. */
  .statement-stack {
    display: grid;
    align-items: center;
    justify-items: center;
  }

  .statement-stack > * {
    grid-area: 1 / 1;
  }

  .statement-text {
    font-size: var(--font-size-lg);
    font-weight: 700;
    color: var(--text);
    margin: 0;
    line-height: 1.35;
    text-wrap: balance;
    min-width: 0;
  }

  .lead {
    display: block;
    font-size: var(--font-size-base);
    font-weight: 600;
    color: var(--text-dim);
  }

  .waiting {
    visibility: hidden;
  }

  .next-slot {
    width: 100%;
  }

  /* Giant Yes/No buttons — min 96px tall, designed for severe aphasia */
  .answer-buttons {
    display: flex;
    gap: var(--space-md, 16px);
    width: 100%;
    max-width: 500px;
  }

  .answer-btn {
    flex: 1;
    min-height: 96px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs, 4px);
    padding: var(--space-md, 16px);
    border: 4px solid;
    border-radius: var(--radius-lg, 16px);
    font-family: var(--font-family, sans-serif);
    font-weight: 800;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    transition:
      background var(--transition-fast, 0.15s),
      border-color var(--transition-fast, 0.15s),
      transform var(--transition-fast, 0.15s);
  }

  .yes-btn {
    background: rgba(34, 197, 94, 0.15);
    border-color: var(--success, #22c55e);
    color: var(--success, #22c55e);
  }

  .no-btn {
    background: rgba(239, 68, 68, 0.15);
    border-color: var(--error, #ef4444);
    color: var(--error, #ef4444);
  }

  .answer-btn:hover:not(:disabled) {
    transform: scale(1.02);
  }

  .answer-btn:active:not(:disabled) {
    transform: scale(0.97);
  }

  .answer-btn:focus-visible {
    outline: 3px solid var(--primary-light, #93c5fd);
    outline-offset: 3px;
  }

  .answer-btn.crossed {
    border-style: dashed;
    opacity: 0.55;
    filter: grayscale(0.7);
    cursor: default;
  }

  .answer-btn.crossed .answer-label {
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }

  /* The right answer, marked while it still has to be tapped. */
  .answer-btn.answer {
    box-shadow: 0 0 0 4px var(--success, #22c55e);
  }

  /* Green once it ends the trial. */
  .answer-btn.correct {
    background: var(--success, #22c55e);
    border-color: var(--success, #22c55e);
    color: #fff;
    animation: correctFlash 0.6s ease;
  }

  .answer-icon {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .answer-label {
    font-size: var(--font-size-2xl, 30px);
    line-height: 1;
  }

  @keyframes correctFlash {
    0% { transform: scale(1); }
    50% { transform: scale(1.05); }
    100% { transform: scale(1); }
  }

  @media (min-width: 768px) {
    .stimulus-area {
      max-width: 350px;
    }

    .answer-buttons {
      max-width: 600px;
    }

    .answer-btn {
      min-height: 120px;
    }

    .answer-label {
      font-size: var(--font-size-3xl, 40px);
    }

    .statement-card {
      max-width: 600px;
    }

    .statement-text {
      font-size: var(--font-size-xl, 24px);
    }
  }
</style>
