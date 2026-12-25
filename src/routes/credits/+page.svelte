<script lang="ts">
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { t } from '$lib/i18n';
  import { Card } from '$lib/components/ui';
  import { FAMOUS } from '$lib/data/people/famous';
  import { ACTION_PHOTO_CREDITS } from '$lib/data/actions/credits';

  const ISSUES_URL = 'https://github.com/felixlaguna-dev/habla-anomia/issues';
</script>

<svelte:head>
  <title>{$t('credits.title')} · {$t('app.name')}</title>
</svelte:head>

<main class="credits-page">
  <header class="page-header">
    <button type="button" class="back-btn" onclick={() => goto(`${base}/about`)} aria-label={$t('common.back')}>
      ←
    </button>
    <h1 class="page-title">{$t('credits.title')}</h1>
  </header>

  <Card>
    <p class="intro">{$t('credits.intro')}</p>
    <p class="removal">
      {$t('credits.removal')}
      <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">{$t('credits.removal_link')}</a>
    </p>
  </Card>

  <ul class="credit-list">
    {#each FAMOUS as person (person.id)}
      <li class="credit-row">
        <p class="credit-name">{person.name}</p>
        <p class="credit-line">{$t('credits.by', { author: person.credit.author })}</p>
        <p class="credit-line">{$t('credits.licence', { licence: person.credit.licence })}</p>
        <a class="credit-link" href={person.credit.page} target="_blank" rel="noopener noreferrer">
          {$t('credits.source')}
        </a>
      </li>
    {/each}
  </ul>

  <h2 class="section-title">{$t('credits.actions_title')}</h2>
  <ul class="credit-list">
    {#each ACTION_PHOTO_CREDITS as photo (photo.id)}
      <li class="credit-row">
        <p class="credit-name">{photo.word}</p>
        <p class="credit-line">{$t('credits.by', { author: photo.author })}</p>
        <p class="credit-line">{$t('credits.licence', { licence: photo.licence })}</p>
        <a class="credit-link" href={photo.page} target="_blank" rel="noopener noreferrer">
          {$t('credits.source')}
        </a>
      </li>
    {/each}
  </ul>
</main>

<style>
  .credits-page {
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
    max-width: 720px;
    margin: 0 auto;
    padding: var(--space-md) var(--space-sm) var(--space-2xl);
    width: 100%;
  }

  .page-header {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
  }

  .back-btn {
    min-width: 56px;
    min-height: 56px;
    border: 2px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--surface);
    color: var(--text);
    font-size: var(--font-size-lg);
    cursor: pointer;
  }

  .page-title {
    font-size: var(--font-size-2xl);
    font-weight: 800;
    color: var(--text);
  }

  .intro {
    font-size: var(--font-size-lg);
    color: var(--text);
    margin-bottom: var(--space-xs);
  }

  .removal {
    color: var(--text-dim);
    line-height: 1.4;
  }

  .removal a {
    color: var(--primary);
  }

  .section-title {
    margin: var(--space-md) 0 0;
    font-size: var(--font-size-xl);
    font-weight: 800;
    color: var(--text);
  }

  .credit-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
  }

  .credit-row {
    padding: var(--space-sm) var(--space-md);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
  }

  .credit-name {
    font-weight: 700;
    font-size: var(--font-size-lg);
    color: var(--text);
  }

  .credit-line {
    color: var(--text-dim);
    font-size: var(--font-size-sm);
  }

  .credit-link {
    display: inline-block;
    padding: var(--space-xs) 0;
    color: var(--primary);
    font-size: var(--font-size-sm);
    overflow-wrap: anywhere;
  }
</style>
