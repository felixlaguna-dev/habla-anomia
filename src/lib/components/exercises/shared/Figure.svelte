<script lang="ts">
  // SVG figure of the map and skeleton data: muted base regions with one
  // region (or group of regions) highlighted by fill + a contrasting thick
  // stroke + a slow thickness pulse, and a ring when it is tiny on screen —
  // the highlight never relies on colour alone and survives dark /
  // high-contrast themes (the accent is an exercise identity token, base
  // shapes use theme surface tokens).
  //
  // With `view`, the drawing zooms in on one part and a small locator beside
  // it shows the whole figure, with a frame around the part on show.
  //
  // All region paths are aria-hidden: an aria-label naming the region would
  // leak the answer. The figure carries only a neutral label ("mapa con una
  // zona resaltada"), passed by the caller.
  import type { FigureData, FigureLayer } from '$lib/types/figure-types';
  import {
    boxToViewBox, highlightBoxes, intersection, layOut, viewBoxToBox,
  } from '$lib/utils/figure';

  type Props = {
    /** Path module (null while it dynamic-imports — shows a placeholder). */
    figure: FigureData | null;
    /** Region ids to highlight; may span the main frame and insets. */
    highlight: string[];
    /** Neutral aria label — must NOT name the highlighted region. */
    figureLabel: string;
    /** Id of the figure's close-up to show (see `viewsShowing`); default: the whole figure. */
    view?: string;
    /** Highlight colour (CSS var string). */
    accent?: string;
    loading?: boolean;
  };

  let {
    figure,
    highlight,
    figureLabel,
    view,
    accent = 'var(--primary)',
    loading = false,
  }: Props = $props();

  let closeUp = $derived(view ? figure?.views?.[view] : undefined);
  let highlightSet = $derived(new Set(highlight));
  let boxes = $derived(figure ? highlightBoxes(figure, highlight) : []);

  // Room for the drawing, in px (0 until it is laid out). Measured on an element
  // of its own: the drawing's height follows from what it shows.
  let width = $state(0);
  let height = $state(0);
  let viewBox = $derived((closeUp ?? figure)?.viewBox ?? '');
  let shown = $derived(
    width && height ? layOut(viewBoxToBox(viewBox), { width, height }, boxes) : undefined
  );
  let frame = $derived(
    figure && shown ? intersection(shown.visible, viewBoxToBox(figure.viewBox)) : undefined
  );
</script>

