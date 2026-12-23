import { WORD_RETURNS } from '$lib/engine/session-queue';
import type { Word } from '$lib/types';
import { firstSyllable } from '$lib/utils/syllables';
import { sameName, type ItemSource } from './source';

/** The word bank: name the photo. */
export function wordSource(words: readonly Word[]): ItemSource<Word> {
  return {
    items: words,
    returns: WORD_RETURNS,
    content: (word) => ({
      prompt: {
        key: classOf(word) === 'verb'
          ? 'exercises.picture_naming.what_action'
          : 'exercises.picture_naming.what_is_this',
      },
      stimulus: { kind: 'photo', url: word.image_url },
      cues: { meaning: word.definition, sound: firstSyllable(word.word), answer: word.word },
    }),
    foilPool: (word) =>
      words.filter(
        (other) =>
          classOf(other) === classOf(word) &&
          !canBeCalled(word, other.word) &&
          !canBeCalled(other, word.word)
      ),
  };
}

/**
 * What sort of word it is. An option of another class gives the answer away by
 * grammar: one verb among nouns, or a feeling among objects.
 */
export function classOf({ categories }: Word): 'verb' | 'feeling' | 'other' {
  if (categories.includes('actions')) return 'verb';
  return categories.includes('emotions') ? 'feeling' : 'other';
}

function canBeCalled({ word, synonyms = [], accepted_names = [] }: Word, name: string): boolean {
  return [word, ...synonyms, ...accepted_names].some((known) => sameName(known, name));
}
