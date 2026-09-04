<script lang="ts">
  import { page } from '$app/stores';
  import { t } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { getAllSettings, startSession, endSession, deleteSession, updateStreak } from '$lib/db';
  import { awaitSeedReady } from '$lib/db/words';
  import { db } from '$lib/db/database';
  import { generateSession } from '$lib/engine/session-generator';
  import { DifficultyTracker, updateDifficultyAfterSession, getDifficultyLevel } from '$lib/engine/adaptive-difficulty';
  import { browser } from '$app/environment';
  import { playCompleteFeedback } from '$lib/utils/feedback';
  import { SpeechSynthesisService } from '$lib/speech/speech-synthesis';
  import { ExerciseIcon, Spinner, Modal, Button } from '$lib/components/ui';
  import { getExerciseMeta } from '$lib/exercises/registry';
  import type { ExerciseType, Language, Word, AppSettings, Category } from '$lib/types';
  import { CATEGORIES, hasCategorySpread } from '$lib/types';

  import {
    EXERCISE_COMPONENTS
  } from '$lib/components/exercises';

  let exerciseType = $derived($page.params.type as ExerciseType);
  // Optional "?category=" restricts the session to one semantic field
  // (entry point: "Practicar una categoría" chooser). Invalid values are ignored.
  let routeCategory = $derived.by(() => {
    const raw = $page.url.searchParams.get('category');
    return raw && CATEGORIES.includes(raw as Category) ? (raw as Category) : undefined;
  });
  let settings = $state<AppSettings | null>(null);
  let words = $state<Word[]>([]);
  let loading = $state(true);
  let sessionId = $state<number | null>(null);
  let showResults = $state(false);
  let results = $state({ correct: 0, total: 0, accuracy: 0 });
  let correctWords = $state<Word[]>([]);
  let incorrectWords = $state<Word[]>([]);
  let showConfetti = $state(false);
  let showExitConfirm = $state(false);
  let planCategory: string | undefined = $state();
  let allWords = $state<Word[]>([]);
  let difficultyTracker: DifficultyTracker | null = null;

  let exerciseMeta = $derived(getExerciseMeta(exerciseType));

  // "Reintentar errores" viability: exercises flagged requiresCategorySpread
  // need the mistaken words to span >= 2 categories to form 2 bins; otherwise
  // the exercise dead-ends on its "need more categories" error screen.
  // hasCategorySpread is the single home for that rule.
  let retryMistakesViable = $derived(
    !exerciseMeta?.requiresCategorySpread || hasCategorySpread(incorrectWords)
  );

  // Results-overlay action buttons fire async handlers that swap the session
  // (startSession / initExercise). Their guards check state that is only
  // updated after the awaits, so two rapid taps both pass and the second
  // startSession overwrites sessionId — orphaning an open sessions row the
  // unmount cleanup will never see. runResultsAction runs one action at a
  // time and disables every overlay button while it is in flight.
  let resultsBusy = $state(false);

  async function runResultsAction(action: () => Promise<void>) {
    if (resultsBusy) return;
    resultsBusy = true;
    try {
      await action();
    } finally {
      resultsBusy = false;
    }
  }

  // TTS for results overlay
  let resultSynthesis: SpeechSynthesisService | null = $state(null);
  let speakingWord = $state<string | null>(null);

  function speakWord(word: string, lang: Language) {
    if (!resultSynthesis) return;
    speakingWord = word;
    resultSynthesis.setVoiceUri(settings?.tts_voice_uri ?? null);
    resultSynthesis.speak(word, lang);
    // Clear after estimated duration
    setTimeout(() => { speakingWord = null; }, 1500);
  }

  // Resolve component in script block, not template
  let ExerciseComponent = $derived(EXERCISE_COMPONENTS[exerciseType] ?? null);

  // Title i18n key comes from the registry (single source of truth). Fall back
  // to `common.no_words` for an unrecognised URL slug so the auto-focused
  // heading is never empty (a11y) — the page shows the error state anyway.
  let titleKey = $derived(
    exerciseMeta ? `exercises.${exerciseMeta.i18nKey}.name` : 'common.no_words'
  );

  async function initExercise() {
    if (!browser) return;
    // Wait for DB to finish seeding words before querying
    await awaitSeedReady();
    const s = await getAllSettings();
    settings = s;

    const plan = await generateSession(
      s.language,
      exerciseType,
      s.session_length,
      routeCategory ? { category: routeCategory } : {}
    );
    words = plan.words;
    planCategory = plan.category;

    // Initialise the streak tracker from the plan's difficulty level.
    // The tracker computes within-session streak adjustments (+0.5 on 3-correct,
    // -0.5 on 2-wrong) as a forward-looking signal for real-time difficulty
    // adaptation — not yet wired to live word selection (sessions are
    // pre-generated), but ready for it.
    difficultyTracker = new DifficultyTracker(plan.difficultyLevel);

    // Load all words for cross-category distractors
    allWords = await db.words.where('language').equals(s.language).toArray();

    const id = await startSession(s.language, exerciseType);
    sessionId = id;

    loading = false;
  }

  onMount(initExercise);

  // Clean up abandoned sessions: if the user navigates away (back button,
  // tab close, etc.) before completing the exercise, delete the open session
  // so it doesn't linger in IndexedDB forever.
  onMount(() => {
    return () => {
      if (sessionId !== null) {
        deleteSession(sessionId).catch(() => {});
      }
    };
  });

  onMount(() => {
    if (SpeechSynthesisService.isSupported()) {
      resultSynthesis = new SpeechSynthesisService();
    }
    return () => resultSynthesis?.destroy();
  });

  // Focus management: move focus to heading after page loads for screen readers
  onMount(() => {
    setTimeout(() => {
      const heading = document.querySelector('h1.exercise-title') as HTMLElement | null;
      heading?.focus();
    }, 100);
  });

  async function handleComplete(e: { score: number; total: number; details?: Array<{ word: Word; correct: boolean }> }) {
    const { score: correct, total } = e;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

    showExitConfirm = false;
    results = { correct, total, accuracy };
    showResults = true;

    // Play completion sound
    playCompleteFeedback();

    // Confetti for high scores
    if (accuracy >= 80) {
      showConfetti = true;
    }

    // Separate correct and incorrect words
    correctWords = [];
    incorrectWords = [];

    if (e.details && e.details.length > 0) {
      for (const d of e.details) {
        if (d.correct) {
          correctWords.push(d.word);
        } else {
          incorrectWords.push(d.word);
        }
      }
    }

    if (sessionId !== null) {
      // Capture the id and null the state immediately so the destroy callback
      // can't fire between the await and the nulling and delete the row that
      // endSession is about to finalise.
      const id = sessionId;
      sessionId = null;
      await endSession(id, accuracy, total);

      // Update the adaptive difficulty level via EMA. The tracker replays the
      // attempt sequence to compute the effective level (with streak nudging).
      // The EMA uses the stored level — streaks don't bleed into persistence,
      // keeping the ramp gradual for the rehab audience.
      if (difficultyTracker && e.details) {
        difficultyTracker.processResults(e.details.map(d => d.correct));
      }
      await updateDifficultyAfterSession(exerciseType, accuracy);
    }

    // Update streak
    await updateStreak();
  }

  /** Delete the current open session (if any) and clear the id. */
  async function abandonCurrentSession() {
    if (sessionId !== null) {
      const id = sessionId;
      sessionId = null;
      await deleteSession(id);
    }
  }

  async function handleRestart() {
    await abandonCurrentSession();
    // Re-initialize with a fresh session and new words
    loading = true;
    await initExercise();
  }

  function goBack() {
    // Show exit confirmation when an exercise is active (loaded, not finished,
    // words on screen) so an accidental tap can't silently discard progress.
    if (!loading && !showResults && words.length > 0) {
      showExitConfirm = true;
      return;
    }
    navigateBack();
  }

  function navigateBack() {
    // From "Practicar una categoría": return to that category's chooser rather
    // than bouncing through /exercises → home.
    if (routeCategory) goto(`${base}/practice/${routeCategory}`);
    else goto(`${base}/`); // direct to home — /exercises is a 302 redirect
  }

  async function confirmExit() {
    showExitConfirm = false;
    await abandonCurrentSession();
    navigateBack();
  }

  function dismissResults() {
    showResults = false;
    showConfetti = false;
  }

  function handleCloseResults() {
    dismissResults();
    goto(`${base}/`);
  }

  async function handleRepeatExercise() {
    dismissResults();
    await handleRestart();
  }

  async function handleRetryMistakes() {
    if (incorrectWords.length > 0) {
      // Reload settings so the challenge-mode toggle reflects any change
      // the user made in the exercise's start screen during the prior run.
      settings = await getAllSettings();
      // Start the new session (and read the difficulty level for the fresh
      // tracker — independent reads, so parallel) before swapping words so
      // sessionId is set before the remounted ExerciseComponent can fire
      // oncomplete. settings is guaranteed non-null — handleRetryMistakes is
      // only reachable from the results overlay, which requires initExercise.
      const [id, level] = await Promise.all([
        startSession(settings!.language, exerciseType),
        getDifficultyLevel(exerciseType, settings!.language)
      ]);
      sessionId = id;
      // Fresh tracker for the retry — the previous session's streaks must not
      // bleed into the retry's EMA update. Seed from the stored level (the
      // words are already-selected mistakes, so no plan.difficultyLevel).
      difficultyTracker = new DifficultyTracker(level);
      words = [...incorrectWords];
      incorrectWords = [];
      correctWords = [];
      results = { correct: 0, total: 0, accuracy: 0 };
    }
    // Close the overlay only after the new words are ready — avoids a flash
    // where the old completed component briefly shows before the swap.
    dismissResults();
  }

  function getEncouragement(accuracy: number): string {
    if (accuracy >= 90) return $t('feedback.excellent');
    if (accuracy >= 70) return $t('feedback.very_good');
    if (accuracy >= 50) return $t('feedback.good_job');
    return $t('feedback.keep_practicing');
  }

  function getStarRating(accuracy: number): string {
    if (accuracy >= 90) return '⭐⭐⭐';
    if (accuracy >= 70) return '⭐⭐';
    if (accuracy >= 50) return '⭐';
    return '';
  }

  function getAccuracyColor(accuracy: number): string {
    if (accuracy >= 80) return 'var(--success)';
    if (accuracy >= 50) return 'var(--warning)';
    return 'var(--error)';
  }
