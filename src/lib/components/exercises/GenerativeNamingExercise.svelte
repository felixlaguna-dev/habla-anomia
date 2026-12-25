<script lang="ts">
  // Small boards of written words, one after another: tap those of a category.
  // Untimed unless the patient turns the challenge mode on. The boards and the
  // score are exercises/category-board.ts; this draws them and passes on the taps.
  import { onMount, tick } from 'svelte';
  import { Button, ProgressBar } from '$lib/components/ui';
  import Timer from '$lib/components/ui/Timer.svelte';
  import { setSetting } from '$lib/db/settings';
  import {
    buildBoards, endBoard, itemsWith, judgementOf, recordNew, startBoard, tapCard, resultOf, type Board, type BoardsResult,
  } from '$lib/exercises/category-board';
  import type { ItemSource } from '$lib/exercises/sources/source';
  import { locale, t } from '$lib/i18n';
  import type { Category, Item, Language } from '$lib/types';
  import { playFeedback, refreshFeedbackSettings } from '$lib/utils/feedback';
  import { longestWord } from '$lib/utils/longest-word';
  import { isStrayTap } from '$lib/utils/stray-tap';
  import { createCancellableTimer } from '$lib/utils/timer';
  import { speechLangFor, useTts } from '$lib/utils/tts.svelte';
  import { FEEDBACK_TIMINGS, SpeakButton } from './shared';
  import './shared/exercise-common.css';

  type Props = {
    /** The words to judge; the boards add others to them. */
    words: Item[];
    category: Category;
    source: ItemSource;
    /** Difficulty level (1–5): how close the wrong words are to the category. */
    level: number;
    /** Language of the words. */
    language?: Language;
    speechRate?: number;
    ttsVoiceUri?: string | null;
    /** Listen buttons on the cards, and saying a word when it is found. The title can always be heard. */
    speakButtonsEnabled?: boolean;
    timerEnabled?: boolean;
    /** Time for one board in challenge mode. */
    durationSeconds?: number;
    /** Every word the patient judged or missed, those the boards added included. */
    oncomplete?: (results: BoardsResult) => void;
  };

  let {
    words,
    category,
    source,
    level,
    language = 'es',
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    timerEnabled = false,
    durationSeconds = 60,
    oncomplete,
  }: Props = $props();

  // --- Boards ---
  const boards = words.length > 0 ? buildBoards({ words, category, source, level }) : [];
  let played = $state.raw<readonly Board[]>([]); // the boards before the current one
  let board = $state.raw<Board | null>(null); // null until the patient starts
  let challengeMode = $state(timerEnabled);
  /** When the screen last changed, on the boards' clock. */
  let changedAt = 0;
  let completed = false;

  let wrong = $derived(board ? itemsWith(board, 'wrong') : []);
  let missed = $derived(board ? itemsWith(board, 'missed') : []);
  let hasMistakes = $derived(wrong.length + missed.length > 0);

  const isStray = () => isStrayTap(changedAt, performance.now());

  function showBoard() {
    board = startBoard(category, boards[played.length], performance.now());
    showScreen();
  }

  function advance(next: Board) {
    if (!board || next === board) return;
    recordNew(board, next, language);
    board = next;
    if (next.ended) showScreen();
  }

  function tap(item: Item) {
    if (!board || isStray()) return;
    if (judgementOf(board, item)?.verdict === 'found') return;
    if (board.ended) {
      say(item.word); // the words left to look at, on request
      return;
    }
    advance(tapCard(board, item, performance.now()));
    // A wrong tap gets its explanation on the card, and no sound.
    if (judgementOf(board, item)?.verdict !== 'found') return;
    const chime = playFeedback(true);
    if (speakButtonsEnabled) say(item.word, chime); // the chime would mask its first syllable
  }

  function finish() {
    if (board && !isStray()) advance(endBoard(board, performance.now()));
  }

  function timeUp() {
    if (board) advance(endBoard(board, performance.now()));
  }

  function next() {
    if (!board || completed || isStray()) return;
    advanceTimer.clear();
    tts.cancel();
    if (played.length + 1 < boards.length) {
      played = [...played, board];
      showBoard();
    } else {
      completed = true;
      oncomplete?.(resultOf([...played, board]));
    }
  }

  async function toggleChallengeMode() {
    challengeMode = !challengeMode;
    await setSetting('timer_enabled', challengeMode);
  }

  // The control just used goes away with its screen: go on from the new title.
  let title = $state<HTMLElement>();
  async function showScreen() {
    changedAt = performance.now();
    await tick();
    title?.focus({ preventScroll: true });
    if (!board?.ended || hasMistakes) window.scrollTo({ top: 0 });
  }

  // --- Speech ---
  const tts = useTts();
  const advanceTimer = createCancellableTimer();
  onMount(() => {
    refreshFeedbackSettings();
    tts.init();
    return () => {
      tts.destroy();
      advanceTimer.clear();
    };
  });
  $effect(() => tts.setRate(speechRate));
  $effect(() => tts.setVoiceUri(ttsVoiceUri));

  const say = (word: string, after?: Promise<void>) => tts.say(word, speechLangFor(language), after);
  const sayTitle = () => tts.say(titleText, speechLangFor($locale));

  // Only a perfect board moves on by itself, once nothing is being said.
  $effect(() => {
    if (!board?.ended || hasMistakes || tts.isSpeaking) return;
    advanceTimer.schedule(next, FEEDBACK_TIMINGS.correctAdvance);
    return advanceTimer.clear;
  });

  // --- Texts ---
  let categoryLabel = $derived($t(`categories.${category}`));
  let titleText = $derived.by(() => {
    const message = !board?.ended ? 'find_all' : missed.length > 0 ? 'missed_title' : 'all_found';
    return $t(`exercises.generative_naming.${message}`, { category: categoryLabel });
  });
  const explain = (item: Item) =>
    $t('exercises.generative_naming.distractor_note', {
      word: item.word,
      category: $t(`categories.${item.categories[0]}`),
    });
