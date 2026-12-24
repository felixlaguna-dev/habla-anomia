// Where each exercise gets its items from, and which of them it can use.

import { db } from '$lib/db/database';
import type { ExerciseType, Item, Language, Word } from '$lib/types';
import { wordHasImage } from '$lib/types';
import { FIGURE_BANKS, figureSource, type FigureBank } from './figures';
import type { ItemSource } from './source';
import { classOf, wordSource, type WordFraming } from './words';

export interface ExerciseContent {
  source: ItemSource;
  /** The items of the source that this exercise can ask for. */
  usable: readonly Item[];
}
type Loader = (language: Language) => Promise<ExerciseContent>;

const words = (canUse: (word: Word) => boolean, framing?: WordFraming): Loader => async (language) => {
  const source = wordSource(await db.words.where('language').equals(language).toArray(), framing);
  return { source, usable: source.items.filter(canUse) };
};

const figures = (bank: FigureBank): Loader => async (language) => {
  const source = figureSource(bank, await bank.loadFigure(), language);
  return { source, usable: source.items };
};

const anyWord = () => true;

const LOADERS: Record<ExerciseType, Loader> = {
  'picture-naming': words(wordHasImage),
  'semantic-features': words(wordHasImage, 'semantic'),
  'phonological-cueing': words(wordHasImage, 'sound'),
  'category-sorting': words(wordHasImage),
  // All verbs are actions and all feelings are emotions: those two categories have
  // no wrong word of the same class to put on the board.
  'generative-naming': words((word) => classOf(word) === 'other'),
  'word-matching': words(anyWord),
  'sentence-completion': words((word) => !!word.sentence, 'sentence'),
  'opposites-synonyms': words((word) => !!word.opposite),
  'odd-one-out': words(wordHasImage),
  'listen-choose': words(wordHasImage),
  'yes-no': words(wordHasImage),
  'world-map': figures(FIGURE_BANKS.world),
  'spain-map': figures(FIGURE_BANKS.spain),
  'skeleton': figures(FIGURE_BANKS.skeleton),
};

export const loadContent = (type: ExerciseType, language: Language): Promise<ExerciseContent> =>
  LOADERS[type](language);
