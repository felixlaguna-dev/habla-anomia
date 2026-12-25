<script lang="ts">
  // "Asociaciones": a few of a word's associations are the cue, and the word is
  // found among other words of its class that share none of them (see
  // exercises/associations.ts). Runs on the shared choice trial
  // (exercises/choice.ts, choice-run.svelte.ts).
  import { t } from '$lib/i18n';
  import type { Word, Language, ExerciseType } from '$lib/types';
  import { associationRound, type AssociationRound } from '$lib/exercises/associations';
  import { createChoiceSession, type ChoiceRound } from '$lib/exercises/choice-run.svelte';
  import { longestWord } from '$lib/utils/longest-word';
  import Button from '$lib/components/ui/Button.svelte';
  import { ExerciseShell, OptionGrid, SpeakButton } from './shared';
  import './shared/exercise-common.css';

  type Props = {
    words: Word[];
    allWords?: Word[];
    /** Difficulty level (1–5): how close the wrong words are (unrelated at low levels, closer later). */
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
    allWords = [],
    level,
    language = 'es' as Language,
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
  }: Props = $props();

  const EXERCISE_TYPE = 'associations' as ExerciseType;
  const bank = allWords.length > 0 ? allWords : words;

  const built = words
    .map((word) => associationRound(word, level, bank))
    .filter((round): round is AssociationRound => round !== null);
  // The cue of each round, looked up by the word on show.
  const cuesOf = new Map(built.map((round) => [round.word.id, round.cues]));
  const rounds: ChoiceRound<string, Word>[] = built.map((round) => ({
    item: round.word,
    options: round.options,
    answers: [round.answerIndex],
    response: (index) => round.options[index],
    opening: round.cues.join(', '),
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
  let cues = $derived(word ? cuesOf.get(word.id) ?? [] : []);
  let cueText = $derived(cues.join(', '));
  let prompt = $derived($t('exercises.associations.prompt'));
  let nextEl = $state<HTMLElement>();
  $effect(() => {
    if (run.revealed) nextEl?.scrollIntoView({ block: 'nearest' });
  });
  let announcement = $derived.by(() => {
    if (!run.round || !run.trial) return '';
    if (run.revealed || run.answerShown) return `${$t('exercises.choice.tap_answer')}. ${run.round.said}`;
    return `${prompt}: ${cueText}`;
  });
</script>

{#if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if rounds.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if run.trial && run.round && word}
  <ExerciseShell
    current={run.index}
    total={run.total}
    ariaLabel={prompt}
    keyboardNavParams={run.keyboard}
    tabletColumns="1fr 1fr"
  >
    <p class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>

    <!-- The cue: the word's associations -->
    <div class="prompt-area">
      <p class="prompt-text fitted" style:--longest-word={longestWord(prompt)}>{prompt}</p>
      <ul class="cues">
        {#each cues as cue (cue)}
          <li class="cue">{cue}</li>
        {/each}
      </ul>
      <SpeakButton isSpeaking={run.isSpeaking} onclick={() => run.listen(cueText)} />
    </div>

    <!-- Options -->
    <div class="options-slot">
      <p class="lead" class:waiting={!run.answerShown || run.revealed}>{$t('exercises.choice.tap_answer')}</p>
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

  .prompt-text {
    --size: var(--font-size-lg);
    font-weight: 700;
    color: var(--text);
    margin: 0;
    line-height: 1.3;
    text-wrap: balance;
    min-width: 0;
  }

  .cues {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-xs);
  }

  .cue {
    padding: var(--space-xs) var(--space-sm);
    background: var(--surface-2);
    border: 2px solid var(--border);
    border-radius: var(--radius-full);
    font-size: var(--font-size-xl);
    font-weight: 700;
    color: var(--text);
    line-height: 1.2;
  }

  .options-slot {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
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

  .next-slot {
    width: 100%;
    grid-column: 1 / -1;
  }

  @media (min-width: 768px) {
    .prompt-area {
      grid-column: 1;
      align-self: start;
    }

    .cue {
      font-size: var(--font-size-2xl);
    }

    .options-slot {
      grid-column: 2;
    }
  }
</style>