</script>

{#snippet mainTitle()}
  <div class="title-row">
    <h2 class="title" tabindex="-1" bind:this={title}>{titleText}</h2>
    <SpeakButton onclick={sayTitle} />
  </div>
{/snippet}

{#snippet wordCards(board: Board, items: readonly Item[])}
  <div class="cards">
    {#each items as item (item.id)}
      {@const verdict = judgementOf(board, item)?.verdict}
      {@const text = verdict === 'wrong' ? explain(item) : item.word}
      <div class="card {verdict ?? 'open'}">
        <button type="button" class="card-word" onclick={() => tap(item)}>
          {#if verdict}
            <svg class="mark" viewBox="0 0 24 24" aria-hidden="true">
              {#if verdict === 'found'}<path d="M4 13l5 5L20 6" />
              {:else if verdict === 'wrong'}<path d="M6 6l12 12M18 6L6 18" />
              {:else}<path d="M4 12h15M13 6l6 6-6 6" />{/if}
            </svg>
          {/if}
          <span class="card-text" style:--longest-word={longestWord(text)}>{text}</span>
        </button>
        {#if speakButtonsEnabled && verdict !== 'wrong'}
          <!-- Inline, like an option card's: the card is itself the thing to tap,
               and 56 px beside the word would wrap onto a line of its own and
               push the board past a 360 px phone's screen. -->
          <SpeakButton
            size="inline"
            label={`${$t('common.listen')}: ${item.word}`}
            onclick={() => say(item.word)}
          />
        {/if}
      </div>
    {/each}
  </div>
{/snippet}

{#if words.length === 0}
  <div class="exercise-error">
    <p class="error-text">{$t('common.no_words')}</p>
  </div>
{:else if !board}
  <div class="exercise-container start-screen">
    <div class="start-icon" aria-hidden="true">🏷️</div>
    {@render mainTitle()}
    <p class="description">{$t('exercises.generative_naming.description')}</p>

    <button
      type="button"
      class="challenge-toggle"
      class:toggle-on={challengeMode}
      onclick={toggleChallengeMode}
      role="switch"
      aria-checked={challengeMode}
      aria-label={$t('exercises.generative_naming.challenge_mode')}
    >
      <span class="toggle-track">
        <span class="toggle-thumb"></span>
      </span>
      <span class="toggle-text">
        <span class="toggle-label">{$t('exercises.generative_naming.challenge_mode')}</span>
        <span class="toggle-desc">{$t('exercises.generative_naming.challenge_mode_desc')}</span>
      </span>
    </button>

    {#if challengeMode}
      <Timer seconds={durationSeconds} running={false} showProgress={true} />
    {/if}

    <Button size="xl" onclick={showBoard}>{$t('common.start')}</Button>
  </div>
{:else}
  <div class="exercise-container">
    <div class="progress">
      <ProgressBar
        value={((played.length + 1) / boards.length) * 100}
        label={$t('exercises.generative_naming.board_count', {
          current: String(played.length + 1),
          total: String(boards.length),
        })}
      />
      {#if challengeMode && !board.ended}
        <Timer seconds={durationSeconds} running={true} ontimeout={timeUp} showProgress={false} />
      {/if}
    </div>
    <p class="sr-only" role="status">{wrong.length > 0 ? explain(wrong[wrong.length - 1]) : ''}</p>

    <section>
      {@render mainTitle()}
      {@render wordCards(board, board.ended && hasMistakes ? missed : board.cards)}
    </section>
    {#if board.ended && wrong.length > 0}
      <section>
        <div class="title-row">
          <h3 class="title">
            {$t('exercises.generative_naming.wrong_title', { category: categoryLabel })}
          </h3>
        </div>
        {@render wordCards(board, wrong)}
      </section>
    {/if}

    {#if board.ended}
      <Button fullWidth onclick={next}>{$t('common.next')}</Button>
    {:else}
      <Button fullWidth onclick={finish}>{$t('exercises.generative_naming.finish')}</Button>
    {/if}
  </div>
{/if}

<style>
  .exercise-container {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    padding: 0 var(--space-xs) var(--space-xs);
    width: 100%;
    flex: 1;
  }

  /* The progress takes the width that the countdown leaves. */
  .progress {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: var(--space-md);
  }

  .progress > :global(:only-child) {
    grid-column: 1 / -1;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
  }

  .start-screen {
    align-items: center;
    gap: var(--space-md);
  }

  .start-icon {
    font-size: 64px;
    line-height: 1;
  }

  /* What to look for stays in view while its cards are scrolled, which happens
     with large text. */
  .title-row {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--bg);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
  }

  .title {
    font-size: var(--font-size-xl);
    font-weight: 800;
    color: var(--text);
    text-align: center;
    line-height: 1.2;
    text-wrap: balance;
  }

  /* Focused by the program only, to give the keyboard and screen readers a place
     to go on from. */
  .title:focus {
    outline: none;
  }

  .description {
    color: var(--text-dim);
    text-align: center;
  }

  /* Two columns on a phone; one when the text is so large that a long word would
     not fit in half the width. */
  .cards {
    width: 100%;
    max-width: 44rem;
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.2rem), 1fr));
    gap: var(--space-sm);
  }

  /* Tall enough for the explanation of a wrong tap, so that no card moves under
     the finger when it appears. */
  .card {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    min-height: 5.75rem;
    background: var(--surface);
    border: 3px solid var(--border);
    border-radius: var(--radius-lg);
  }

  .card-word {
    flex: 1 1 7.5rem;
    container-type: inline-size;
    align-self: stretch;
    min-width: 0;
    min-height: 56px;
    scroll-margin-top: 10rem; /* clear of the title when reached with the keyboard */
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: var(--space-xs);
    background: transparent;
    border: none;
    color: var(--text);
    font-family: var(--font-family);
    font-weight: 600;
    line-height: 1.25;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
  }

  /* As large as the text size asks, but never so large that a word would have to
     be broken: 0.68em is a wide bold letter. */
  .card-text {
    --size: var(--font-size-lg);
    max-width: 100%;
    font-size: min(var(--size), 100cqi / (0.68 * var(--longest-word)));
    overflow-wrap: break-word;
  }

  /* Above the word: beside it, a long word would no longer fit. */
  .mark {
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 3.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  /* Each state has a mark and a border of its own besides the colour. */
  .card.found {
    border-color: var(--success);
    box-shadow: inset 0 0 0 3px var(--success);
  }

  .card.found .card-word {
    font-weight: 800;
  }

  .card.found .mark {
    stroke: var(--success);
  }

  .card.wrong {
    border-style: dashed;
    border-color: var(--text-dim);
    background: transparent;
  }

  .card.wrong .card-word {
    font-weight: 500;
  }

  .card.wrong .card-text {
    --size: 1rem;
  }

  .card.missed {
    border-color: var(--primary);
    border-width: 5px;
  }

  .card.missed .mark {
    stroke: var(--primary);
  }

  /* Challenge mode toggle */
  .challenge-toggle {
    display: flex;
    align-items: center;
    gap: var(--space-sm, 8px);
    background: transparent;
    border: none;
    cursor: pointer;
    padding: var(--space-sm, 8px);
    min-height: 56px;
    touch-action: manipulation;
    font-family: var(--font-family, sans-serif);
  }

  .challenge-toggle:focus-visible {
    outline: 3px solid var(--primary-light, #93c5fd);
    outline-offset: 2px;
    border-radius: var(--radius-sm, 8px);
  }

  .toggle-track {
    display: inline-flex;
    align-items: center;
    width: 52px;
    height: 30px;
    border-radius: 15px;
    background: var(--border, #e5e7eb);
    transition: background var(--transition-fast, 0.15s);
    flex-shrink: 0;
  }

  .challenge-toggle.toggle-on .toggle-track {
    background: var(--primary, #3b82f6);
  }

  .toggle-thumb {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #fff;
    margin-left: 3px;
    transition: transform var(--transition-fast, 0.15s);
    box-shadow: var(--shadow-sm);
  }

  .challenge-toggle.toggle-on .toggle-thumb {
    transform: translateX(22px);
  }

  .toggle-text {
    display: flex;
    flex-direction: column;
    text-align: left;
  }

  .toggle-label {
    font-size: var(--font-size-base, 16px);
    font-weight: 700;
    color: var(--text, #1f2937);
  }

  .toggle-desc {
    font-size: var(--font-size-sm, 14px);
    color: var(--text-muted, #6b7280);
  }

  @media (min-width: 768px) {
    .title {
      font-size: var(--font-size-2xl);
    }

    .card {
      min-height: 8rem;
    }

    .cards {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
    }

    .card-text {
      --size: var(--font-size-xl);
    }

    .card.wrong .card-text {
      --size: var(--font-size-lg);
    }
  }
</style>
