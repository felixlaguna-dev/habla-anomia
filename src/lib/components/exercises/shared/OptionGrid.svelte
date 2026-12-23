<script lang="ts">
  // Renders 2-4 answer options as OptionCards. Card visual state is derived
  // centrally via getCardState so every exercise scores feedback the same way.
  import OptionCard from './OptionCard.svelte';
  import { getCardState, type FeedbackState } from '$lib/utils/exercise-helpers';

  type Props = {
    options: string[];
    feedbackState: FeedbackState;
    selectedIndex: number | null;
    correctIndex: number;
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
    feedbackState,
    selectedIndex,
    correctIndex,
    disabled = false,
    speakEnabled = false,
    isSpeaking = false,
    twoColumns = false,
    onselect,
    onspeak,
  }: Props = $props();
</script>

<div class="options-grid" class:two-col={twoColumns}>
  {#each options as option, i}
    <OptionCard
      text={option}
      state={getCardState(i, feedbackState, selectedIndex, correctIndex)}
      {disabled}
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
