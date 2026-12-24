import { WORD_RETURNS } from '$lib/engine/session-queue';
import type { Word } from '$lib/types';
import { nameKey, soundCue, type ItemSource, type PhotoStimulus, type TextStimulus } from './source';

/** What the patient is shown of a word: its photo, or the sentence with the word missing. */
export type WordFraming = 'photo' | 'sentence';

/** The word bank: name the photo, or the word that completes the sentence. */
export function wordSource(
  words: readonly Word[],
  framing: WordFraming = 'photo'
): ItemSource<Word, PhotoStimulus | TextStimulus> {
  // Worked out once: every trial compares its word with the whole bank.
  const candidates = words.map((word) => ({ word, ...answersOf(word) }));
  return {
    items: words,
    returns: () => WORD_RETURNS,
    content: (word) => {
      const cues = { meaning: word.definition, ...soundCue(word.word), answer: word.word };
      if (framing === 'sentence') {
        if (!word.sentence) throw new Error(`${word.id} has no sentence to complete`);
        return {
          prompt: { key: 'exercises.sentence_completion.fill_blank' },
          stimulus: { kind: 'text', text: word.sentence },
          cues,
        };
      }
      return {
        prompt: { key: promptKeyOf(word) },
        stimulus: { kind: 'photo', url: word.image_url },
        cues,
      };
    },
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
