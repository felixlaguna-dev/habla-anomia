<script lang="ts">
  import { Figure } from '$lib/components/exercises/shared';
  import { BONES } from '$lib/data/anatomy/bone-data';
  import { GEO_BANKS } from '$lib/data/geo/geo-data';
  import { highlightRegionIds } from '$lib/data/geo/geo-session';
  import { getExerciseMeta } from '$lib/exercises/registry';
  import type { FigureData } from '$lib/types/figure-types';
  import { regionIdsOf, viewsShowing } from '$lib/utils/figure';

  /** What the page needs of an entity, whichever bank it comes from. */
  type Entry = { id: string; name: string; kind: string; regions: (figure: FigureData) => string[] };
  type Subject = { title: string; accent: string; load: () => Promise<FigureData>; entries: Entry[] };

  // Capitals highlight the shape of their country or province, already listed.
  const geoEntries = (type: 'world-map' | 'spain-map'): Entry[] =>
    GEO_BANKS[type]
      .filter((e) => e.kind !== 'capital' && e.kind !== 'province-capital')
      .map((e) => ({
        id: e.id,
        name: e.names.es,
        kind: e.kind,
        regions: (figure) => highlightRegionIds(e, figure),
      }));

  const SUBJECTS: Record<string, Subject> = {
    skeleton: {
      title: 'Skeleton',
      accent: 'var(--primary)',
      load: () => import('$lib/data/anatomy/skeleton-paths').then((m) => m.SKELETON_FIGURE),
      entries: BONES.map((b) => ({
        id: b.id,
        name: b.names.es,
        kind: `tier ${b.difficulty}`,
        regions: (figure) => regionIdsOf(b.regionId, figure),
      })),
    },
    world: {
      title: 'World',
      accent: getExerciseMeta('world-map')!.color,
      load: () => import('$lib/data/geo/geo-paths-world').then((m) => m.GEO_MAP_WORLD),
      entries: geoEntries('world-map'),
    },
    spain: {
      title: 'Spain',
      accent: getExerciseMeta('spain-map')!.color,
      load: () => import('$lib/data/geo/geo-paths-spain').then((m) => m.GEO_MAP_SPAIN),
      entries: geoEntries('spain-map'),
    },
  };

  const LABEL = 'Figure with a highlighted region';
  const WHOLE = 'whole figure';
  const TILES = 4;
  /** Every figure holds its whole drawing, so a page of them stays small. */
  const PAGE_SIZE = 12;

  let subjectId = $state('skeleton');
  let subject = $derived(SUBJECTS[subjectId]);
  let figure = $state<FigureData | null>(null);
  let searchQuery = $state('');
  let kindFilter = $state('all');
  let viewFilter = $state('all');
  let pageIndex = $state(0);
  let firstTile = $state(0);

  $effect(() => {
    let current = true;
    figure = null;
    subject.load().then((loaded) => {
      if (current) figure = loaded;
    });
    return () => (current = false);
  });

  let kinds = $derived([...new Set(subject.entries.map((e) => e.kind))]);
  let views = $derived(Object.keys(figure?.views ?? {}));
  const viewsOf = (entry: Entry) => (figure ? viewsShowing(entry.regions(figure), figure) : []);

  let filtered = $derived(subject.entries.filter((e) => {
    if (kindFilter !== 'all' && e.kind !== kindFilter) return false;
    if (viewFilter !== 'all' && !viewsOf(e).includes(viewFilter)) return false;
    const q = searchQuery.toLowerCase();
    return e.name.toLowerCase().includes(q) || e.id.includes(q);
  }));
  let pageCount = $derived(Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  let shown = $derived(filtered.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE));

  let tileView = $derived(viewFilter === 'all' ? undefined : viewFilter);
  let tiles = $derived(
    Array.from({ length: Math.min(TILES, filtered.length) }, (_, i) => filtered[(firstTile + i) % filtered.length])
  );

  function resetPosition() {
    pageIndex = 0;
    firstTile = 0;
  }

  function resetFilters() {
    searchQuery = '';
    kindFilter = 'all';
    viewFilter = 'all';
    resetPosition();
  }
</script>

<svelte:head>
  <title>🦴 Figure Review · Habla Anomia</title>
</svelte:head>

