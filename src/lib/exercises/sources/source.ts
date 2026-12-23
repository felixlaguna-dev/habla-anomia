// What an exercise needs to know about its content, whatever bank it comes from.
// Sources are immutable values built from loaded data: no database, no loading.

import type { Cue } from '$lib/engine/trial';
import type { ReturnDirections } from '$lib/engine/session-queue';
import type { Direction, Item } from '$lib/types';

/** A sentence of the interface: an i18n key and its parameters. */
export interface Message {
  key: string;
  params?: Record<string, string>;
}

/** What the patient is shown. `view` is the close-up of the figure to use, if any. */
export type Stimulus =
  | { kind: 'photo'; url: string }
  | { kind: 'figure'; regions: string[]; view?: string }
  | { kind: 'text'; text: string };

export interface Content {
  prompt: Message;
  stimulus: Stimulus;
  /**
   * Help for the trial; a cue the item does not have is absent. A string is text
   * in the content language (a definition, a syllable, the name itself).
   */
  cues: Partial<Record<Cue, string | Message>> & { answer: string };
}

export interface ItemSource<T extends Item = Item> {
  /** The whole bank. */
  readonly items: readonly T[];
  /** Directions of a missed item's returns within a session. */
  readonly returns: ReturnDirections;
  content(item: T, direction: Direction): Content;
  /** The items that can stand as a wrong option for this one: never another right answer. */
  foilPool(item: T): T[];
}

/** Names as compared for equality: case and outer spaces do not matter. */
export const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();
