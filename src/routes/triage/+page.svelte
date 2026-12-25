<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { t } from '$lib/i18n';
  import { Button, Card, ProgressBar } from '$lib/components/ui';
  import { FAMOUS } from '$lib/data/people/famous';
  import { saveTriage, type TriageAnswer } from '$lib/exercises/famous-triage';
  import { resolveImageUrl } from '$lib/utils/paths';

  // One face at a time over the whole deck; the answers are kept here until the
  // end, then saved together.
  let index = $state(0);
  let answers = $state<Record<string, TriageAnswer>>({});
  let revealed = $state(false);
  let finished = $state(false);
  let saving = $state(false);

  const person = $derived(FAMOUS[index]);
  const total = FAMOUS.length;
  const counts = $derived({
    tip: Object.values(answers).filter((a) => a === 'tip').length,
    known: Object.values(answers).filter((a) => a === 'known').length,
    unknown: Object.values(answers).filter((a) => a === 'unknown').length,
  });

  onMount(() => {
    // A triage always starts over: the patient sees every face again.
    window.scrollTo({ top: 0 });
  });

  async function answer(choice: TriageAnswer) {
    if (revealed) return;
    answers = { ...answers, [person.id]: choice };
    revealed = true;
  }

  async function next() {
    if (!revealed) return;
    if (index < total - 1) {
      index++;
      revealed = false;
      window.scrollTo({ top: 0 });
      return;
    }
    saving = true;
    // A state proxy cannot be cloned into IndexedDB: save a plain copy.
    await saveTriage($state.snapshot(answers));
    saving = false;
    finished = true;
  }

  function restart() {
    index = 0;
    answers = {};
    revealed = false;
    finished = false;
    window.scrollTo({ top: 0 });
  }
</script>

<svelte:head>
  <title>{$t('triage.title')} · {$t('app.name')}</title>
</svelte:head>

<main class="triage-page">
  {#if finished}
    <Card>
      <div class="done">
        <h1 class="done-title">{$t('triage.done_title')}</h1>
        <p class="done-tip">
          {$t(counts.tip === 1 ? 'triage.done_tip_one' : 'triage.done_tip_many', { count: String(counts.tip) })}
        </p>
        {#if counts.tip === 0}
          <p class="done-note">{$t('triage.done_none')}</p>
        {/if}
        <p class="done-counts">{$t('triage.done_known', { count: String(counts.known) })} {$t('triage.done_unknown', { count: String(counts.unknown) })}</p>
        <div class="done-actions">
          {#if counts.tip > 0}
            <Button variant="primary" size="lg" fullWidth onclick={() => goto(`${base}/exercises/famous-faces`)}>
              {$t('triage.go_practise')}
            </Button>
          {/if}
          <Button variant="secondary" size="lg" fullWidth onclick={restart}>
            {$t('triage.repeat')}
          </Button>
        </div>
      </div>
    </Card>
  {:else if person}
    <header class="triage-header">
      <h1 class="page-title">{$t('triage.title')}</h1>
      <p class="intro">{$t('triage.intro')}</p>
    </header>

    <Card>
      <div class="progress-row">
        <ProgressBar
          value={((index + (revealed ? 1 : 0)) / total) * 100}
          label={$t('triage.progress', { current: String(index + 1), total: String(total) })}
        />
      </div>

      <div class="face-box">
        <img class="face" src={resolveImageUrl(person.photo)} alt="" />
      </div>

      {#if revealed}
        <p class="fact" role="status">{$t('triage.fact', { name: person.name, fact: person.fact })}</p>
        <div class="actions">
          <Button variant="primary" size="xl" fullWidth disabled={saving} onclick={next}>
            {$t('triage.next')}
          </Button>
        </div>
      {:else}
        <div class="actions">
          <Button variant="primary" size="lg" fullWidth onclick={() => answer('known')}>
            {$t('triage.knows_name')}
          </Button>
          <Button variant="secondary" size="lg" fullWidth onclick={() => answer('tip')}>
            {$t('triage.tip')}
          </Button>
          <Button variant="secondary" size="lg" fullWidth onclick={() => answer('unknown')}>
            {$t('triage.unknown')}
          </Button>
        </div>
      {/if}
    </Card>
  {/if}
</main>

<style>
  .triage-page {
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
    max-width: 560px;
    margin: 0 auto;
    padding: var(--space-md) var(--space-sm) var(--space-2xl);
    width: 100%;
  }

  .page-title {
    font-size: var(--font-size-2xl);
    font-weight: 800;
    color: var(--text);
    text-align: center;
    margin-bottom: var(--space-xs);
  }

  .intro {
    color: var(--text-dim);
    line-height: 1.4;
    text-align: center;
  }

  .progress-row {
    margin-bottom: var(--space-sm);
  }

  .face-box {
    width: 100%;
    height: min(42dvh, 320px);
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-2);
    border-radius: var(--radius-lg);
    overflow: hidden;
    margin-bottom: var(--space-md);
  }

  .face {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }

  .fact {
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--text);
    text-align: center;
    line-height: 1.35;
    margin-bottom: var(--space-md);
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
  }

  .done {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-sm);
    text-align: center;
  }

  .done-title {
    font-size: var(--font-size-xl);
    font-weight: 800;
    color: var(--text);
  }

  .done-tip {
    font-size: var(--font-size-lg);
    font-weight: 700;
    color: var(--text);
  }

  .done-note,
  .done-counts {
    color: var(--text-dim);
  }

  .done-actions {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    margin-top: var(--space-sm);
  }
</style>
