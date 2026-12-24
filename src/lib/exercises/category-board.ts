// The boards of "generative naming": written words, of which the patient taps
// those of one category. A session is a sequence of small boards. Pure, except
// for `recordNew`, which stores what was decided: GenerativeNamingExercise.svelte
// draws the boards and passes on the taps.

import { belongsTo, closeness, couldBelongTo, type Closeness } from '$lib/engine/category-relations';
import { CLOSER_FROM, CLOSEST_ABOVE } from '$lib/engine/foils';
import { pickByLevel, type Random } from '$lib/engine/selection';
import type { Category, Item, Language } from '$lib/types';
import { recordTrial } from '$lib/utils/record-trial';
import { shuffleArray } from '$lib/utils/shuffle';
import type { ItemSource, Message } from './sources/source';

/** Most targets on a board, which then has twice as many cards: what fits a phone without scrolling. */
const MAX_TARGETS = 4;
/** Fewest targets in a session, so that repeating one mistake is still a search. */
const MIN_TARGETS = 4;

export interface BoardsRequest {
  /**
   * The words to judge: those of the category are targets and any others are
   * foils. A new session brings targets only; repeating mistakes brings both.
   */
  words: readonly Item[];
  category: Category;
  source: ItemSource;
  /** Difficulty level (1–5): how close the foils are to the category. */
  level: number;
}

/**
 * The cards of each board, in random order: the words to judge, dealt evenly and
 * completed from the bank to as many foils as targets. No word comes twice.
 */
export function buildBoards(
  { words, category, source, level }: BoardsRequest,
  random: Random = Math.random
): Item[][] {
  const isTarget = (item: Item) => belongsTo(item, category);
  const members = source.items.filter(isTarget);
  const targets = words.filter(isTarget);
  const givenFoils = words.filter((item) => !isTarget(item));

  const perSide = Math.max(targets.length, givenFoils.length, MIN_TARGETS);
  const otherMembers = members.filter((item) => !targets.includes(item));
  targets.push(...pickByLevel(otherMembers, level, perSide - targets.length, random));

  const boards = Math.ceil(targets.length / MAX_TARGETS);
  const foilsOf = deal(givenFoils, boards);
  const used = new Set(givenFoils.map(nameOf));
  const pool = foilsFor(members, category, source);
  return deal(targets, boards).map((boardTargets, i) => {
    const foils = foilsOf[i];
    const add = (count: number, order: readonly Closeness[]) => {
      const wanted = foils.length + count;
      for (const step of order) {
        const candidates = pool.filter((item) => closeness(item, category) === step && !used.has(nameOf(item)));
        const picked = pickByLevel(candidates, level, wanted - foils.length, random, foils);
        foils.push(...picked);
        picked.forEach((item) => used.add(nameOf(item)));
      }
    };
    const missing = boardTargets.length - foils.length;
    const related = Math.round(missing * relatedShare(level));
    add(related, [1, 0, -1]);
    add(missing - related, [-1, 0, 1]);
    return shuffleArray([...boardTargets, ...foils], random);
  });
}

/** Deals items out one by one, so that no board gets two more than another: 10 → 4, 3, 3. */
const deal = (items: readonly Item[], boards: number): Item[][] =>
  Array.from({ length: boards }, (_, board) => items.filter((_, i) => i % boards === board));

/** How many of the foils come from related categories, in the same steps as other exercises' foils. */
function relatedShare(level: number): number {
  if (level < CLOSER_FROM) return 0;
  return level <= CLOSEST_ABOVE ? 0.5 : 1;
}

/**
 * The words that are wrong for the category without any doubt: a card is only a
 * written name, so it must be a valid wrong option for every word of the
 * category (naranja, the colour, is not one for food). One word per name.
 */
function foilsFor(members: readonly Item[], category: string, source: ItemSource): Item[] {
  const outside = source.items.filter((item) => !couldBelongTo(item, category));
  const valid = members.reduce<readonly Item[]>((left, member) => {
    const pool = new Set(source.foilPool(member, 'name'));
    return left.filter((item) => pool.has(item));
  }, outside);
  return [...new Map(valid.map((item) => [nameOf(item), item])).values()];
}

