<script lang="ts">
  // "Escucha y elige": the spoken word is the stimulus — never written before it
  // is revealed — and the patient picks its picture among four. Runs on the
  // shared choice trial (exercises/choice.ts, choice-run.svelte.ts).
  import { t } from '$lib/i18n';
  import type { Word, Language, ExerciseType } from '$lib/types';
  import { buildFoils } from '$lib/engine/foils';
  import type { ItemSource } from '$lib/exercises/sources/source';
  import { createChoiceSession, type ChoiceRound } from '$lib/exercises/choice-run.svelte';
  import { resolveImageUrl, shuffleArray } from '$lib/utils/exercise-helpers';
  import { longestWord } from '$lib/utils/longest-word';
  import { SpeechSynthesisService } from '$lib/speech/speech-synthesis';
  import Button from '$lib/components/ui/Button.svelte';
  import { ExerciseShell, SpeakButton } from './shared';
  import './shared/exercise-common.css';

  type Props = {
    words: Word[];
    source: ItemSource<Word>;
    /** Difficulty level (1–5): how close the wrong pictures are. */
    level: number;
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
    source,
    level,
    language = 'es' as Language,
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
  }: Props = $props();

  const EXERCISE_TYPE = 'listen-choose' as ExerciseType;
  const ttsSupported = SpeechSynthesisService.isSupported();

  function roundOf(word: Word): ChoiceRound<Word, Word> | null {
    const options = shuffleArray([word, ...buildFoils(word, source, level, 'name')]);
    if (options.length < 2) return null;
    return {
      item: word,
      options,
      answers: [options.indexOf(word)],
      response: (index) => options[index].word,
      opening: word.word,
      said: word.word,
    };
  }

  const rounds = words
    .map(roundOf)
    .filter((round): round is ChoiceRound<Word, Word> => round !== null);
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
  let announcement = $derived.by(() => {
    if (!run.round || !word) return '';
    if (run.revealed) return word.word;
    if (run.answerShown) return `${$t('exercises.choice.tap_answer')}. ${word.word}`;
    return $t('exercises.listen_choose.listen_again');
  });
</script>

{#if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if !ttsSupported}
  <div class="exercise-error">
    <span class="error-icon" aria-hidden="true">🔊</span>
    <p class="error-text">{$t('exercises.listen_choose.needs_tts')}</p>
  </div>
{:else if run.trial && run.round && word}
  <ExerciseShell
    current={run.index}
    total={run.total}
    ariaLabel={$t('exercises.listen_choose.name')}
    keyboardNavParams={run.keyboard}
  >
    <p class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>

    <!-- The stimulus: the spoken word (replay), then the whole written word once it is out -->
    <div class="stimulus-row">
      <div class="slot-item" class:waiting={run.answerShown}>
        <button
          type="button"
          class="replay-button"
          class:playing={run.isSpeaking}
          onclick={() => run.listen(word.word)}
          aria-label={$t('exercises.listen_choose.listen_again')}
        >
          <span class="replay-icon" aria-hidden="true">{run.isSpeaking ? '🔊' : '🔈'}</span>
          <span class="replay-text">{$t('exercises.listen_choose.listen_again')}</span>
        </button>
      </div>
      <div class="slot-item word-panel" class:revealed={run.revealed} class:waiting={!run.answerShown}>
        <p class="word-text">
          <span class="lead" class:waiting={run.revealed}>{$t('exercises.choice.tap_answer')}</span>
          <span class="word fitted" style:--longest-word={longestWord(word.word)}>{word.word}</span>
        </p>
        <SpeakButton isSpeaking={run.isSpeaking} onclick={() => run.listen(word.word)} />
      </div>
    </div>

    <!-- 2×2 grid of picture cards (no words before the answer is out) -->
    <div class="card-grid">
      {#each run.round.options as option, i (option.id)}
        {@const state = run.cards[i]}
        <div class="image-card" class:crossed={state === 'crossed'} class:answer={state === 'answer'} class:correct={state === 'correct'}>
          <button
            type="button"
            class="card-button"
            onclick={() => run.tap(i)}
            disabled={state === 'crossed' || run.revealed}
            aria-label={$t('exercises.listen_choose.option_label', { n: String(i + 1) })}
          >
            <div class="card-image-wrapper">
              <img
                src={resolveImageUrl(option.image_url)}
                alt=""
                class="card-image"
                onerror={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
              <div class="card-letter-fallback">
                <span>?</span>
              </div>
              {#if state === 'crossed'}
                <svg class="card-cross" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              {/if}
            </div>
          </button>
        </div>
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
  .fitted {
    font-size: var(--size);
    font-size: min(var(--size), (100cqi - var(--beside, calc(56px + var(--space-sm)))) / (0.7 * var(--longest-word)));
  }

  /* The replay button and the word panel share one cell: the tallest sets the
     height from the start, so nothing moves when the word comes out. */
  .stimulus-row {
    display: grid;
    justify-items: center;
    width: 100%;
  }

  .slot-item {
    grid-area: 1 / 1;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
  }

  .waiting {
    visibility: hidden;
  }

  .replay-button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs, 4px);
    min-width: 72px;
    min-height: 72px;
    padding: var(--space-md, 16px) var(--space-xl, 24px);
    background: var(--primary, #3b82f6);
    color: #fff;
    border: none;
    border-radius: var(--radius-full, 9999px);
    font-size: var(--font-size-lg, 20px);
    font-weight: 700;
    font-family: var(--font-family, sans-serif);
    cursor: pointer;
    touch-action: manipulation;
    transition:
      background var(--transition-fast, 0.15s),
      transform var(--transition-fast, 0.15s);
    box-shadow: var(--shadow-md, 0 4px 6px -1px rgba(0, 0, 0, 0.1));
  }

  .replay-button:hover {
    background: var(--primary-hover, #2563eb);
  }

  .replay-button:active {
    transform: scale(0.96);
  }

  .replay-button:focus-visible {
    outline: 3px solid var(--primary-light, #93c5fd);
    outline-offset: 3px;
  }

  .replay-button.playing {
    animation: replay-pulse 1s ease-in-out infinite;
  }

  .replay-icon {
    font-size: 2rem;
    line-height: 1;
  }

  .replay-text {
    font-size: var(--font-size-base, 16px);
    line-height: 1.2;
  }

  @keyframes replay-pulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.05); }
  }

  .word-panel {
    container-type: inline-size;
    gap: var(--space-xs);
    padding: var(--space-md) var(--space-sm);
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: var(--radius-lg);
    text-align: center;
  }

  .word-panel.revealed {
    border: 3px solid var(--success);
  }

  .word-text {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    line-height: 1.25;
  }

  .lead {
    font-size: var(--font-size-base);
    font-weight: 600;
    color: var(--text-dim);
  }

  .word {
    --size: var(--font-size-3xl);
    font-weight: 800;
    color: var(--text);
  }

  .next-slot {
    width: 100%;
  }
</style>