</script>

<svelte:head>
  <title>{$t(titleKey)} · {$t('app.name')}</title>
</svelte:head>

<section class="exercise-page">
  <header class="exercise-header">
    <button class="back-btn" onclick={goBack} aria-label={$t('common.back')}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="15 18 9 12 15 6"/>
      </svg>
    </button>
    <div class="header-text">
      {#if exerciseMeta}
        <span class="title-icon" aria-hidden="true">
          <ExerciseIcon meta={exerciseMeta} size={22} />
        </span>
      {/if}
      <h1 class="exercise-title" tabindex="-1">{$t(titleKey)}</h1>
    </div>
    <div class="header-spacer"></div>
  </header>

  {#if loading}
    <Spinner label={$t('common.loading')} />
  {:else if words.length > 0 && ExerciseComponent}
    <div class="exercise-content slide-up">
      <!-- Keying on `words` forces a fresh component instance on "retry
           mistakes" (which swaps in a new failed-words array): without it the
           child keeps its completed-run currentIndex and re-renders the stale
           internal summary instead of restarting. -->
      {#key words}
        <ExerciseComponent
          {words}
          {allWords}
          language={settings?.language || 'es'}
          category={planCategory}
          speechRate={settings?.speech_rate ?? 0.8}
          ttsVoiceUri={settings?.tts_voice_uri ?? null}
          timerEnabled={settings?.timer_enabled ?? false}
          speakButtonsEnabled={settings?.speak_buttons_enabled ?? true}
          oncomplete={handleComplete}
          onrestart={handleRestart}
        />
      {/key}
    </div>
  {:else}
    <div class="error-container">
      <span class="error-icon" aria-hidden="true">😕</span>
      <p class="error-message">{$t('common.no_words')}</p>
      <button class="retry-btn" onclick={() => goto(`${base}/`)}>
        ↩ {$t('common.back')}
      </button>
    </div>
  {/if}
</section>

{#if showResults}
  <div class="results-overlay" role="dialog" aria-modal="true" aria-label={$t('feedback.exercise_complete')}>
    <!-- Confetti overlay -->
    {#if showConfetti}
      <div class="confetti-container" aria-hidden="true">
        {#each { length: 30 } as _, i}
          <div
            class="confetti-piece"
            style="
              left: {Math.random() * 100}%;
              animation-delay: {Math.random() * 0.5}s;
              background: hsl({Math.random() * 360}, 80%, 60%);
              width: {6 + Math.random() * 8}px;
              height: {6 + Math.random() * 8}px;
              animation-duration: {1.5 + Math.random() * 1.5}s;
            "
          ></div>
        {/each}
      </div>
    {/if}

    <div class="results-card scale-in">
      <h2 class="results-title">{$t('feedback.exercise_complete')}</h2>

      {#if showConfetti}
        <div class="celebration-emoji" aria-hidden="true">🎉</div>
      {/if}

      <!-- Star rating -->
      {#if getStarRating(results.accuracy)}
        <div class="star-rating" aria-hidden="true">{getStarRating(results.accuracy)}</div>
      {/if}

      <!-- Large accuracy display -->
      <div class="results-score">
        <span class="score-value" style="color: {getAccuracyColor(results.accuracy)}">
          {results.accuracy}%
        </span>
        <span class="score-label">{$t('feedback.score')}</span>
      </div>

      <!-- Encouragement -->
      <p class="encouragement" style="color: {getAccuracyColor(results.accuracy)}">
        {getEncouragement(results.accuracy)}
      </p>

      <!-- Detail -->
      <div class="results-detail">
        <span>{$t('feedback.correct')}: {results.correct} / {results.total}</span>
      </div>

      <!-- Word breakdown -->
      {#if correctWords.length > 0}
        <div class="word-breakdown">
          <h3 class="breakdown-title correct-title">✅ {$t('feedback.correct')} ({correctWords.length})</h3>
          <div class="word-chips">
            {#each correctWords as word}
              <button class="word-chip correct-chip" class:speaking={speakingWord === word.word} onclick={() => speakWord(word.word, settings?.language ?? 'es')}>
                {word.word}{#if settings?.speak_buttons_enabled ?? true} 🔊{/if}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if incorrectWords.length > 0}
        <div class="word-breakdown">
          <h3 class="breakdown-title incorrect-title">❌ {$t('feedback.incorrect')} ({incorrectWords.length})</h3>
          <div class="word-chips">
            {#each incorrectWords as word}
              <button class="word-chip incorrect-chip" class:speaking={speakingWord === word.word} onclick={() => speakWord(word.word, settings?.language ?? 'es')}>
                {word.word}{#if settings?.speak_buttons_enabled ?? true} 🔊{/if}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      <!-- Actions -->
      <div class="results-actions">
        <button class="repeat-btn" onclick={() => runResultsAction(handleRepeatExercise)} disabled={resultsBusy}>
          🔄 {$t('common.restart')}
        </button>
        {#if incorrectWords.length > 0 && retryMistakesViable}
          <button class="retry-btn" onclick={() => runResultsAction(handleRetryMistakes)} disabled={resultsBusy}>
            🔁 {$t('feedback.retry_mistakes')}
          </button>
        {/if}
        <button class="results-close-btn" onclick={handleCloseResults} disabled={resultsBusy}>
          {$t('common.finish')}
        </button>
      </div>
    </div>
  </div>
{/if}

<Modal open={showExitConfirm} title={$t('common.exit_exercise_title')} onclose={() => (showExitConfirm = false)}>
  <p class="exit-dialog-body">{$t('common.exit_exercise_body')}</p>
  <div class="exit-dialog-actions">
    <Button variant="primary" fullWidth onclick={() => (showExitConfirm = false)}>
      {$t('common.exit_exercise_cancel')}
    </Button>
    <Button variant="secondary" fullWidth onclick={confirmExit}>
      {$t('common.exit_exercise_confirm')}
    </Button>
  </div>
</Modal>

<style>
  .exercise-page {
    display: flex;
    flex-direction: column;
    /* Fill the viewport: main-content has top padding only on exercise
      pages (bottom nav hidden). This makes the exercise fill the screen. */
    min-height: calc(100dvh - 1rem - var(--safe-bottom, 0px));
  }

  @media (min-width: 768px) {
    .exercise-page {
      min-height: calc(100dvh - 1.25rem - var(--safe-bottom, 0px));
    }
  }

  .exercise-header {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    margin-bottom: var(--space-sm);
  }

  .back-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--touch-min);
    height: var(--touch-min);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    color: var(--text);
    cursor: pointer;
    transition: background var(--transition-fast);
    flex-shrink: 0;
  }

  .back-btn:active {
    background: var(--surface-2);
  }

  .header-text {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-sm);
  }

  .title-icon {
    width: 36px;
    height: 36px;
    border-radius: var(--radius-md);
    flex-shrink: 0;
  }

  .exercise-title {
    font-size: var(--font-size-xl);
    font-weight: 600;
    color: var(--text);
    /* Flex item in .header-text: allow shrinking so long localized names wrap
       rather than overflowing on narrow screens. */
    min-width: 0;
    /* Allow the title to wrap to 2 lines on narrow screens instead of truncating */
    overflow-wrap: break-word;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* The heading receives programmatic focus on page load for screen-reader
     users (see onMount focus call). Since tabindex="-1" means it can never
     receive keyboard Tab focus, suppress the browser's default focus ring
     to avoid a visual flash on every exercise load. */
  .exercise-title:focus:not(:focus-visible) {
    outline: none;
  }

  .header-spacer {
    width: var(--touch-min);
    flex-shrink: 0;
  }

  .error-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-md);
    padding: var(--space-2xl);
    text-align: center;
    min-height: 40vh;
  }

  .error-container .error-icon {
    font-size: 3rem;
    line-height: 1;
  }

  .error-container .error-message {
    color: var(--text);
    font-size: var(--font-size-xl);
    font-weight: 700;
    line-height: 1.5;
  }

  .error-container .retry-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-sm);
    min-height: var(--touch-min);
    padding: var(--space-sm) var(--space-xl);
    background: var(--primary);
    color: white;
    border: none;
    border-radius: var(--radius-full);
    font-size: var(--font-size-lg);
    font-weight: 600;
    font-family: var(--font-family);
    cursor: pointer;
    transition: background var(--transition-fast);
    touch-action: manipulation;
  }

  .error-container .retry-btn:active {
    background: var(--primary-hover);
  }

  .exercise-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    margin-top: 0;
  }

  /* Results overlay */
  .results-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.7);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 200;
    padding: var(--space-lg);
    overflow-y: auto;
  }

  .results-card {
    background: var(--surface);
    border-radius: var(--radius-xl);
    padding: var(--space-2xl);
    text-align: center;
    max-width: 400px;
    width: 100%;
    box-shadow: var(--shadow-lg);
    max-height: 90vh;
    overflow-y: auto;
    position: relative;
    z-index: 1;
  }

  .celebration-emoji {
    font-size: 4rem;
    line-height: 1;
    margin-bottom: var(--space-md);
  }

  .star-rating {
    font-size: 2.5rem;
    line-height: 1;
    letter-spacing: 0.25em;
    margin-bottom: var(--space-sm);
  }

  .results-title {
    font-size: var(--font-size-2xl);
    font-weight: 700;
    color: var(--text);
    margin-bottom: var(--space-lg);
  }

  .results-score {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-xs);
    margin-bottom: var(--space-sm);
  }

  .score-value {
    font-size: 4rem;
    font-weight: 800;
    line-height: 1;
  }

  .score-label {
    font-size: var(--font-size-base);
    color: var(--text-dim);
  }

  .encouragement {
    font-size: var(--font-size-xl);
    font-weight: 700;
    margin-bottom: var(--space-md);
  }

  .results-detail {
    color: var(--text-dim);
    font-size: var(--font-size-lg);
    margin-bottom: var(--space-lg);
  }

  /* Word breakdown */
  .word-breakdown {
    margin-bottom: var(--space-md);
    text-align: left;
  }

  .breakdown-title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    margin-bottom: var(--space-xs);
  }

  .correct-title {
    color: var(--success);
  }

  .incorrect-title {
    color: var(--error);
  }

  .word-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  .word-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    padding: 0.15rem 0.5rem;
    border-radius: 1rem;
    font-size: 0.8rem;
    font-weight: 500;
    border: none;
    cursor: pointer;
    font-family: var(--font-family);
    transition: opacity var(--transition-fast);
  }

  .word-chip:active {
    opacity: 0.7;
  }

  .word-chip.speaking {
    opacity: 0.6;
  }

  .correct-chip {
    background: rgba(16, 185, 129, 0.15);
    color: var(--success);
  }

  .incorrect-chip {
    background: rgba(239, 68, 68, 0.15);
    color: var(--error);
  }

  /* Actions */
  .results-actions {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    margin-top: var(--space-lg);
  }

  /* While an action handler is in flight (session swap pending). Matches the
     shared Button component's busy dimming. */
  .results-actions button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .repeat-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--touch-min);
    padding: var(--space-sm) var(--space-xl);
    background: var(--primary);
    color: white;
    border: none;
    border-radius: var(--radius-full);
    font-size: var(--font-size-lg);
    font-weight: 600;
    font-family: var(--font-family);
    cursor: pointer;
    transition: background var(--transition-fast);
    width: 100%;
  }

  .repeat-btn:active {
    background: var(--primary-hover);
  }

  .retry-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--touch-min);
    padding: var(--space-sm) var(--space-xl);
    background: var(--warning);
    color: white;
    border: none;
    border-radius: var(--radius-full);
    font-size: var(--font-size-lg);
    font-weight: 600;
    font-family: var(--font-family);
    cursor: pointer;
    transition: background var(--transition-fast);
    width: 100%;
  }

  .retry-btn:active {
    opacity: 0.8;
  }

  .results-close-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--touch-min);
    padding: var(--space-sm) var(--space-xl);
    background: var(--primary);
    color: white;
    border: none;
    border-radius: var(--radius-full);
    font-size: var(--font-size-lg);
    font-weight: 600;
    font-family: var(--font-family);
    cursor: pointer;
    transition: background var(--transition-fast);
    width: 100%;
  }

  .results-close-btn:active {
    background: var(--primary-hover);
  }

  /* Confetti */
  .confetti-container {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 201;
    overflow: hidden;
  }

  .confetti-piece {
    position: absolute;
    top: -10px;
    border-radius: 2px;
    animation: confettiFall linear both;
  }

  @keyframes confettiFall {
    0% {
      transform: translateY(0) rotate(0deg) scale(1);
      opacity: 1;
    }
    100% {
      transform: translateY(100vh) rotate(720deg) scale(0.3);
      opacity: 0;
    }
  }

  /* Exit confirmation dialog */
  .exit-dialog-body {
    font-size: var(--font-size-lg);
    color: var(--text-dim);
    line-height: 1.5;
    margin-bottom: var(--space-lg);
  }

  .exit-dialog-actions {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
  }
</style>
