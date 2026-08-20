<script lang="ts">
  // Map figure for the geography exercises: muted base regions with one
  // region (or group of regions) highlighted by fill + a contrasting thick
  // stroke + a slow thickness pulse — the highlight never relies on colour
  // alone and survives dark / high-contrast themes (the accent is an exercise
  // identity token, base shapes use theme surface tokens).
  //
  // All region paths are aria-hidden: an aria-label naming the region would
  // leak the answer. The figure carries only a neutral label ("mapa con una
  // zona resaltada"), passed by the caller.
  import type { GeoMapData } from '$lib/types/geo-types';

  type Props = {
    /** Path module (null while it dynamic-imports — shows a placeholder). */
    map: GeoMapData | null;
    /** Region ids to highlight; may span the main frame and insets. */
    highlight: string[];
    /** Neutral aria label — must NOT name the highlighted region. */
    figureLabel: string;
    /** Highlight colour (CSS var string). */
    accent?: string;
    loading?: boolean;
  };

  let { map, highlight, figureLabel, accent = 'var(--primary)', loading = false }: Props = $props();

  let highlightSet = $derived(new Set(highlight));
  let mainEntries = $derived(Object.entries(map?.regions ?? {}));
  let insets = $derived(map?.insets ?? []);
</script>

<div class="map-figure" style="--geo-accent: {accent}">
  {#if map}
    <svg
      viewBox={map.viewBox}
      role="img"
      aria-label={figureLabel}
      preserveAspectRatio="xMidYMid meet"
    >
      <g class="base" aria-hidden="true">
        {#each mainEntries as [id, d]}
          <path {d} />
        {/each}
      </g>
      <g class="hl" aria-hidden="true">
        {#each mainEntries as [id, d]}
          {#if highlightSet.has(id)}<path {d} class="hl-region" />{/if}
        {/each}
      </g>
      {#each insets as ins (ins.id)}
        <g aria-hidden="true">
          <rect
            class="inset-frame"
            x={ins.frame.x}
            y={ins.frame.y}
            width={ins.frame.w}
            height={ins.frame.h}
          />
          <g class="base" transform={ins.transform}>
            {#each Object.entries(ins.regions) as [id, d]}
              <path {d} />
            {/each}
          </g>
          <g class="hl" transform={ins.transform}>
            {#each Object.entries(ins.regions) as [id, d]}
              {#if highlightSet.has(id)}<path {d} class="hl-region" />{/if}
            {/each}
          </g>
        </g>
      {/each}
    </svg>
  {:else}
    <div class="map-placeholder" role="img" aria-label={figureLabel} aria-busy="true">
      {#if loading}<span class="map-loading-dot" aria-hidden="true">·</span>{/if}
    </div>
  {/if}
</div>

<style>
  .map-figure {
    width: 100%;
    background: var(--surface-2);
    border: 2px solid var(--border);
    border-radius: var(--radius-lg);
    padding: var(--space-xs);
    box-sizing: border-box;
    /* Reserve a sensible block while the path module imports. */
    min-height: 200px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  svg {
    width: 100%;
    height: auto;
    max-height: 46vh;
    display: block;
  }

  .base path {
    fill: var(--surface-3);
    stroke: var(--border-light);
    /* Map units differ per map; px strokes keep line weight consistent. */
    vector-effect: non-scaling-stroke;
    stroke-width: 1px;
    stroke-linejoin: round;
  }

  /* Highlight: accent fill with a same-colour thick stroke, so a group of
     adjacent regions (continent / community) renders as one seamless shape —
     internal borders get covered by the identical colour. The pulse animates
     stroke thickness (a non-colour cue). */
  .hl .hl-region {
    fill: var(--geo-accent);
    stroke: var(--geo-accent);
    vector-effect: non-scaling-stroke;
    stroke-width: 4px;
    stroke-linejoin: round;
    animation: map-pulse 1.8s ease-in-out infinite;
  }

  .inset-frame {
    fill: var(--surface);
    stroke: var(--border-light);
    vector-effect: non-scaling-stroke;
    stroke-width: 1px;
  }

  .map-placeholder {
    width: 100%;
    aspect-ratio: 2 / 1;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .map-loading-dot {
    font-size: var(--font-size-2xl);
    color: var(--text-muted);
  }

  @keyframes map-pulse {
    0%,
    100% {
      stroke-width: 3px;
    }
    50% {
      stroke-width: 6px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hl .hl-region {
      animation: none;
      stroke-width: 5px;
    }
  }

  /* Tablet: the map grows with the side-by-side grid from ExerciseShell. */
  @media (min-width: 768px) {
    .map-figure {
      min-height: 320px;
      padding: var(--space-sm);
    }

    svg {
      max-height: 62vh;
    }
  }
</style>
