import { computeEMAUpdate, targetDifficultyFromAccuracy } from '$lib/engine/adaptive-difficulty';
import type { Grade } from '$lib/engine/grading';
import { learningSet, planSession, type FocusKind } from '$lib/engine/selection';
import { LEARNED, addDays, isDue, schedule, type Card } from '$lib/engine/spaced-repetition';
import type { Item } from '$lib/types';

export interface Day {
  naming: Item[];
  support: Item[];
  /** Items of the naming session that had no card. */
  introduced: number;
  /** Items of the naming session that fell back into the learning set. */
  relapsed: number;
  /** Reviews due that morning, over all items. */
  due: number;
  /** Days the longest-waiting of them was overdue. */
  longestWait: number;
  /** Learning set before the naming session, within the bank it drew from. */
  learningBefore: number;
  /** Learning set after it, over all items. */
  learningAfter: number;
  /** Learning set and due items at the time of the support session. */
  learningIds: ReadonlySet<string>;
  dueIds: ReadonlySet<string>;
  /** Items ever named. */
  covered: number;
}

export interface Patient {
  /** The grade a naming trial ends with. */
  grade: (item: Item, card: Card | undefined) => Grade;
  /** Whether the patient practises on a day (0 = the first). Every day by default. */
  practises?: (day: number) => boolean;
  /** The bank the naming session of a day draws from. The whole bank by default. */
  choose?: (bank: readonly Item[], day: number) => readonly Item[];
}

/**
 * A patient who does one naming session and then one support session on each day
 * of practice. Cards go through the real scheduler; the level follows naming
 * accuracy. Days without practice are left out of the result.
 */
export function simulate(
  bank: readonly Item[],
  days: number,
  { grade, practises = () => true, choose = (all) => all }: Patient,
  random: () => number
): Day[] {
  const cards = new Map<string, Card>();
  let level = 1;
  const result: Day[] = [];
  for (let d = 0; d < days; d++) {
    if (!practises(d)) continue;
    const today = addDays(new Date(2026, 0, 1), d);
    const plan = (focus: FocusKind, from: readonly Item[]) =>
      planSession({ bank: from, cards, focus, level, length: 10, today }, random);
    const idsOf = (items: readonly Item[]) => new Set(items.map(({ id }) => id));
    const dueNow = () => bank.filter(({ id }) => cards.has(id) && isDue(cards.get(id)!, today));

    const due = dueNow();
    const waits = due.map(({ id }) => (+today - +cards.get(id)!.next_review) / 86_400_000);
    const before = idsOf(learningSet(bank, cards, today));
    const chosen = choose(bank, d);
    const naming = plan('naming', chosen);
    const introduced = naming.filter(({ id }) => !cards.has(id)).length;
    let relapsed = 0;
    const grades = naming.map((item) => {
      const card = cards.get(item.id);
      const result = grade(item, card);
      const next = schedule(card, result, today);
      if (card && !before.has(item.id) && next.interval < LEARNED) relapsed++;
      cards.set(item.id, next);
      return result;
    });
    if (naming.length > 0) {
      const right = grades.filter((g) => g !== 'lapse').length;
      level = computeEMAUpdate(level, targetDifficultyFromAccuracy((100 * right) / naming.length));
    }

    const learning = learningSet(bank, cards, today);
    result.push({
      naming,
      introduced,
      relapsed,
      due: due.length,
      longestWait: Math.round(Math.max(0, ...waits)),
      learningBefore: chosen.filter(({ id }) => before.has(id)).length,
      learningAfter: learning.length,
      learningIds: idsOf(learning),
      dueIds: idsOf(dueNow()),
      support: plan('support', bank),
      covered: cards.size,
    });
  }
  return result;
}

/** Mostly retrieves, often only recognises, and lapses once in ten reviews (one in five when new). */
const mixedGrade = (random: () => number): Patient['grade'] => (_, card) => {
  const chance = random();
  if (!card) return chance < 0.4 ? 'full' : chance < 0.8 ? 'partial' : 'lapse';
  return chance < 0.6 ? 'full' : chance < 0.9 ? 'partial' : 'lapse';
};

export const PATIENTS = {
  retrieves: (): Patient => ({ grade: () => 'full' }),
  recognises: (): Patient => ({ grade: () => 'partial' }),
  mixed: (random: () => number): Patient => ({ grade: mixedGrade(random) }),
  /** Four days a week, and three weeks away every third month. */
  'misses days': (random: () => number): Patient => ({
    grade: mixedGrade(random),
    practises: (day) => day % 7 < 4 && day % 90 < 69,
  }),
  /** Another category every day. */
  'rotates categories': (random: () => number): Patient => ({
    grade: mixedGrade(random),
    choose: (bank, day) => {
      const categories = [...new Set(bank.flatMap((item) => item.categories))];
      return bank.filter((item) => item.categories.includes(categories[day % categories.length]));
    },
  }),
};
