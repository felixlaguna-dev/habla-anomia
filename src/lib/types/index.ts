// Core types for Habla Anomia

import type { Card } from '$lib/engine/spaced-repetition';

export type Language = 'es' | 'ca' | 'eu' | 'en';

/**
 * Every supported UI language with its endonym (label in its own language).
 * Single source of truth — import this instead of hardcoding language lists
 * so they can never drift from the Language union above. Labels are intentionally
 * NOT i18n keys: a Catalan speaker lost in a Spanish UI must see "Català".
 */
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'es', label: 'Español' },
  { value: 'ca', label: 'Català' },
  { value: 'eu', label: 'Euskara' },
  { value: 'en', label: 'English' },
];

export type ExerciseType =
  | 'picture-naming'
  | 'semantic-features'
  | 'phonological-cueing'
  | 'category-sorting'
  | 'generative-naming'
  | 'word-matching'
  | 'sentence-completion'
  | 'opposites-synonyms'
  | 'odd-one-out'
  | 'listen-choose'
  | 'yes-no'
  | 'world-map'
  | 'spain-map'
  | 'skeleton'
  | 'faces'
  | 'famous-faces'
  | 'associations'
  | 'actions';

export type DifficultyLevel = 1 | 2 | 3 | 4 | 5;

export type Category =
  | 'animals'
  | 'food'
  | 'household'
  | 'body-parts'
  | 'clothing'
  | 'vehicles'
  | 'tools'
  | 'professions'
  | 'colors'
  | 'actions'
  | 'places'
  | 'emotions'
  | 'nature'
  | 'family'
  | 'weather'
  | 'school'
  | 'technology'
  | 'sports'
  | 'music'
  | 'toys';

/**
 * Every category value, in canonical order. Single source of truth — import
 * this instead of hardcoding category lists so they can never drift from the
 * union above (which is how missing categories snuck into distractor pools).
 */
export const CATEGORIES: Category[] = [
  'animals',
  'food',
  'household',
  'body-parts',
  'clothing',
  'vehicles',
  'tools',
  'professions',
  'colors',
  'actions',
  'places',
  'emotions',
  'nature',
  'family',
  'weather',
  'school',
  'technology',
  'sports',
  'music',
  'toys',
];

/**
 * Safely get a word's categories array.
 * Handles legacy words that still have `category` (string) instead of `categories` (array).
 */
export function getWordCategories(word: { categories?: Category[]; category?: Category }): Category[] {
  if (word.categories && Array.isArray(word.categories)) return word.categories;
  if (word.category) return [word.category];
  return [];
}

/**
 * Category-sorting feasibility rule: a list must span >= 2 distinct categories
 * to form two bins. A single multi-category item counts as >= 2. Single home
 * for the rule so the exercise component, the session-page retry check, and
 * review-failures grouping can't drift apart.
 */
export function hasCategorySpread(items: readonly Pick<Item, 'categories'>[]): boolean {
  return new Set(items.flatMap((item) => item.categories)).size >= 2;
}

/**
 * Anything an exercise can ask for, whatever bank it comes from: the runner,
 * selection, results and reviews need no more than this. A `Word` is one as it is.
 */
export interface Item {
  /** Stable and language-independent; also the id of its attempts and scheduler card. */
  id: string;
  /** Its name in the content language. */
  word: string;
  /** Its tier; each bank documents its own ladder. */
  difficulty: number;
  /** What it belongs to. Items sharing one are related: kept apart in a session, close as options. */
  categories: readonly string[];
  /**
   * Categories it could be argued to belong to, by another meaning of the name
   * (muñeca, the toy) or by opinion (cerdo as food). Never a wrong example of
   * them, and not asked for as a right one.
   */
  borderline?: readonly string[];
  /** Ids of items that must not be learned at the same time as this one. */
  confusableWith?: readonly string[];
}

export interface SemanticFeatures {
  category: string;
  function: string;
  location: string;
  properties: string;
  associations: string;
}

export interface PhoneticCues {
  first_sound: string;
  syllables: number;
  rhyming_word: string;
  first_phonemes: string;
}

