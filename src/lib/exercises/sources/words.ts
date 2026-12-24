import { WORD_RETURNS } from '$lib/engine/session-queue';
import type { SemanticFeatures, Word } from '$lib/types';
import {
  firstSyllable, hasAmbiguousSyllableCount, rhymes, syllableSounds, syllabify, withoutArticle,
} from '$lib/utils/syllables';
import type { Question } from '../questions';
import { nameKey, soundCue, type ItemSource, type PhotoStimulus, type TextStimulus } from './source';

/**
 * What the patient is shown of a word: its photo, the sentence with the word
 * missing, its photo after three questions about what it is like (semantic
 * features), or its photo after questions about how it sounds (sound work).
 */
export type WordFraming = 'photo' | 'sentence' | 'semantic' | 'sound';

/** A count in words, as the syllable-count question offers and speaks them. */
export const NUMBER_WORDS = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];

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
          key: framing === 'photo'
            ? promptKeyOf(word)
            : framing === 'semantic'
              ? 'exercises.semantic_features.now_name_it'
              : 'exercises.phonological_cueing.now_name_it',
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
    ...(framing === 'sound' && {
      questions: (word: Word): Question[] => soundQuestions(words, word),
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

/**
 * Sound work's questions, computed from the spelling (utils/syllables.ts): the
 * word's first sound, its syllable count and a word that rhymes with it. A
 * question is left out when it cannot be asked honestly: the first sound of a
 * word that is all one syllable (it would show the word), the count of a word
 * whose spoken syllabification is ambiguous, the rhyme of a word that has no
 * rhyming partner in the bank.
 */
function soundQuestions(bank: readonly Word[], word: Word): Question[] {
  const questions: Question[] = [];

  const bare = withoutArticle(word.word);
  const first = firstSyllable(bare);
  if (first && first !== bare) {
    questions.push({
      prompt: { key: 'exercises.phonological_cueing.first_sound_prompt' },
      answer: first,
      wrong: otherFirstSyllables(bank, word, first),
    });
  }

  if (!hasAmbiguousSyllableCount(word.word)) {
    const count = syllabify(word.word).length;
    const wrong = [1, -1, 2, -2, 3, -3]
      .map((step) => count + step)
      .filter((n) => n >= 1 && n <= NUMBER_WORDS.length && n !== count)
      .slice(0, 3)
      .map((n) => NUMBER_WORDS[n - 1]);
    questions.push({
      prompt: { key: 'exercises.phonological_cueing.syllable_count_prompt' },
      answer: NUMBER_WORDS[count - 1],
      wrong,
    });
  }

  const sound = syllableSounds(word.word).join('');
  const partners = bank.filter(
    (other) => other.id !== word.id && rhymes(word.word, other.word) && syllableSounds(other.word).join('') !== sound
  );
  if (partners.length > 0) {
    const partner = partners[hashCode(word.id) % partners.length];
    questions.push({
      prompt: { key: 'exercises.phonological_cueing.rhyme_prompt' },
      answer: partner.word,
      wrong: nonRhyming(bank, word, partner),
    });
  }

  return questions;
}

/** Three other words' first syllables: the same category first, never the word's own syllable. */
function otherFirstSyllables(bank: readonly Word[], word: Word, answer: string): string[] {
  const seen = new Set([answer.trim().toLowerCase()]);
  const kindred = (other: Word) => other.categories.some((c) => word.categories.includes(c));
  const offset = hashCode(word.id) % bank.length;
  const ordered = [...bank.slice(offset), ...bank.slice(0, offset)].filter((other) => other.id !== word.id);
  const out: string[] = [];
  for (const other of [...ordered.filter(kindred), ...ordered.filter((other) => !kindred(other))]) {
    const syllable = firstSyllable(withoutArticle(other.word));
    const key = syllable.toLowerCase();
    if (!syllable || seen.has(key)) continue;
    seen.add(key);
    out.push(syllable);
    if (out.length === 3) break;
  }
  return out;
}

/** Three words of the bank that do not rhyme with the word: its own class first, so grammar gives nothing away. */
function nonRhyming(bank: readonly Word[], word: Word, partner: Word): string[] {
  const seen = new Set([word.word.trim().toLowerCase(), partner.word.trim().toLowerCase()]);
  const kindred = (other: Word) => classOf(other) === classOf(word);
  const offset = hashCode(word.id) % bank.length;
  const ordered = [...bank.slice(offset), ...bank.slice(0, offset)].filter(
    (other) => other.id !== word.id && other.id !== partner.id
  );
  const out: string[] = [];
  for (const other of [...ordered.filter(kindred), ...ordered.filter((other) => !kindred(other))]) {
    const key = other.word.trim().toLowerCase();
    if (!key || seen.has(key) || rhymes(word.word, other.word)) continue;
    seen.add(key);
    out.push(other.word);
    if (out.length === 3) break;
  }
  return out;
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
