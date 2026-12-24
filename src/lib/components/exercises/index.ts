import type { ExerciseType } from '$lib/types';

import PhonologicalCueingExercise from './PhonologicalCueingExercise.svelte';
import CategorySortingExercise from './CategorySortingExercise.svelte';
import GenerativeNamingExercise from './GenerativeNamingExercise.svelte';
import WordMatchingExercise from './WordMatchingExercise.svelte';
import OppositesSynonymsExercise from './OppositesSynonymsExercise.svelte';
import OddOneOutExercise from './OddOneOutExercise.svelte';
import ListenChooseExercise from './ListenChooseExercise.svelte';
import YesNoExercise from './YesNoExercise.svelte';
import NamingExercise from './shared/NamingExercise.svelte';

export {
  PhonologicalCueingExercise,
  CategorySortingExercise,
  GenerativeNamingExercise,
  WordMatchingExercise,
  OppositesSynonymsExercise,
  OddOneOutExercise,
  ListenChooseExercise,
  YesNoExercise,
  NamingExercise
};

/**
 * Maps exercise types to their Svelte components — single source of truth so
 * both the exercise runner and the review-failures page stay in sync when
 * exercises are added.
 */
export const EXERCISE_COMPONENTS: Record<ExerciseType, any> = {
  'picture-naming': NamingExercise,
  'semantic-features': NamingExercise,
  'phonological-cueing': PhonologicalCueingExercise,
  'category-sorting': CategorySortingExercise,
  'generative-naming': GenerativeNamingExercise,
  'word-matching': WordMatchingExercise,
  'sentence-completion': NamingExercise,
  'opposites-synonyms': OppositesSynonymsExercise,
  'odd-one-out': OddOneOutExercise,
  'listen-choose': ListenChooseExercise,
  'yes-no': YesNoExercise,
  'world-map': NamingExercise,
  'spain-map': NamingExercise,
  'skeleton': NamingExercise
};