<!-- Within a layer the highlighted regions are re-drawn on top, so a group
     highlight always renders above ALL its neighbours. Later layers lie in
     front, so they still cover what they cover in reality. -->
{#snippet drawLayer(layer: FigureLayer, transform = '')}
  {@const entries = Object.entries(layer)}
  <g class="base" {transform} aria-hidden="true">
    {#each entries as [id, d] (id)}
      <path {d} />
    {/each}
  </g>
  <g class="hl" {transform} aria-hidden="true">
    {#each entries as [id, d] (id)}
      {#if highlightSet.has(id)}<path {d} class="hl-region" />{/if}
    {/each}
  </g>
{/snippet}

{#snippet drawFigure(whole: FigureData)}
  {#each whole.layers as layer}
    {@render drawLayer(layer)}
  {/each}
  {#each whole.insets ?? [] as { id, frame, transform: { x, y, scale }, regions } (id)}
    <g aria-hidden="true">
      <rect class="inset-frame" x={frame.x} y={frame.y} width={frame.w} height={frame.h} />
      {@render drawLayer(regions, `translate(${x} ${y}) scale(${scale})`)}
    </g>
  {/each}
{/snippet}

<div class="figure" style="--figure-accent: {accent}">
  {#if figure}
    <div class="drawing">
      <div class="room" bind:clientWidth={width} bind:clientHeight={height}></div>
      <svg
        viewBox={shown ? boxToViewBox(shown.viewBox) : viewBox}
        role="img"
        aria-label={figureLabel}
        preserveAspectRatio="xMidYMid meet"
      >
        {@render drawFigure(figure)}
        {#each ['halo', 'ring'] as stroke (stroke)}
          {#each shown?.rings ?? [] as { x, y, r }}
            <circle class="mark {stroke}" cx={x} cy={y} {r} aria-hidden="true" />
          {/each}
        {/each}
      </svg>
    </div>
    {#if closeUp}
      <svg class="locator" viewBox={figure.viewBox} aria-hidden="true">
        {@render drawFigure(figure)}
        {#if frame}
          {#each ['halo', 'frame'] as stroke (stroke)}
            <rect
              class="mark {stroke}"
              x={frame.left}
              y={frame.top}
              width={frame.right - frame.left}
              height={frame.bottom - frame.top}
            />
          {/each}
        {/if}
      </svg>
    {/if}
  {:else}
    <div class="figure-placeholder" role="img" aria-label={figureLabel} aria-busy="true">
      {#if loading}<span class="figure-loading-dot" aria-hidden="true">·</span>{/if}
    </div>
  {/if}
</div>

<style>
  /* Callers that show figures in small tiles set --figure-min-height,
     --figure-max-height and --figure-border; the fallbacks are the look of a
     figure on its own. */
  .figure {
    width: 100%;
    background: var(--surface-2);
    border: var(--figure-border, 2px solid var(--border));
    border-radius: var(--radius-lg);
    padding: var(--space-xs);
    box-sizing: border-box;
    /* Reserve a sensible block while the path module imports. */
    min-height: var(--figure-min-height, 200px);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-xs);
    overflow: hidden;
  }

  .drawing {
    position: relative;
    flex: 1;
    min-width: 0;
  }

  .room {
    position: absolute;
    top: 0;
    width: 100%;
    height: var(--figure-max-height, 46vh);
    pointer-events: none;
  }

  svg {
    width: 100%;
    height: auto;
    max-height: var(--figure-max-height, 46vh);
    display: block;
  }

  svg.locator {
    flex: 0 0 22%;
    min-width: 0;
    align-self: flex-end;
    /* The frame may lie on the figure's edge, and its stroke must not be cut. */
    overflow: visible;
  }

  .base path {
    fill: var(--surface-3);
    stroke: var(--border-light);
    /* Figure units differ per figure; px strokes keep line weight consistent. */
    vector-effect: non-scaling-stroke;
    stroke-width: 1px;
    stroke-linejoin: round;
  }

  /* Highlight: accent fill with a same-colour thick stroke, so a group of
     adjacent regions (continent / community) renders as one seamless shape —
     internal borders get covered by the identical colour. The pulse animates
     stroke thickness (a non-colour cue). */
  .hl .hl-region {
    fill: var(--figure-accent);
    stroke: var(--figure-accent);
    vector-effect: non-scaling-stroke;
    stroke-width: 4px;
    stroke-linejoin: round;
    animation: figure-pulse 1.8s ease-in-out infinite;
  }

  /* In the locator the frame is the cue, so the figure is a plain silhouette:
     outlines and a pulse would smother it at this size. */
  .locator .base path {
    fill: var(--border-light);
    stroke: none;
  }

  .locator .hl-region {
    stroke-width: 1.5px;
    animation: none;
  }

  /* The rings and the locator's frame take the text colour, over a halo in the
     background colour, so they stand out from the accent and from the shapes
     they cross. */
  .mark {
    fill: none;
    vector-effect: non-scaling-stroke;
    stroke: var(--text);
    stroke-width: 3px;
  }

  .mark.frame {
    stroke-width: 2px;
  }

  .mark.halo {
    stroke: var(--surface-2);
    stroke-width: 6px;
  }

  .inset-frame {
    fill: var(--surface);
    stroke: var(--border-light);
    vector-effect: non-scaling-stroke;
    stroke-width: 1px;
  }

  .figure-placeholder {
    width: 100%;
    aspect-ratio: 2 / 1;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .figure-loading-dot {
    font-size: var(--font-size-2xl);
    color: var(--text-muted);
  }

  @keyframes figure-pulse {
    0%,
    100% {
      stroke-width: 3px;
    }
    50% {
      stroke-width: 6px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .drawing .hl-region {
      animation: none;
      stroke-width: 5px;
    }
  }

  /* Tablet: the figure grows with the side-by-side grid from ExerciseShell. */
  @media (min-width: 768px) {
    .figure {
      min-height: var(--figure-min-height, 320px);
      padding: var(--space-sm);
    }

    svg {
      max-height: var(--figure-max-height, 62vh);
    }

    .room {
      height: var(--figure-max-height, 62vh);
    }
  }
</style>
