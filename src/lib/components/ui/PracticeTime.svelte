<script lang="ts">
  /**
   * Total practice towards the next milestone, and the days practised this week.
   * It only ever informs: no target to miss, and nothing that goes down.
   */
  import { t } from '$lib/i18n';
  import {
    milestoneOf,
    practiceIn,
    totalPractice,
    weekOf,
    type PracticeByDay
  } from '$lib/engine/practice-time';
  import { formatDuration } from '$lib/utils/progress-helpers';
  import { dayKey } from '$lib/utils/day-key';
  import Card from './Card.svelte';
  import ProgressBar from './ProgressBar.svelte';

  let { byDay }: { byDay: PracticeByDay } = $props();

  // The app can stay open past midnight: look at the date again when it is back on screen.
  let now = $state(new Date());
  let today = $derived(dayKey(now));
  let week = $derived(weekOf(now));

  function refreshDate() {
    if (document.visibilityState === 'visible') now = new Date();
  }

  let total = $derived(totalPractice(byDay));
  let milestone = $derived(milestoneOf(total));

  // From the locale files, Monday first: Intl has no Basque in Chrome.
  let shortNames = $derived($t('progress.weekdays_short').split(' '));
  let names = $derived($t('progress.weekdays').split(' '));

  function dayLabel(day: string, i: number): string {
    const name = day === today ? $t('progress.today') : names[i];
    return byDay.has(day) ? $t('progress.day_practised', { day: name }) : name;
  }
</script>

<svelte:document onvisibilitychange={refreshDate} />

<div class="practice">
  <Card>
    <div class="block">
      <h2 class="title"><span aria-hidden="true">⏱️</span> {$t('progress.practice_time')}</h2>
      <p class="total">{formatDuration(total)}</p>
      {#if milestone.reached > 0}
        <div class="celebration">
          <span class="trophy" aria-hidden="true">🏆</span>
          <div class="celebration-text">
            <p class="celebration-title">
              {$t('progress.milestone_reached', { hours: String(milestone.reachedHours) })}
            </p>
            <p>{$t('progress.milestones_count', { count: String(milestone.reached) })}</p>
          </div>
        </div>
      {/if}
      <ProgressBar
        value={milestone.percent}
        label={$t('progress.next_milestone', { hours: String(milestone.nextHours) })}
      />
    </div>
  </Card>

  <Card>
    <div class="block">
      <h2 class="title"><span aria-hidden="true">🗓️</span> {$t('progress.this_week')}</h2>
      <p class="total">{formatDuration(practiceIn(byDay, week).ms)}</p>
      <ol class="week">
        {#each week as day, i}
          <li class="day" class:today={day === today}>
            <span class="sr-only">{dayLabel(day, i)}</span>
            <span class="mark" class:practised={byDay.has(day)} aria-hidden="true">
              {#if byDay.has(day)}✓{/if}
            </span>
            <span class="day-name" aria-hidden="true">
              {shortNames[i]}
            </span>
            {#if day === today}
              <span class="day-name" aria-hidden="true">{$t('progress.today')}</span>
            {/if}
          </li>
        {/each}
      </ol>
    </div>
  </Card>
</div>

<style>
  .practice {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-sm);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
  }

  .title {
    font-size: var(--font-size-xl);
    font-weight: 600;
    color: var(--text);
  }

  .total {
    font-size: var(--font-size-4xl);
    font-weight: 700;
    line-height: 1.1;
    color: var(--text);
  }

  .celebration {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-sm) var(--space-md);
    padding: var(--space-md);
    background: var(--surface-2);
    border-radius: var(--radius-md);
  }

  .trophy {
    font-size: 2.5rem;
    line-height: 1;
  }

  /* Beside the trophy, or below it when large text leaves too little room */
  .celebration-text {
    flex: 1 1 10rem;
    min-width: 0;
    overflow-wrap: break-word;
  }

  .celebration-title {
    font-weight: 700;
  }

  .week {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    column-gap: var(--space-xs);
    list-style: none;
  }

  .day {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .mark {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    max-width: 2rem;
    aspect-ratio: 1;
    min-height: 0; /* or the check mark would stretch a small circle */
    border: 2px solid var(--text-dim);
    border-radius: 50%;
    font-size: 1rem;
    font-weight: 700;
    line-height: 1;
  }

  .mark.practised {
    background: var(--primary);
    border-color: var(--primary);
    color: var(--surface);
  }

  .today .mark {
    outline: 3px solid var(--text);
    outline-offset: 1px;
  }

  /* Names may be wider than their column. "Today" has a line of its own, so it
     can spread over its neighbours without touching their names. */
  .day-name {
    margin-top: var(--space-xs);
    white-space: nowrap;
    color: var(--text-dim);
  }

  .today .day-name {
    font-weight: 700;
    color: var(--text);
  }

  @media (min-width: 768px) {
    .title {
      font-size: var(--font-size-2xl);
    }

    .total {
      font-size: 3rem;
    }

    .mark {
      max-width: 2.5rem;
      font-size: 1.5rem;
    }
  }

  @media (min-width: 1024px) {
    .practice {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-md);
    }
  }
</style>
