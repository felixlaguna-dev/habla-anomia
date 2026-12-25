// The options of a place trial: the same drawing for each, with another place
// highlighted. Which drawing, and which places can stand side by side on it.

import { MOST_FOILS } from '$lib/engine/foils';
import type { FigureData } from '$lib/types/figure-types';
import { areApart, cutTo, markOf } from '$lib/utils/figure';

export interface PlaceQuestion<T> {
  /** The close-up that every option shows; undefined for the whole figure. */
  view: string | undefined;
  /**
   * The wrong places that can join these: told apart from them and from the
   * target, and leaving others to choose until the question is complete.
   */
  foils(chosen: readonly T[]): T[];
}

/**
 * How to ask where something is on a figure. The question uses the first of its
 * close-ups that has foils enough, or else the whole figure.
 */
export function placeQuestions<T>(
  figure: FigureData,
  regionsOf: (item: T) => readonly string[],
  viewsOf: (item: T) => readonly string[],
  /** The items that would be wrong answers for this one. */
  rivalsOf: (item: T) => readonly T[]
): (target: T) => PlaceQuestion<T> {
  const marksOn = memo((view: string | undefined) => {
    const drawing = cutTo(figure, view);
    return memo((item: T) => markOf(drawing, regionsOf(item)));
  });

  return memo((target: T) => {
    const questionOn = (view: string | undefined): PlaceQuestion<T> => {
      const mark = marksOn(view);
      const apartFrom = (item: T, pool: readonly T[]) =>
        pool.filter((other) => areApart(mark(item), mark(other)));
      const canGive = (pool: readonly T[], count: number): boolean =>
        pool.length >= count &&
        (count <= 1 || pool.some((foil) => canGive(apartFrom(foil, pool), count - 1)));

      const rivals = rivalsOf(target).filter((other) => !view || viewsOf(other).includes(view));
      return {
        view,
        foils(chosen) {
          const left = [target, ...chosen].reduce((pool, option) => apartFrom(option, pool), rivals);
          const toCome = MOST_FOILS - chosen.length - 1;
          return left.filter((foil) => canGive(apartFrom(foil, left), toCome));
        },
      };
    };
    return (
      viewsOf(target).map(questionOn).find(({ foils }) => foils([]).length > 0) ??
      questionOn(undefined)
    );
  });
}

/** Remembers the answers: a trial asks for the same geometry several times. */
function memo<K, V>(compute: (key: K) => V): (key: K) => V {
  const known = new Map<K, V>();
  return (key) => {
    if (!known.has(key)) known.set(key, compute(key));
    return known.get(key)!;
  };
}