<div class="admin-page">
  <header class="admin-header">
    <h1>🦴 Figure Review</h1>
    <p class="subtitle">Secret admin page — check every highlight on the maps and the skeleton</p>
  </header>

  <div class="filters">
    <select bind:value={subjectId} onchange={resetFilters} class="field" aria-label="Figure">
      {#each Object.entries(SUBJECTS) as [id, { title }] (id)}
        <option value={id}>{title}</option>
      {/each}
    </select>
    <select bind:value={kindFilter} onchange={resetPosition} class="field" aria-label="Kind">
      <option value="all">All kinds</option>
      {#each kinds as kind (kind)}
        <option value={kind}>{kind}</option>
      {/each}
    </select>
    <select bind:value={viewFilter} onchange={resetPosition} class="field" aria-label="View">
      <option value="all">All views</option>
      {#each views as id (id)}
        <option value={id}>{id}</option>
      {/each}
    </select>
    <input
      type="text"
      placeholder="Search name, id..."
      bind:value={searchQuery}
      oninput={resetPosition}
      class="field search-input"
    />
  </div>

  {#if filtered.length === 0}
    <p class="empty-state">Nothing matches your filters.</p>
  {:else if figure}
    <section class="tiles-section">
      <div class="section-bar">
        <h2>Tiles ({tileView ?? WHOLE})</h2>
        <button class="bar-btn" onclick={() => (firstTile = (firstTile + TILES) % filtered.length)}>
          Next four
        </button>
      </div>
      <div class="tiles">
        {#each tiles as entry (entry.id)}
          <figure>
            <Figure
              {figure}
              highlight={entry.regions(figure)}
              view={tileView}
              figureLabel={LABEL}
              accent={subject.accent}
            />
            <figcaption>{entry.name}</figcaption>
          </figure>
        {/each}
      </div>
    </section>

    <div class="section-bar">
      <h2>{filtered.length} entities</h2>
      <button class="bar-btn" disabled={pageIndex === 0} onclick={() => pageIndex--}>Previous</button>
      <span>{pageIndex + 1} / {pageCount}</span>
      <button class="bar-btn" disabled={pageIndex + 1 >= pageCount} onclick={() => pageIndex++}>Next</button>
    </div>
    {#each shown as entry (entry.id)}
      <section class="entry" data-entity={entry.id}>
        <h3>{entry.name} <code>{entry.id}</code></h3>
        <div class="figures">
          {#each [...viewsOf(entry), undefined] as view (view)}
            <figure>
              <Figure
                {figure}
                highlight={entry.regions(figure)}
                {view}
                figureLabel={LABEL}
                accent={subject.accent}
              />
              <figcaption>{view ?? WHOLE}</figcaption>
            </figure>
          {/each}
        </div>
      </section>
    {/each}
  {/if}
</div>

<style>
  .admin-page {
    max-width: 1400px;
    margin: 0 auto;
    padding: 1rem 0 6rem;
  }

  .admin-header {
    margin-bottom: 1rem;
  }

  h1 {
    font-size: 1.5rem;
    font-weight: 700;
  }

  h2 {
    font-size: 1rem;
  }

  h3 {
    font-size: 0.95rem;
    margin-bottom: 0.25rem;
  }

  .subtitle,
  figcaption,
  code {
    color: var(--text-dim);
    font-size: 0.8rem;
  }

  .filters,
  .section-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }

  .field,
  .bar-btn {
    min-height: var(--touch-min);
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--surface);
    color: var(--text);
    font-size: 0.9rem;
    font-family: inherit;
  }

  .bar-btn {
    cursor: pointer;
  }

  .bar-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .search-input {
    flex: 1;
    min-width: 160px;
  }

  .tiles-section {
    margin-bottom: 1.5rem;
  }

  /* Four options as a phone shows them: two columns of about 155 px. */
  .tiles {
    --figure-min-height: 0;
    --figure-max-height: 184px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 155px));
    gap: 0.5rem;
  }

  .entry {
    margin-bottom: 1.5rem;
  }

  /* As wide as the exercises draw a figure on a 360 px phone. */
  .figures {
    display: grid;
    grid-template-columns: repeat(auto-fill, min(100%, 312px));
    gap: 0.75rem;
  }

  .empty-state {
    text-align: center;
    padding: 3rem;
    color: var(--text-dim);
  }
</style>