export interface Word {
  id: string;
  word: string;
  categories: Category[];
  /** See {@link Item.borderline}. */
  borderline?: Category[];
  /** @deprecated Legacy field from v1-v2. Use getCategories() instead. */
  category?: Category;
  language: Language;
  image_url: string;
  /** Whether a real image file exists. Defaults to true. Exercises that show the image leave out words without one (see src/lib/exercises/sources/index.ts). */
  has_image?: boolean;
  definition: string;
  features: SemanticFeatures;
  phonetic: PhoneticCues;
  difficulty: DifficultyLevel;
  tags: string[];
  sentence?: string;
  /**
   * Action words: who does what — the context the "Acciones" exercise gives.
   * `avoid` are other verbs that would also fit that cue: never wrong options.
   */
  action?: { who: string; what: string; avoid?: string[] };
  opposite?: string;
  synonyms?: string[];
  /**
   * Other words of the bank that would also be a right answer for this one's
   * picture without being synonyms (a loro is a pájaro; a finger is shown on a
   * hand). Never offered as wrong options for each other; marking one is enough.
   */
  accepted_names?: string[];
}

/** Check if a word has a usable image. */
export function wordHasImage(word: Word): boolean {
  return word.has_image !== false;
}

/** Naming a shown item, or finding the place of a named one. */
export type Direction = 'name' | 'place';

export interface Attempt {
  id?: number;
  word_id: string;
  exercise_type: ExerciseType;
  /** Whether the first tap was correct. */
  correct: boolean;
  response: string;
  /** Help shown before the first tap; absent when there was none. */
  cue_level_used?: number;
  /** Time to the first tap. */
  response_time_ms?: number;
  timestamp: Date;
  language: Language;
  /** What was asked: the item's name, or its place in the figure. Absent when the exercise has one direction. */
  direction?: Direction;
  /** The item came back after an earlier presentation in the same session. */
  repeat?: boolean;
  /** Naming trials: whether the patient said they had the word before seeing the options. */
  self_report?: 'have' | 'not';
  report_time_ms?: number;
  /** Highest cue shown by the end of the trial (see cueLevel in engine/trial.ts). */
  cue_level_reached?: number;
  wrong_taps?: number;
  /**
   * The category the word was judged against, when the question was whether it
   * belongs to one. The word may be of another: then a tap on it is the mistake.
   */
  asked_category?: Category;
}

export interface Session {
  id?: number;
  started_at: Date;
  ended_at?: Date;
  exercises_completed: number;
  accuracy: number;
  language: Language;
  exercise_types: ExerciseType[];
}

/**
 * A person of the personal faces deck ("Mi gente"): a photo kept on the device
 * and what the helper typed about it. The relation is both the person-knowledge
 * question and the meaning cue of the name.
 */
export interface Person {
  id: string;
  name: string;
  /** Relationship or occupation as the helper wrote it: "Tu hija", "Nieto", "Médico". */
  relation: string;
  /** For wrong names and relations of the same kind; unknown when absent. */
  sex?: 'f' | 'm';
  photo: Blob;
  created_at: number;
}

/** One scheduler card per item and language. */
export interface SpacedRepetitionEntry extends Card {
  id?: number;
  word_id: string;
  language: Language;
}

export interface AppSettings {
  /** Content language for word bank / sessions / attempts (pinned to 'es' — only Spanish words exist). */
  language: Language;
  /** UI locale for chrome / instructions / navigation. Decoupled from content language. */
  ui_language: Language;
  text_size: 'small' | 'normal' | 'large' | 'xlarge';
  theme: 'dark' | 'light';
  high_contrast: boolean;
  speech_rate: number;
  sound_enabled: boolean;
  haptic_enabled: boolean;
  speak_buttons_enabled: boolean;
  timer_enabled: boolean;
  onboarding_complete: boolean;
  /** Number of words per exercise session (5 | 10 | 15). */
  session_length: 5 | 10 | 15;
  /** Preferred TTS voice (voiceURI). Null = automatic selection. */
  tts_voice_uri: string | null;
}

export interface ExerciseConfig {
  type: ExerciseType;
  title_key: string;
  description_key: string;
  icon: string;
  estimated_minutes: number;
}
