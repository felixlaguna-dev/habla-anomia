// Core types for Habla Anomia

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
  | 'spain-map';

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
 * Category-sorting feasibility rule: a word list must span >= 2 distinct
 * categories to form two bins. A single multi-category word counts as >= 2
 * (getWordCategories flattens multi-membership). Single home for the rule so
 * the exercise component, the session-page retry check, and review-failures
 * grouping can't drift apart.
 */
export function hasCategorySpread(words: Array<{ categories?: Category[]; category?: Category }>): boolean {
  return new Set(words.flatMap((w) => getWordCategories(w))).size >= 2;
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
  /** @deprecated Legacy field from v1-v2. Use getCategories() instead. */
  category?: Category;
  language: Language;
  image_url: string;
  /** Whether a real image file exists. Defaults to true. Words without images are excluded from image-dependent exercises — see IMAGE_DEPENDENT_EXERCISES in src/lib/exercises/registry.ts. */
  has_image?: boolean;
  definition: string;
  features: SemanticFeatures;
  phonetic: PhoneticCues;
  /** 1–5 for word-bank words; geo pseudo-words carry tier values up to 7. */
  difficulty: number;
  tags: string[];
  sentence?: string;
  opposite?: string;
  synonyms?: string[];
}

/** Check if a word has a usable image. */
export function wordHasImage(word: Word): boolean {
  return word.has_image !== false;
}

export interface Attempt {
  id?: number;
  word_id: string;
  exercise_type: ExerciseType;
  correct: boolean;
  response: string;
  cue_level_used?: number;
  response_time_ms?: number;
  timestamp: Date;
  language: Language;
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

export interface SpacedRepetitionEntry {
  id?: number;
  word_id: string;
  next_review: Date;
  interval: number;
  ease_factor: number;
  repetitions: number;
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

export interface DailyStats {
  date: string;
  sessions: number;
  exercises: number;
  accuracy: number;
  words_practiced: number;
  streak: number;
}