const nameOf = ({ word }: Item) => word.trim().toLowerCase();

/** found: a target tapped. wrong: a foil tapped. missed: a target never tapped. */
export type Verdict = 'found' | 'wrong' | 'missed';

export interface Judgement {
  readonly item: Item;
  readonly verdict: Verdict;
  /** Since the previous judgement, or since the board appeared. */
  readonly responseMs: number;
}

export interface Board {
  readonly category: Category;
  readonly cards: readonly Item[];
  /** In the order they were made. A foil left alone is not one: nothing was decided about it. */
  readonly judgements: readonly Judgement[];
  readonly ended: boolean;
  /** When it appeared or was last tapped. */
  readonly lastAt: number;
}

/** `now`, here and below, is in milliseconds of one monotonic clock (performance.now()). */
export function startBoard(category: Category, cards: readonly Item[], now: number): Board {
  return { category, cards, judgements: [], ended: false, lastAt: now };
}

/**
 * Judge a card. A card already judged, or a board that has ended, does not
 * change. Finding the last target does not end the board: that would tell the
 * patient so, and would spare whoever taps every card the last wrong ones.
 */
export function tapCard(board: Board, item: Item, now: number): Board {
  if (board.ended || judgementOf(board, item)) return board;
  const next = judge(board, [item], belongsTo(item, board.category) ? 'found' : 'wrong', now);
  return { ...next, ended: next.judgements.length === next.cards.length };
}

/** The patient has finished, or the time is up: the targets left are missed. */
export function endBoard(board: Board, now: number): Board {
  if (board.ended) return board;
  return { ...judge(board, untappedTargets(board), 'missed', now), ended: true };
}

function judge(board: Board, items: readonly Item[], verdict: Verdict, now: number): Board {
  const responseMs = now - board.lastAt;
  const judgements = items.map((item) => ({ item, verdict, responseMs }));
  return { ...board, judgements: [...board.judgements, ...judgements], lastAt: now };
}

const targetsOf = ({ cards, category }: Board): Item[] =>
  cards.filter((item) => belongsTo(item, category));

const untappedTargets = (board: Board): Item[] =>
  targetsOf(board).filter((item) => !judgementOf(board, item));

export const judgementOf = ({ judgements }: Board, item: Item): Judgement | undefined =>
  judgements.find((judgement) => judgement.item === item);

export const itemsWith = ({ judgements }: Board, verdict: Verdict): Item[] =>
  judgements.filter((judgement) => judgement.verdict === verdict).map(({ item }) => item);

export interface BoardsResult {
  score: number;
  total: number;
  /** How the score was reached, when it is not simply the words found. */
  explanation?: Message;
  details: { word: Item; correct: boolean }[];
}

/**
 * The result of the boards played, out of their targets. A wrong tap takes away
 * a found word: tapping every card scores nothing, like tapping none. The details
 * are all judgements, so the mistakes are the missed targets and the wrong taps.
 */
export function resultOf(boards: readonly Board[]): BoardsResult {
  const count = (verdict: Verdict) => boards.flatMap((board) => itemsWith(board, verdict)).length;
  const [found, wrong] = [count('found'), count('wrong')];
  const score = Math.max(0, found - wrong);
  const total = boards.flatMap(targetsOf).length;
  return {
    score,
    total,
    ...(wrong > 0 && {
      explanation: {
        key: 'exercises.generative_naming.score_explained',
        params: { found: `${found}`, wrong: `${wrong}`, score: `${score}`, total: `${total}` },
      },
    }),
    details: boards
      .flatMap(({ judgements }) => judgements)
      .map(({ item, verdict }) => ({ word: item, correct: verdict === 'found' })),
  };
}

/** Records the judgements that `after` has and `before` had not. */
export async function recordNew(before: Board, after: Board, language: Language): Promise<void> {
  const made = after.judgements.slice(before.judgements.length);
  await Promise.all(
    made.map(({ item, verdict, responseMs }) =>
      recordTrial({
        itemId: item.id,
        exerciseType: 'generative-naming',
        language,
        response: verdict === 'missed' ? '' : item.word,
        evidence: { kind: 'judgement', category: after.category, correct: verdict === 'found', responseMs },
      })
    )
  );
}
