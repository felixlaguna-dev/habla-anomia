import { describe, it, expect } from 'vitest';
import {
  FIGURE_RETURNS, WORD_RETURNS,
  advanceQueue, createQueue, currentPresentation, queueProgress, skipCurrent,
  type Presentation, type ReturnDirections, type SessionQueue,
} from './session-queue';
import type { Grade } from './grading';

interface Item { id: string }
interface Played extends Presentation<Item> {
  grade: Grade | null;
  /** Presentations of other items still queued when this one was shown. */
  waiting: number;
}
const items = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: String(i + 1) }));
const label = (p: Presentation<Item>) => (p.pass === 0 ? p.item.id : `${p.item.id}${p.direction}${p.pass}`);

/** Play a whole session; `grade` decides each naming trial, place trials have no grade. */
function play(n: number, returns: ReturnDirections, grade: (p: Presentation<Item>) => Grade): Played[] {
  const shown: Played[] = [];
  let queue: SessionQueue<Item> = createQueue(items(n), () => returns);
  for (let p = currentPresentation(queue); p; p = currentPresentation(queue)) {
    const played = { ...p, grade: p.direction === 'name' ? grade(p) : null, waiting: queue.upcoming.length - 1 };
    shown.push(played);
    if (shown.length > n * 3) throw new Error('session does not terminate');
    queue = advanceQueue(queue, played.grade);
  }
  return shown;
}
const missing = (...ids: string[]) => (p: Presentation<Item>): Grade => ids.includes(p.item.id) ? 'lapse' : 'full';
const missedOnce = (id: string) => (p: Presentation<Item>): Grade => p.item.id === id && p.pass === 0 ? 'lapse' : 'full';
const sequence = (...args: Parameters<typeof play>) => play(...args).map(label).join(' ');

describe('session queue rules', () => {
  it('plays first presentations in order, naming, when everything is retrieved', () => {
    expect(sequence(5, WORD_RETURNS, () => 'full')).toBe('1 2 3 4 5');
  });

  it('returns a missed item after four others, then at the end', () => {
    expect(sequence(8, WORD_RETURNS, missing('1'))).toBe('1 2 3 4 5 1name1 6 7 8 1name2');
  });

  it('treats partial like lapse: only full leaves the queue', () => {
    expect(sequence(8, WORD_RETURNS, (p) => (p.item.id === '1' ? 'partial' : 'full')))
      .toBe('1 2 3 4 5 1name1 6 7 8 1name2');
  });

  it('drops the second return once the first one is graded full', () => {
    expect(sequence(8, WORD_RETURNS, missedOnce('1'))).toBe('1 2 3 4 5 1name1 6 7 8');
  });

  it('puts the first return last when exactly three others remain', () => {
    expect(sequence(6, WORD_RETURNS, missedOnce('3'))).toBe('1 2 3 4 5 6 3name1');
  });

  it('drops a first return that fewer than three others would separate', () => {
    expect(sequence(6, WORD_RETURNS, missing('4'))).toBe('1 2 3 4 5 6');
    expect(sequence(10, WORD_RETURNS, missing('9'))).toBe('1 2 3 4 5 6 7 8 9 10');
  });

  it('drops a second return that fewer than three others would separate', () => {
    expect(sequence(7, WORD_RETURNS, missing('1'))).toBe('1 2 3 4 5 1name1 6 7');
  });

  it('gives a missed figure item its place trial and then its name trial at the end', () => {
    expect(sequence(8, FIGURE_RETURNS, missing('1'))).toBe('1 2 3 4 5 1place1 6 7 8 1name2');
  });

  it('gives each item its own kind of return', () => {
    let queue = createQueue(items(8), ({ id }) => (id === '1' ? WORD_RETURNS : FIGURE_RETURNS));
    queue = advanceQueue(advanceQueue(queue, 'lapse'), 'lapse');
    expect(queue.upcoming.filter((p) => p.pass === 1).map(label)).toEqual(['1name1', '2place1']);
  });

  it('may end a figure session on a place trial when the naming return has no room', () => {
    expect(sequence(5, FIGURE_RETURNS, missing('1'))).toBe('1 2 3 4 5 1place1');
  });

  it.each([1, 2, 3])('has no returns in a session of %i', (n) => {
    expect(play(n, WORD_RETURNS, () => 'lapse')).toHaveLength(n);
    expect(play(n, FIGURE_RETURNS, () => 'lapse')).toHaveLength(n);
  });

  it.each([
    [5, '1 2 3 4 5 1* 2*'],
    [10, '1 2 3 4 5 1* 2* 3* 4* 5* 6 7 8 9 10 1name2 2name2 3name2 4name2 5name2'],
    [15, '1 2 3 4 5 1* 2* 3* 4* 5* 6 7 8 9 10 6* 7* 11 12 13 14 15 1name2 2name2 3name2 4name2 5name2 6name2 7name2'],
  ])('plays %i items, all missed', (n, expected) => {
    expect(sequence(n, WORD_RETURNS, () => 'lapse')).toBe(expected.replaceAll('*', 'name1'));
    expect(sequence(n, FIGURE_RETURNS, () => 'lapse')).toBe(expected.replaceAll('*', 'place1'));
  });

  it('does not spend the item cap on items that were named', () => {
    expect(sequence(8, WORD_RETURNS, (p) => (p.pass === 0 && +p.item.id >= 2 && +p.item.id <= 5 ? 'lapse' : 'full')))
      .toBe('1 2 3 4 5 6 2name1 3name1 4name1 5name1 7 8');
  });

  it('does not spend the item cap on a return that was dropped', () => {
    const queue = createQueue(items(3), () => WORD_RETURNS);
    expect(advanceQueue(queue, 'lapse').returningItemsLeft).toBe(queue.returningItemsLeft);
  });

  it('rejects a grade that does not match the direction', () => {
    let queue = createQueue(items(8), () => FIGURE_RETURNS);
    expect(() => advanceQueue(queue, null)).toThrow(/grade/);
    queue = advanceQueue(queue, 'lapse');
    for (let i = 0; i < 4; i++) queue = advanceQueue(queue, 'full');
    expect(currentPresentation(queue)).toMatchObject({ item: { id: '1' }, direction: 'place' });
    expect(() => advanceQueue(queue, 'full')).toThrow(/grade/);
    expect(advanceQueue(queue, null).upcoming.map(label)).toEqual(['6', '7', '8', '1name2']);
  });

  it('reports progress over first presentations and flags returns', () => {
    let queue = createQueue(items(4), () => WORD_RETURNS);
    expect(queueProgress(queue)).toEqual({ done: 0, total: 4, isReturn: false });
    queue = advanceQueue(queue, 'lapse');
    expect(queueProgress(queue)).toEqual({ done: 1, total: 4, isReturn: false });
    for (let i = 0; i < 3; i++) queue = advanceQueue(queue, 'full');
    expect(queueProgress(queue)).toEqual({ done: 4, total: 4, isReturn: true });
    queue = advanceQueue(queue, 'full');
    expect(currentPresentation(queue)).toBeUndefined();
    expect(queueProgress(queue)).toEqual({ done: 4, total: 4, isReturn: false });
    expect(advanceQueue(queue, 'full')).toBe(queue);
  });

  it('is finished from the start when there are no items', () => {
    expect(currentPresentation(createQueue([], () => WORD_RETURNS))).toBeUndefined();
  });

  it('drops the current presentation when it cannot be asked, without a return', () => {
    const queue = createQueue(items(6), () => WORD_RETURNS);
    const after = skipCurrent(queue);
    expect(after.upcoming.map(label)).toEqual(['2', '3', '4', '5', '6']);
    expect(after.total).toBe(6);
    expect(after.returningItemsLeft).toBe(queue.returningItemsLeft);
    expect(queueProgress(after)).toEqual({ done: 1, total: 6, isReturn: false });
  });

  it('skips a return without giving the item another', () => {
    let queue = createQueue(items(5), () => WORD_RETURNS);
    queue = advanceQueue(queue, 'lapse'); // 1 comes back after four others
    queue = advanceQueue(queue, 'full');
    queue = advanceQueue(queue, 'full');
    queue = advanceQueue(queue, 'full');
    queue = advanceQueue(queue, 'full');
    expect(label(queue.upcoming[0])).toBe('1name1');
    expect(skipCurrent(queue).upcoming).toEqual([]);
  });

  it('rejects repeated items', () => {
    expect(() => createQueue([{ id: 'a' }, { id: 'a' }], () => WORD_RETURNS)).toThrow(/repeated/);
  });
});

