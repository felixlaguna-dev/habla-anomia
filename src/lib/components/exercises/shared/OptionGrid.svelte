<script lang="ts">
  // Renders 2-4 answer options as OptionCards: words, or whatever `draw` draws.
  import type { Snippet } from 'svelte';
  import type { CardState } from '$lib/utils/exercise-helpers';
  import OptionCard from './OptionCard.svelte';

  type Props = {
    /** The name of each option: what it shows, unless it is drawn. */
    options: readonly string[];
    states: readonly CardState[];
    /** Draws the option of this index in the place of its name. */
    draw?: Snippet<[number]>;
    disabled?: boolean;
    speakEnabled?: boolean;
    isSpeaking?: boolean;
    /** Two options per row; one that is too wide for half a row takes a whole one. */
    twoColumns?: boolean;
    onselect: (index: number) => void;
    onspeak?: (text: string) => void;
  };

  let {
    options,
    states,
    draw,
    disabled = false,
    speakEnabled = false,
    isSpeaking = false,
    twoColumns = false,
    onselect,
    onspeak,
  }: Props = $props();
</script>

<div class="options-grid" class:two-col={twoColumns} class:drawn={!!draw}>
  {#each options as option, i}
    {#snippet drawing()}{@render draw?.(i)}{/snippet}
    <OptionCard
      text={option}
      state={states[i]}
      drawing={draw && drawing}
      disabled={disabled || states[i] === 'crossed'}
      {speakEnabled}
      {isSpeaking}
      onselect={() => onselect(i)}
      {onspeak}
    />
  {/each}
</div>

<style>
  .options-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: var(--space-sm, 8px);
    width: 100%;
  }

  /* Drawings share the height the exercise gives them (--drawings-height):
     two columns whether there are four options or three, which leaves the last
     cell empty. All are equally tall, whatever they show, so nothing moves and
     they can be compared; and no tile is drawn smaller than the room the foils
     were chosen for (SMALLEST_TILE in utils/figure.ts) — a single column of
     three was twice as short with the largest text. */
  .options-grid.drawn {
    --rows: 2;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    --gaps: (var(--rows) - 1) * var(--space-sm, 8px);
    --card-height: calc((var(--drawings-height) - var(--gaps)) / var(--rows));
    grid-auto-rows: var(--card-height);
    /* The card is the frame: a figure fills it, less its border and padding. */
    --figure-border: none;
    --figure-min-height: calc(var(--card-height) - 6px);
    --figure-max-height: calc(var(--card-height) - 6px - 2 * var(--space-sm, 8px));
  }

  /* Halves the height four options take. Flex, not grid: a card is never
     narrower than its longest word, so at large text sizes a long word gets a
     row of its own instead of being clipped. */
  .options-grid.two-col {
    display: flex;
    flex-wrap: wrap;
  }

  .options-grid.two-col > :global(*) {
    flex: 1 1 calc(50% - var(--space-sm, 8px));
  }
</style>
