<script lang="ts">
  // Spain map naming (communities → provinces → provincial capitals). All
  // logic lives in the shared GeoMapExercise; this wrapper fixes identity.
  import GeoMapExercise, { type GeoMapExerciseProps } from './shared/GeoMapExercise.svelte';

  const config = { exerciseType: 'spain-map' } as const;

  let props: Omit<GeoMapExerciseProps, 'config'> = $props();
</script>

<GeoMapExercise {config} {...props} />
