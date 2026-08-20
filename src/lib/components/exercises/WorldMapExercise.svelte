<script lang="ts">
  // World map naming (continents → countries → capitals). All logic lives in
  // the shared GeoMapExercise; this wrapper only fixes the identity.
  import GeoMapExercise, { type GeoMapExerciseProps } from './shared/GeoMapExercise.svelte';

  const config = {
    exerciseType: 'world-map',
    loadMap: () => import('$lib/data/geo/geo-paths-world').then((m) => m.GEO_MAP_WORLD),
  } as const;

  let props: Omit<GeoMapExerciseProps, 'config'> = $props();
</script>

<GeoMapExercise {config} {...props} />