/** Mulberry32: small seeded generator, so every run plays the same sessions. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe.each([['words', WORD_RETURNS], ['figures', FIGURE_RETURNS]] as const)(
  'session queue properties: %s',
  (_, returns) => {
    it('hold over 200 random sessions', () => {
      const random = seeded(20261223);
      for (let session = 0; session < 200; session++) {
        const n = 1 + Math.floor(random() * 15);
        const pMiss = random();
        const shown = play(n, returns, () =>
          random() >= pMiss ? 'full' : random() < 0.5 ? 'partial' : 'lapse');
        const trace = `n=${n}: ${shown.map(label).join(' ')}`;
        const ids = (played: Played[]) => played.map((p) => p.item.id);

        expect(ids(shown.filter((p) => p.pass === 0)), trace).toEqual(ids(play(n, returns, () => 'full')));

        // Exactly the first items missed with room for a return come back, up to half of all items.
        const eligible = shown.filter((p) => p.pass === 0 && p.grade !== 'full' && p.waiting >= 3);
        expect(ids(shown.filter((p) => p.pass === 1)), trace).toEqual(ids(eligible.slice(0, Math.floor(n / 2))));

        for (const { id } of items(n)) {
          const at = shown.flatMap((p, i) => (p.item.id === id ? [i] : []));
          const mine = at.map((i) => shown[i]);
          expect(mine.map((p) => p.pass), trace).toEqual([0, 1, 2].slice(0, mine.length));
          expect(mine.map((p) => p.direction), trace).toEqual(['name', ...returns].slice(0, mine.length));

          const [first, second, third] = mine;
          if (second) {
            expect(at[1] - at[0] - 1, trace).toBe(Math.min(4, first.waiting));
            // The second return happens exactly when it is needed and has room.
            expect(third !== undefined, trace).toBe(second.grade !== 'full' && second.waiting >= 3);
          }
          if (third) expect(at[2] - at[1] - 1, trace).toBeGreaterThanOrEqual(second.waiting);
          at.slice(1).forEach((i, k) => expect(i - at[k] - 1, trace).toBeGreaterThanOrEqual(3));
        }
      }
    });
  }
);
