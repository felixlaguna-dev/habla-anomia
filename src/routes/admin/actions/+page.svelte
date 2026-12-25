<script lang="ts">
  import { onMount } from 'svelte';
  import { ACTION_PHOTO_CREDITS } from '$lib/data/actions/credits';
  import { WORDS_ES } from '$lib/data/words-es';
  import { resolveImageUrl } from '$lib/utils/paths';

  // The owner's checklist: each bundled action photo beside its verb and its
  // cue, confirmed once. Kept on this device only; it changes nothing in the bank.
  const KEY = 'admin-action-photos-confirmed';

  const cueOf = (id: string) => WORDS_ES.find((w) => w.id === id)?.action;

  let confirmed = $state<Set<string>>(new Set());
  let loaded = $state(false);

  onMount(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      if (Array.isArray(saved)) confirmed = new Set(saved.filter((id) => typeof id === 'string'));
    } catch {
      /* an unreadable list starts empty */
    }
    loaded = true;
  });

  function toggle(id: string) {
    const next = new Set(confirmed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    confirmed = next;
    try {
      localStorage.setItem(KEY, JSON.stringify([...next]));
    } catch {
      /* private mode: the checklist lives for this visit only */
    }
  }

  const pending = $derived(ACTION_PHOTO_CREDITS.filter((photo) => !confirmed.has(photo.id)).length);
</script>

<svelte:head>
  <title>Action Photos Review · Habla Anomia</title>
</svelte:head>

<main class="admin-page">
  <header class="admin-header">
    <h1>Action Photos Review</h1>
    <p class="subtitle">
      Confirm that each photo shows the action named beside it, clearly, with one subject and no
      text.
      {#if loaded}
        <strong>{pending} of {ACTION_PHOTO_CREDITS.length} pending.</strong>
      {/if}
    </p>
  </header>

  <ul class="photos">
    {#each ACTION_PHOTO_CREDITS as photo (photo.id)}
      {@const ok = confirmed.has(photo.id)}
      {@const cue = cueOf(photo.id)}
      <li class="photo-row" class:confirmed={ok}>
        <img class="thumb" src={resolveImageUrl(`/images/words/${photo.word}.webp`)} alt="" loading="lazy" />
        <div class="info">
          <p class="name">{photo.word} <span class="cue">{cue ? `${cue.who} · ${cue.what}` : ''}</span></p>
          <p class="credit">
            {photo.author} · {photo.licence} ·
            <a href={photo.page} target="_blank" rel="noopener noreferrer">Commons</a>
          </p>
        </div>
        <button type="button" class="confirm" class:ok onclick={() => toggle(photo.id)} aria-pressed={ok}>
          {ok ? '✓ Confirmed' : 'Confirm photo'}
        </button>
      </li>
    {/each}
  </ul>
</main>

<style>
  .admin-page {
    max-width: 900px;
    margin: 0 auto;
    padding: 24px 16px 48px;
  }

  .admin-header h1 {
    font-size: 1.5rem;
    font-weight: 800;
    margin-bottom: 4px;
  }

  .subtitle {
    color: #555;
    margin-bottom: 16px;
  }

  .photos {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .photo-row {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 12px;
    border: 2px solid #ddd;
    border-radius: 12px;
    background: #fff;
  }

  .photo-row.confirmed {
    border-color: #16a34a;
    background: #f0fdf4;
  }

  .thumb {
    width: 88px;
    height: 88px;
    flex: none;
    object-fit: cover;
    border-radius: 8px;
    background: #eee;
  }

  .info {
    flex: 1 1 auto;
    min-width: 0;
  }

  .name {
    font-weight: 700;
    font-size: 1.05rem;
  }

  .cue {
    font-weight: 500;
    color: #666;
    font-size: 0.85rem;
  }

  .credit {
    color: #777;
    font-size: 0.8rem;
    overflow-wrap: anywhere;
  }

  .credit a {
    color: #2563eb;
  }

  .confirm {
    flex: none;
    min-height: 48px;
    padding: 8px 14px;
    border-radius: 10px;
    border: 2px solid #cbd5e1;
    background: #f8fafc;
    font-weight: 700;
    cursor: pointer;
  }

  .confirm.ok {
    border-color: #16a34a;
    background: #dcfce7;
    color: #166534;
  }
</style>
