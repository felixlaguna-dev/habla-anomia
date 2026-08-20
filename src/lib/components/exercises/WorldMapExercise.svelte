<script lang="ts">
  // World map naming (continents → countries → capitals). All logic lives in
  // the shared GeoMapExercise; this wrapper only fixes the identity.
  import GeoMapExercise from './shared/GeoMapExercise.svelte';
  import type { GeoMapExerciseConfig } from './shared/GeoMapExercise.svelte';
  import type { Word } from '$lib/types';
  const config: GeoMapExerciseConfig = {
    exerciseType: 'world-map',
    accent: 'var(--exercise-world-map)',
    figureLabelKey: 'exercises.world_map.figure_label',
    loadMap: () => import('$lib/data/geo/geo-paths-world').then((m) => m.GEO_MAP_WORLD),
  };

  let {
    words,
    language = 'es',
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
    onrestart,
  }: {
    words: Word[];
    language?: import('$lib/types').Language;
    speechRate?: number;
    ttsVoiceUri?: string | null;
    speakButtonsEnabled?: boolean;
    oncomplete?: (r: { score: number; total: number; details: Array<{ word: Word; correct: boolean }> }) => void;
    onrestart?: () => void;
  } = $props();
</script>

<GeoMapExercise
  {config}
  {words}
  {language}
  {speechRate}
  {ttsVoiceUri}
  {speakButtonsEnabled}
  {oncomplete}
  {onrestart}
/>
