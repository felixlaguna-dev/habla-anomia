import { WORD_RETURNS } from '$lib/engine/session-queue';
import type { Word } from '$lib/types';
import { nameKey, soundCue, type ItemSource, type PhotoStimulus } from './source';

/** The word bank: name the photo. */
export function wordSource(words: readonly Word[]): ItemSource<Word, PhotoStimulus> {
  // Worked out once: every trial compares its word with the whole bank.
  const candidates = words.map((word) => ({ word, ...answersOf(word) }));
  return {
    items: words,
    returns: () => WORD_RETURNS,
    content: (word) => ({
      prompt: { key: promptKeyOf(word) },
      stimulus: { kind: 'photo', url: word.image_url },
      cues: { meaning: word.definition, ...soundCue(word.word), answer: word.word },
    }),
    foilPool: (word) => {
      const target = answersOf(word);
      return candidates
        .filter(
          (other) =>
            other.class === target.class &&
            !target.accepted.has(other.name) &&
            !other.accepted.has(target.name)
        )
        .map((other) => other.word);
    },
  };
}

/** What is asked of its picture: a verb is an action, a feeling an emotion, a colour its colour. */
export function promptKeyOf(word: Word): string {
  switch (classOf(word)) {
    case 'verb':
      return 'exercises.picture_naming.what_action';
    case 'feeling':
      return 'exercises.picture_naming.what_feeling';
    default:
      return word.categories.includes('colors')
        ? 'exercises.picture_naming.what_colour'
        : 'exercises.picture_naming.what_is_this';
  }
}

/**
 * What sort of word it is. An option of another class gives the answer away by
 * grammar: one verb among nouns, or a feeling among objects.
 */
export function classOf({ categories }: Word): 'verb' | 'feeling' | 'other' {
  if (categories.includes('actions')) return 'verb';
  return categories.includes('emotions') ? 'feeling' : 'other';
}

/** What decides whether two words can be opposed: their class, and the names right for each. */
function answersOf(word: Word) {
  const { synonyms = [], accepted_names = [] } = word;
  return {
    class: classOf(word),
    name: nameKey(word.word),
    accepted: new Set([word.word, ...synonyms, ...accepted_names].map(nameKey)),
  };
}
