<script lang="ts">
  // One multiple-choice option. The answer is a single button; the speak
  // affordance is a SIBLING button inside the wrapper div — no nested buttons,
  // which keeps the HTML valid (fixes the svelte-check a11y warning).
  import type { Snippet } from 'svelte';
  import type { CardState } from '$lib/utils/exercise-helpers';
  import { t } from '$lib/i18n';
  import SpeakButton from './SpeakButton.svelte';

  type Props = {
    text: string;
    /** Shown instead of the text, which then only names the option. */
    drawing?: Snippet;
    state?: CardState;
    disabled?: boolean;
    speakEnabled?: boolean;
    isSpeaking?: boolean;
    onselect?: () => void;
    onspeak?: (text: string) => void;
  };

  let {
    text,
    drawing,
    state = 'default',
    disabled = false,
    speakEnabled = false,
    isSpeaking = false,
    onselect,
    onspeak,
  }: Props = $props();
</script>

<div
  class="option-card"
  class:default={state === 'default'}
  class:selected={state === 'selected'}
  class:correct={state === 'correct'}
  class:incorrect={state === 'incorrect'}
  class:crossed={state === 'crossed'}
  class:answer={state === 'answer'}
  class:drawn={!!drawing}
  class:silent={!speakEnabled && !drawing}
>
  <button
    type="button"
    class="option-button"
    {disabled}
    aria-label={text}
    onclick={() => onselect?.()}
  >
    {#if drawing}
      {@render drawing()}
    {:else}
      <span class="option-text">{text}</span>
    {/if}
  </button>
  {#if speakEnabled && !drawing}
    <SpeakButton
      size="inline"
      {disabled}
      {isSpeaking}
      label={$t('common.listen')}
      onclick={() => onspeak?.(text)}
    />
  {/if}
  {#if state === 'crossed'}
    <svg class="cross" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
  {/if}
</div>

<style>
  .option-card {
    position: relative;
    display: flex;
    align-items: stretch;
    max-width: 100%;
    background: var(--surface, #f9fafb);
    border: 3px solid var(--border, #e5e7eb);
    border-radius: var(--radius-lg, 16px);
    transition: all var(--transition-fast, 0.15s);
  }

  .option-button {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-sm, 8px);
    min-height: 56px;
    padding: var(--space-xs, 4px) var(--space-sm, 8px);
    font-size: var(--font-size-lg, 20px);
    font-weight: 600;
    font-family: var(--font-family, sans-serif);
    color: var(--text, #1f2937);
    background: transparent;
    border: none;
    text-align: center;
    line-height: 1.4;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
  }

  /* Names wrap between words. A single word is broken only when it is wider than
     the whole screen; it never runs past the edge of the card. */
  .option-text {
    font-size: var(--font-size-lg, 20px);
    line-height: 1.25;
    overflow-wrap: break-word;
    min-width: 0;
  }

  .option-card:has(.option-button:hover:not(:disabled)) {
    border-color: var(--primary, #3b82f6);
    background: var(--primary-light, #eff6ff);
    box-shadow: var(--shadow-md);
  }

  .option-card:has(.option-button:active:not(:disabled)) {
    transform: scale(0.98);
  }

  .option-card.selected {
    border-color: var(--primary, #3b82f6);
    background: var(--primary-light, #eff6ff);
  }

  .option-card.correct {
    border-color: var(--success, #22c55e);
    background: var(--success, #22c55e);
    color: #fff;
    animation: correctPulse 0.6s ease;
  }

  .option-card.correct .option-button {
    color: #fff;
  }

  .option-card.incorrect {
    border-color: var(--error, #ef4444);
    background: rgba(239, 68, 68, 0.1);
    animation: shake 0.5s ease-in-out;
  }

  /* Room for the cross where there is no listen button. */
  .option-card.silent .option-button {
    padding-inline: 2rem;
  }

  /* Out of play: a cross in the place of the listen button, a line through the
     word and a dashed, sunken card. Like `answer`, it changes no size: the other
     options must stay where they are. */
  .option-card.crossed {
    border-style: dashed;
    background: transparent;
  }

  .option-card.crossed .option-button {
    color: var(--text-dim);
  }

  .option-card.crossed .option-text {
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }

  .option-card.crossed :global(.speak-btn) {
    visibility: hidden;
  }

  .cross {
    position: absolute;
    right: var(--space-sm, 8px);
    top: calc(50% - 0.625rem);
    width: 1.25rem;
    height: 1.25rem;
    fill: none;
    stroke: var(--text-dim);
    stroke-width: 3;
    stroke-linecap: round;
  }

  /* A drawing fills its card, and the cross goes right over it. */
  .option-card.drawn {
    overflow: hidden;
  }

  .option-card.drawn .option-button {
    padding: 0;
  }

  .option-card.drawn.crossed .option-button {
    opacity: 0.4;
  }

  .option-card.drawn .cross {
    inset: 0;
    margin: auto;
    width: 4.5rem;
    height: 4.5rem;
    stroke: var(--text);
    stroke-width: 2.5;
  }

  /* The one to tap: a double-width outline. */
  .option-card.answer {
    border-color: var(--success);
    box-shadow: 0 0 0 3px var(--success);
  }

  .option-button:disabled {
    cursor: default;
  }

  .option-button:focus-visible {
    outline: 3px solid var(--primary-light, #93c5fd);
    outline-offset: 2px;
  }

  /* Tablet: taller option buttons with comfortable padding */
  @media (min-width: 768px) {
    .option-card {
      min-height: 72px;
    }

    .option-button {
      min-height: 64px;
      padding: var(--space-sm, 8px);
      font-size: var(--font-size-xl, 24px);
    }

    .option-text {
      font-size: var(--font-size-xl, 24px);
    }
  }

  @keyframes correctPulse {
    0% {
      transform: scale(1);
    }
    50% {
      transform: scale(1.03);
    }
    100% {
      transform: scale(1);
    }
  }

  @keyframes shake {
    0%,
    100% {
      transform: translateX(0);
    }
    20% {
      transform: translateX(-8px);
    }
    40% {
      transform: translateX(8px);
    }
    60% {
      transform: translateX(-4px);
    }
    80% {
      transform: translateX(4px);
    }
  }
</style>
