import { WORD_RETURNS } from '$lib/engine/session-queue';
import type { SemanticFeatures, Word } from '$lib/types';
import type { Question } from '../questions';
import { nameKey, soundCue, type ItemSource, type PhotoStimulus, type TextStimulus } from './source';

/**
 * What the patient is shown of a word: its photo, the sentence with the word
 * missing, or its photo after three questions about what it is like.
 */
export type WordFraming = 'photo' | 'sentence' | 'semantic';

/** The fields asked about before naming in semantic features: the three that single a word out most. */
export const FEATURE_QUESTIONS: readonly { field: keyof Pick<SemanticFeatures, 'function' | 'properties' | 'associations'>; prompt: string }[] = [
  { field: 'function', prompt: 'exercises.semantic_features.function_prompt' },
  { field: 'properties', prompt: 'exercises.semantic_features.properties_prompt' },
  { field: 'associations', prompt: 'exercises.semantic_features.associations_prompt' },
];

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
        prompt: {
          key: framing === 'semantic' ? 'exercises.semantic_features.now_name_it' : promptKeyOf(word),
        },
        stimulus: { kind: 'photo', url: word.image_url },
        cues,
      };
    },
    ...(framing === 'semantic' && {
      questions: (word: Word): Question[] =>
        FEATURE_QUESTIONS.map(({ field, prompt }) => ({
          prompt: { key: prompt },
          answer: word.features[field],
          wrong: otherValues(words, word, field),
        })),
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

/**
 * Three other words' values of the same field: words of the same category first
 * (their values are the plausible confusions), then the rest of the bank. The
 * starting point depends on the word, so different words meet different wrongs.
 */
function otherValues(bank: readonly Word[], word: Word, field: keyof SemanticFeatures): string[] {
  const seen = new Set([word.features[field].trim().toLowerCase()]);
  const kindred = (other: Word) => other.categories.some((c) => word.categories.includes(c));
  const offset = hashCode(word.id) % bank.length;
  const ordered = [...bank.slice(offset), ...bank.slice(0, offset)].filter((other) => other.id !== word.id);
  const out: string[] = [];
  for (const other of [...ordered.filter(kindred), ...ordered.filter((other) => !kindred(other))]) {
    const value = other.features[field].trim();
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length === 3) break;
  }
  return out;
}

const hashCode = (text: string) => [...text].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);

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
