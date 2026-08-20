<script lang="ts">
  // Spain map naming (communities → provinces → provincial capitals). All
  // logic lives in the shared GeoMapExercise; this wrapper fixes identity.
  import GeoMapExercise from './shared/GeoMapExercise.svelte';
  import type { GeoMapExerciseConfig } from './shared/GeoMapExercise.svelte';
  import type { Word, Language } from '$lib/types';

  const config: GeoMapExerciseConfig = {
    exerciseType: 'spain-map',
    accent: 'var(--exercise-spain-map)',
    figureLabelKey: 'exercises.spain_map.figure_label',
    loadMap: () => import('$lib/data/geo/geo-paths-spain').then((m) => m.GEO_MAP_SPAIN),
  };

  let {
    words,
    language = 'es' as Language,
    speechRate = 0.8,
    ttsVoiceUri = null,
    speakButtonsEnabled = true,
    oncomplete,
    onrestart,
  }: {
    words: Word[];
    language?: Language;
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
