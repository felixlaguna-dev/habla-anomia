<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { t } from '$lib/i18n';
  import { Button, Card, ChipGroup, Modal, Toast } from '$lib/components/ui';
  import { deletePerson, getPeople, newPersonId, savePerson } from '$lib/db';
  import type { Person } from '$lib/types';

  /** Longest side kept of a photo: enough for a face on a phone, small in the database. */
  const MAX_PHOTO_SIDE = 800;

  let people = $state<Person[]>([]);
  /** Object URLs of the people's photos, by id, for the list. */
  let photos: Record<string, string> = {};

  // The form: adding a new person, or editing one already in the deck.
  let editingId = $state<string | null>(null);
  let name = $state('');
  let relation = $state('');
  let sex = $state<string>('');
  let photo = $state<Blob | null>(null);
  let preview = $state<string | null>(null);
  let error = $state<string | null>(null);
  let saving = $state(false);
  let fileInput = $state<HTMLInputElement>();

  let removing = $state<Person | null>(null);
  let toast = $state<{ id: number; message: string; type: 'success' | 'error' } | null>(null);

  const sexOptions = $derived([
    { value: 'f', label: $t('people.sex_f') },
    { value: 'm', label: $t('people.sex_m') },
    { value: '', label: $t('people.sex_any') },
  ]);

  function showToast(message: string, type: 'success' | 'error' = 'success') {
    toast = { id: Date.now() + Math.random(), message, type };
  }

  async function load() {
    people = await getPeople();
    for (const person of people) {
      photos[person.id] ??= URL.createObjectURL(person.photo);
    }
  }

  onMount(load);

  function setPreview(blob: Blob | null) {
    if (preview) URL.revokeObjectURL(preview);
    preview = blob ? URL.createObjectURL(blob) : null;
  }

  /** A photo ready to keep: at most MAX_PHOTO_SIDE px on its longest side, as JPEG. */
  async function shrink(file: Blob): Promise<Blob> {
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
      if (scale === 1 && file.size < 400_000) return file;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const shrunk = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      return shrunk ?? file;
    } catch {
      return file;
    }
  }

  async function onPhotoChosen(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const blob = await shrink(file);
    photo = blob;
    setPreview(blob);
    error = null;
  }

  function resetForm() {
    editingId = null;
    name = '';
    relation = '';
    sex = '';
    photo = null;
    setPreview(null);
    error = null;
    if (fileInput) fileInput.value = '';
  }

  function startEdit(person: Person) {
    editingId = person.id;
    name = person.name;
    relation = person.relation;
    sex = person.sex ?? '';
    photo = person.photo;
    setPreview(person.photo);
    error = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit() {
    if (saving) return;
    if (!name.trim()) return void (error = $t('people.missing_name'));
    if (!relation.trim()) return void (error = $t('people.missing_relation'));
    if (!photo) return void (error = $t('people.missing_photo'));
    error = null;
    saving = true;
    try {
      const existing = people.find((p) => p.id === editingId);
      const person: Person = {
        id: editingId ?? newPersonId(),
        name: name.trim(),
        relation: relation.trim(),
        ...(sex === 'f' || sex === 'm' ? { sex } : {}),
        photo,
        created_at: existing?.created_at ?? Date.now(),
      };
      await savePerson(person);
      if (existing) {
        URL.revokeObjectURL(photos[person.id]);
        delete photos[person.id];
      }
      resetForm();
      await load();
      showToast($t('people.saved'));
    } catch (e) {
      console.error('Saving a person failed:', e);
      error = $t('people.error');
    } finally {
      saving = false;
    }
  }

  async function confirmRemove() {
    const person = removing;
    removing = null;
    if (!person) return;
    try {
      await deletePerson(person.id);
      if (photos[person.id]) {
        URL.revokeObjectURL(photos[person.id]);
        delete photos[person.id];
      }
      if (editingId === person.id) resetForm();
      await load();
      showToast($t('people.removed'));
    } catch (e) {
      console.error('Removing a person failed:', e);
      showToast($t('people.error'), 'error');
    }
  }
</script>

<svelte:head>
  <title>{$t('people.title')} · {$t('app.name')}</title>
</svelte:head>

<main class="people-page">
  <header class="page-header fade-in">
    <button type="button" class="back-btn" onclick={() => goto(`${base}/settings`)} aria-label={$t('common.back')}>
      ←
    </button>
    <h1 class="page-title">{$t('people.title')}</h1>
  </header>

  <Card>
    <p class="intro">{$t('people.intro')}</p>
    <p class="helper-note">{$t('people.for_helper')}</p>
  </Card>

  <Card>
    <form class="person-form" onsubmit={(event) => { event.preventDefault(); submit(); }}>
      <h2 class="form-title">{$t(editingId ? 'people.edit' : 'people.add')}</h2>

      <div class="photo-row">
        <div class="photo-slot" class:has-photo={!!preview}>
          {#if preview}
            <img src={preview} alt="" class="photo-preview" />
          {:else}
            <span class="photo-placeholder" aria-hidden="true">📷</span>
          {/if}
        </div>
        <div class="photo-controls">
          <label class="field-label" for="person-photo">{$t('people.photo_label')}</label>
          <input
            id="person-photo"
            bind:this={fileInput}
            class="file-input"
            type="file"
            accept="image/*"
            onchange={onPhotoChosen}
          />
          <Button variant="secondary" size="lg" onclick={() => fileInput?.click()}>
            {$t(preview ? 'people.change_photo' : 'people.choose_photo')}
          </Button>
        </div>
      </div>

      <label class="field-label" for="person-name">{$t('people.name_label')}</label>
      <input
        id="person-name"
        class="text-input"
        type="text"
        autocomplete="off"
        placeholder={$t('people.name_placeholder')}
        bind:value={name}
      />

      <label class="field-label" for="person-relation">{$t('people.relation_label')}</label>
      <input
        id="person-relation"
        class="text-input"
        type="text"
        autocomplete="off"
        placeholder={$t('people.relation_placeholder')}
        bind:value={relation}
      />

      <span class="field-label">{$t('people.sex_label')}</span>
      <ChipGroup options={sexOptions} selectedValue={sex} onchange={(value) => (sex = value)} />

      {#if error}
        <p class="form-error" role="alert">{error}</p>
      {/if}

      <div class="form-actions">
        {#if editingId}
          <Button variant="secondary" size="lg" onclick={resetForm}>{$t('people.cancel')}</Button>
        {/if}
        <Button variant="primary" size="lg" disabled={saving} onclick={() => submit()}>
          {$t(editingId ? 'people.save' : 'people.add')}
        </Button>
      </div>
    </form>
  </Card>

  <section class="deck" aria-label={$t('people.title')}>
    {#if people.length === 0}
      <Card>
        <p class="empty">{$t('people.empty')}</p>
      </Card>
    {:else}
      {#each people as person (person.id)}
        <Card>
          <div class="person-row">
            {#if photos[person.id]}
              <img src={photos[person.id]} alt="" class="thumb" />
            {/if}
            <div class="person-text">
              <p class="person-name">{person.name}</p>
              <p class="person-relation">{person.relation}</p>
            </div>
            <div class="person-actions">
              <Button variant="secondary" size="lg" onclick={() => startEdit(person)} aria-label={`${$t('people.edit')}: ${person.name}`}>
                {$t('people.edit')}
              </Button>
              <Button variant="secondary" size="lg" onclick={() => (removing = person)} aria-label={`${$t('people.remove')}: ${person.name}`}>
                {$t('people.remove')}
              </Button>
            </div>
          </div>
        </Card>
      {/each}
    {/if}
    <p class="privacy">{$t('people.privacy')}</p>
  </section>
</main>

<Modal open={removing !== null} title={$t('people.remove_title')} onclose={() => (removing = null)}>
  <div class="modal-body">
    <p class="modal-message"><strong>{removing?.name}</strong></p>
    <p class="modal-message">{$t('people.remove_body')}</p>
    <div class="modal-buttons">
      <Button variant="secondary" size="lg" onclick={() => (removing = null)}>
        {$t('people.cancel')}
      </Button>
      <Button variant="danger" size="lg" onclick={confirmRemove}>
        {$t('people.remove_confirm')}
      </Button>
    </div>
  </div>
</Modal>

{#if toast}
  <Toast message={toast.message} type={toast.type} ondismiss={() => (toast = null)} />
{/if}

<style>
  .people-page {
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

  .helper-note {
    color: var(--text-dim);
    line-height: 1.4;
  }

  .person-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
  }

  .form-title {
    font-size: var(--font-size-xl);
    font-weight: 700;
    margin-bottom: var(--space-xs);
  }

  .photo-row {
    display: flex;
    align-items: center;
    gap: var(--space-md);
    margin-bottom: var(--space-sm);
  }

  .photo-slot {
    width: 112px;
    height: 112px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-2);
    border: 2px dashed var(--border);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }

  .photo-slot.has-photo {
    border-style: solid;
  }

  .photo-preview {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .photo-placeholder {
    font-size: 2.2rem;
  }

  .photo-controls {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-xs);
    min-width: 0;
  }

  .file-input {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
  }

  .field-label {
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: var(--text-dim);
    margin-top: var(--space-sm);
  }

  .text-input {
    min-height: 56px;
    padding: var(--space-sm) var(--space-md);
    font-size: var(--font-size-lg);
    font-family: var(--font-family);
    color: var(--text);
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: var(--radius-md);
    width: 100%;
  }

  .text-input:focus-visible {
    outline: 3px solid var(--primary);
    outline-offset: 2px;
  }

  .form-error {
    color: var(--error);
    font-weight: 600;
    margin-top: var(--space-xs);
  }

  .form-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-sm);
    margin-top: var(--space-md);
  }

  .deck {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
  }

  .empty {
    color: var(--text-dim);
    text-align: center;
  }

  .person-row {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .thumb {
    width: 72px;
    height: 72px;
    flex: none;
    object-fit: cover;
    border-radius: var(--radius-md);
    border: 2px solid var(--border);
  }

  .person-text {
    flex: 1 1 8rem;
    min-width: 0;
  }

  .person-name {
    font-size: var(--font-size-lg);
    font-weight: 700;
    color: var(--text);
    overflow-wrap: break-word;
  }

  .person-relation {
    color: var(--text-dim);
    overflow-wrap: break-word;
  }

  .person-actions {
    display: flex;
    gap: var(--space-xs);
  }

  .privacy {
    color: var(--text-dim);
    font-size: var(--font-size-sm);
    text-align: center;
    margin-top: var(--space-sm);
  }

  .modal-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
  }

  .modal-buttons {
    display: flex;
    gap: var(--space-sm);
    justify-content: flex-end;
    margin-top: var(--space-sm);
  }

  @media (min-width: 768px) {
    .people-page {
      padding-top: var(--space-lg);
    }
  }
</style>
