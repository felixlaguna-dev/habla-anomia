// URL helpers have moved to paths.ts — re-export for backwards compat
export { resolveImageUrl, resolveUrl } from './paths';
// shuffleArray has moved to shuffle.ts — import + re-export for backwards compat
import { shuffleArray } from './shuffle';
export { shuffleArray };

import { getWordCategories, type Word, type SemanticFeatures } from '$lib/types';

/**
 * Generate multiple-choice options for a correct word.
 * Shuffles and picks `count` distractors from `allWords`, then shuffles everything together.
 */
export function generateOptions(
  correctWord: string,
  allWords: string[],
  count: number = 3,
): string[] {
  const correct = correctWord.trim().toLowerCase();
  const others = allWords
    .filter((w) => w.trim().toLowerCase() !== correct)
    .sort(() => Math.random() - 0.5)
    .slice(0, count);
  return shuffleArray([correctWord, ...others]);
}

/** Feedback states used across exercises. */
export type FeedbackState = 'none' | 'correct' | 'incorrect';

/**
 * Visual state of a choice card. `crossed` is a wrong option that is out of play;
 * `answer` marks the right one while it is still to be tapped.
 */
export type CardState = 'default' | 'selected' | 'correct' | 'incorrect' | 'crossed' | 'answer';

/**
 * Determine the visual state of a multiple-choice card.
 * Shared logic used by most exercise components.
 */
export function getCardState(
  index: number,
  feedbackState: FeedbackState,
  selectedIndex: number | null,
  correctIndex: number,
): CardState {
  if (feedbackState === 'none') {
    return selectedIndex === index ? 'selected' : 'default';
  }
  if (index === correctIndex) return 'correct';
  if (index === selectedIndex && feedbackState === 'incorrect') return 'incorrect';
  return 'default';
}

/** The state of each of a question's cards: see {@link getCardState}. */
export const cardStates = (count: number, ...answer: Tail<Parameters<typeof getCardState>>): CardState[] =>
  Array.from({ length: count }, (_, i) => getCardState(i, ...answer));
type Tail<T> = T extends [unknown, ...infer Rest] ? Rest : never;

/** What an option displays for a word, when not its name (see engine/foils.ts for names). */
export type DistractorKind = 'definition' | 'category';

/**
 * The display text for an option of the given kind. Centralised so option
 * building and rendering never disagree about what a card shows.
 */
export function optionTextFor(word: Word, kind: DistractorKind): string {
  return (kind === 'definition' ? word.definition : word.features.category).trim();
}

/**
 * Build multiple-choice options (including the correct word) for an item.
 *
 * Distractors are drawn first from `sessionWords`, padded from `allWords` when
 * the session cannot supply enough. Same-category words are preferred for closer
 * difficulty; the full pool is used as a fallback. Options are de-duplicated by
 * their displayed text and NEVER include placeholder ("---") entries — if the
 * word bank is too small, fewer than `count + 1` options are returned.
 */
export function buildDistractors(
  correct: Word,
  sessionWords: Word[],
  allWords: Word[],
  kind: DistractorKind,
  count = 3,
): Word[] {
  const correctText = optionTextFor(correct, kind).toLowerCase();
  const correctCats = new Set(getWordCategories(correct));

  // Merge session + all words once, precomputing each entry's display text and
  // categories so later filtering / picking never recomputes them.
  const pool = [...new Map([...sessionWords, ...allWords].map((w) => [w.id, w])).values()]
    .map((w) => ({ word: w, text: optionTextFor(w, kind).toLowerCase(), cats: getWordCategories(w) }))
    .filter((e) => e.word.id !== correct.id && e.text !== '' && e.text !== correctText);

  // Prefer same-category distractors for closer difficulty; fall back to any.
  const sameCategory = pool.filter((e) => e.cats.some((c) => correctCats.has(c)));
  const source = sameCategory.length >= count ? sameCategory : pool;

  const picked: Word[] = [];
  const seen = new Set<string>();
  for (const entry of shuffleArray(source)) {
    if (picked.length >= count) break;
    if (!seen.has(entry.text)) {
      seen.add(entry.text);
      picked.push(entry.word);
    }
  }

  return shuffleArray([correct, ...picked]);
}

/**
 * Build up to `count` distractor values for a single semantic feature
 * (function/location/properties). Prefers `sessionWords` for closer,
 * same-typicality values, then pads from `allWords` so shared feature values
 * never collapse a question below a full option set. The correct answer and any
 * value already chosen are skipped; returns raw feature strings.
 */
export function buildFeatureDistractors(
  key: keyof SemanticFeatures,
  correctAnswer: string,
  excludeId: string | undefined,
  sessionWords: Word[],
  allWords: Word[],
  count = 3,
): string[] {
  const correctLower = correctAnswer.trim().toLowerCase();
  const seen = new Set<string>([correctLower]);
  const out: string[] = [];
  for (const pool of [sessionWords, allWords]) {
    for (const w of shuffleArray(pool)) {
      if (out.length >= count) return out;
      if (w.id === excludeId) continue;
      const val = w.features?.[key];
      const text = typeof val === 'string' ? val.trim() : '';
      const lower = text.toLowerCase();
      if (!text || seen.has(lower)) continue;
      seen.add(lower);
      out.push(text);
    }
  }
  return out;
}
