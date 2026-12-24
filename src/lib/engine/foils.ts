// The wrong options of a trial, chosen on purpose. Pure; the same for every bank.

import type { ItemSource } from '$lib/exercises/sources/source';
import type { Direction, Item } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';
import { rhymeOf, syllableSounds, withoutArticle } from '$lib/utils/syllables';
import { areRelated, type Random } from './selection';

/** The most wrong options a trial has. */
export const MOST_FOILS = 3;
/** From this level on, some foils are close: in a trial, one in meaning. */
export const CLOSER_FROM = 2;
/** Above this level, foils are as close as they get: in a trial, another one in sound. */
export const CLOSEST_ABOVE = 3.5;

type Test = (item: Item) => boolean;

/** What comparing names by ear needs. */
interface Sound {
  syllables: string[];
  /** First syllable, articles aside, as in the sound cue. */
  start: string;
  rhyme: string;
}

/**
 * Each item's sound, worked out once: a trial compares its target with the whole
 * bank, and dividing hundreds of names into syllables takes far longer than the rest.
 */
const SOUNDS = new WeakMap<Item, Sound>();

function soundOf(item: Item): Sound {
  let sound = SOUNDS.get(item);
  if (!sound) {
    const { word } = item;
    sound = {
      syllables: syllableSounds(word),
      start: syllableSounds(withoutArticle(word))[0],
      rhyme: rhymeOf(word),
    };
    SOUNDS.set(item, sound);
  }
  return sound;
}

/** Similar in sound: the same length and the same start or end, or a rhyme. */
export function soundsLike(target: Item): Test {
  const { syllables, rhyme } = soundOf(target);
  return (item) => {
    const other = soundOf(item);
    const matches = (i: number) => other.syllables.at(i) === syllables.at(i);
    return (other.syllables.length === syllables.length && (matches(0) || matches(-1))) || other.rhyme === rhyme;
  };
}

/** The kinds of foil at a level, rarest first so that none takes another's only candidate. */
function kindsAt(level: number, target: Item): Test[] {
  const isPhonological = soundsLike(target);
  const isSemantic: Test = (item) => areRelated(item, target);
  const isUnrelated: Test = (item) => !isSemantic(item) && !isPhonological(item);
  if (level < CLOSER_FROM) return [isUnrelated, isUnrelated];
  if (level <= CLOSEST_ABOVE) return [isSemantic, isUnrelated, isUnrelated];
  return [isPhonological, isSemantic, isUnrelated];
}

/**
 * The foils for a target. When the bank has none of some kind, another valid
 * foil takes the place. In the name direction no foil starts with the target's
 * first syllable (articles aside, as in the cue), because the sound cue must tell them apart; that and validity
 * are never given up, so a very small bank gives fewer foils.
 */
export function buildFoils<T extends Item>(
  target: T,
  source: Pick<ItemSource<T>, 'foilPool'>,
  level: number,
  direction: Direction,
  random: Random = Math.random
): T[] {
  let pool = shuffleArray(source.foilPool(target, direction), random);
  const { start } = soundOf(target);
  const isAllowed: Test = (item) => direction === 'place' || soundOf(item).start !== start;
  const anyFoil: Test = () => true;
  const kinds = kindsAt(level, target);

  const foils: T[] = [];
  for (const fits of [...kinds, ...kinds.map(() => anyFoil)]) {
    // Two items may share a name (the fruit and the colour naranja).
    const isRepeated: Test = (item) => foils.some((foil) => foil.word === item.word);
    const foil = pool.find((item) => fits(item) && isAllowed(item) && !isRepeated(item));
    if (!foil) continue;
    foils.push(foil);
    if (foils.length === kinds.length) break;
    const canJoin = new Set(source.foilPool(target, direction, foils));
    pool = pool.filter((item) => canJoin.has(item));
  }
  return foils;
}
