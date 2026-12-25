// What an exercise needs to know about its content, whatever bank it comes from.
// Sources are immutable values built from loaded data: no database, no loading.

import type { ReturnDirections } from '$lib/engine/session-queue';
import type { Direction, Item } from '$lib/types';
import type { FigureData } from '$lib/types/figure-types';
import { firstSyllable, withoutArticle } from '$lib/utils/syllables';
import type { Question } from '../questions';

/** A sentence of the interface: an i18n key and its parameters. */
export interface Message {
  key: string;
  params?: Record<string, string>;
}

/**
 * What the patient is shown. Of a figure: the regions to highlight, the close-up
 * to use, if any, and a label that does not give the answer away.
 */
export type Stimulus = PhotoStimulus | FigureStimulus | TextStimulus;
export type PhotoStimulus = { kind: 'photo'; url: string };
export type FigureStimulus = {
  kind: 'figure'; figure: FigureData; label: Message; regions: string[]; view?: string;
};
export type TextStimulus = { kind: 'text'; text: string };

export interface Content<S extends Stimulus = Stimulus> {
  prompt: Message;
  stimulus: S;
  /**
   * Help for the trial; a cue the item does not have is absent. A string is text
   * in the content language (a definition, a syllable, the name itself).
   */
  cues: { meaning?: string | Message; sound?: string; answer: string };
  /**
   * For a place trial: how an option is drawn. All options of the question get
   * the same drawing, each with its own place highlighted.
   */
  drawOption?: (option: Item) => S;
}

export interface ItemSource<T extends Item = Item, S extends Stimulus = Stimulus> {
  /** The whole bank. */
  readonly items: readonly T[];
  /** Directions of a missed item's returns within a session. */
  returns(item: T): ReturnDirections;
  content(item: T, direction: Direction): Content<S>;
  /**
   * The items that can stand as a wrong option for this one, next to the foils
   * already chosen: never another right answer, nor, among drawn options, one
   * that looks the same as another.
   */
  foilPool(item: T, direction: Direction, chosen?: readonly T[]): T[];
  /**
   * Questions that prime the naming trial of an item, asked over its stimulus
   * before the first presentation (semantic features; later sound work, faces).
   */
  questions?(item: T): Question[];
}

/**
 * The sound cue of a name: its first syllable, past any article. None when that
 * would be the whole name (pan, Chad, La Paz): it would give the answer away.
 */
export function soundCue(name: string): { sound?: string } {
  const start = withoutArticle(name);
  const sound = firstSyllable(start);
  return sound === start ? {} : { sound };
}

/** A name as compared for equality: case and outer spaces do not matter. */
export const nameKey = (name: string) => name.trim().toLowerCase();
export const sameName = (a: string, b: string) => nameKey(a) === nameKey(b);
