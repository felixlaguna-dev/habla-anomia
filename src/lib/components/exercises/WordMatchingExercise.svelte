<script lang="ts">
  // "Relaciona palabras": a word, and its definition among three or four. The
  // direction is always the word → its definition, never the reverse. Runs on
  // the shared choice trial (exercises/choice.ts, choice-run.svelte.ts).
  import { t } from '$lib/i18n';
  import type { Word, Language, ExerciseType } from '$lib/types';
  import { buildFoils } from '$lib/engine/foils';
  import type { ItemSource } from '$lib/exercises/sources/source';
  import { createChoiceSession, type ChoiceRound } from '$lib/exercises/choice-run.svelte';
  import { shuffleArray } from '$lib/utils/exercise-helpers';
  import { longestWord } from '$lib/utils/longest-word';
  import Button from '$lib/components/ui/Button.svelte';
  import { ExerciseShell, OptionGrid, SpeakButton } from './shared';
  import './shared/exercise-common.css';

  type Props = {
    words: Word[];
    source: ItemSource<Word>;
    /** Difficulty level (1–5): how close the wrong definitions are (foils of the word bank, graded by level). */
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

  const EXERCISE_TYPE = 'word-matching' as ExerciseType;

  /** A round: the word on top, its definition and the foils' definitions below. */
  function roundOf(word: Word): ChoiceRound<string, Word> | null {
    const options = shuffleArray([word, ...buildFoils(word, source, level, 'name')]);
    if (options.length < 2) return null;
    const definitions = options.map((option) => option.definition.trim());
    return {
      item: word,
      options: definitions,
      answers: [options.indexOf(word)],
      response: (index) => definitions[index],
      opening: word.word,
      said: word.word,
    };
  }

  const rounds = words
    .map(roundOf)
    .filter((round): round is ChoiceRound<string, Word> => round !== null);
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
    if (!run.round || !run.trial || !word) return '';
    if (run.revealed) return word.word;
    if (run.answerShown) {
      return `${$t('exercises.word_matching.tap_definition')}. ${run.round.options[run.trial.setup.answers[0]]}`;
    }
    return `${$t('exercises.word_matching.match_definition')}: ${word.word}`;
  });
</script>

{#if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if run.trial && run.round && word}
  {@const state = run.trial}
  <ExerciseShell
    current={run.index}
    total={run.total}
    ariaLabel={$t('exercises.word_matching.name')}
    keyboardNavParams={run.keyboard}
    tabletColumns="1fr 1fr"
  >
    <p class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>

    <!-- Prompt: the word -->
    <p class="prompt-label">{$t('exercises.word_matching.match_definition')}</p>
    <div class="prompt-area">
      <div class="prompt-row">
        <p class="prompt-text fitted" style:--longest-word={longestWord(word.word)}>{word.word}</p>
        <SpeakButton isSpeaking={run.isSpeaking} onclick={() => run.listen(word.word)} />
      </div>
    </div>

    <!-- Options: the definitions -->
    <div class="options-slot">
      <OptionGrid
        options={run.round.options}
        states={run.cards}
        disabled={run.revealed}
        speakEnabled={speakButtonsEnabled}
        isSpeaking={run.isSpeaking}
        onselect={(index) => run.tap(index)}
        onspeak={(text) => run.listen(text)}
      />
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

  .prompt-label {
    grid-column: 1 / -1;
    margin: 0;
    text-align: center;
    font-size: var(--font-size-base);
    font-weight: 600;
    color: var(--text-dim);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .prompt-area {
    container-type: inline-size;
    width: 100%;
    padding: var(--space-md) var(--space-sm);
    background: var(--surface);
    border-radius: var(--radius-lg);
    border: 2px solid var(--border);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-xs);
  }

  .prompt-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
    width: 100%;
  }

  .prompt-text {
    --size: var(--font-size-2xl);
    font-weight: 800;
    color: var(--text);
    text-align: center;
    margin: 0;
    line-height: 1.25;
    overflow-wrap: break-word;
    min-width: 0;
  }

  .options-slot {
    width: 100%;
  }

  .next-slot {
    width: 100%;
    grid-column: 1 / -1;
  }

  @media (min-width: 768px) {
    .prompt-label {
      font-size: var(--font-size-md);
    }

    .prompt-area {
      grid-column: 1;
      padding: var(--space-lg);
    }

    .prompt-text {
      --size: var(--font-size-3xl);
    }

    .options-slot {
      grid-column: 2;
    }
  }
</style>
