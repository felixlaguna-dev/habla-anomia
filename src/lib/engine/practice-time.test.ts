import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MAX_TRIAL_MS,
  isReturning,
  lastDays,
  milestoneOf,
  practiceByDay,
  practiceIn,
  totalPractice,
  weekOf,
  type TimedAttempt,
} from './practice-time';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const systemZone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Madrid';
});
afterAll(() => {
  if (systemZone === undefined) delete process.env.TZ;
  else process.env.TZ = systemZone;
});

/** An attempt recorded at `time` whose first tap took `seconds`. */
function attempt(time: string | number, seconds = 10): TimedAttempt {
  return { timestamp: new Date(time), response_time_ms: seconds * SECOND };
}

const total = (attempts: TimedAttempt[]) => totalPractice(practiceByDay(attempts));

describe('practiceByDay', () => {
  it('is empty without attempts', () => {
    expect(practiceByDay([]).size).toBe(0);
    expect(total([])).toBe(0);
  });

  it('counts the answering time of the first attempt and the gaps after it', () => {
    expect(
      total([
        attempt('2026-12-21T10:00:10', 10),
        attempt('2026-12-21T10:00:25', 13),
        attempt('2026-12-21T10:00:45', 18),
      ])
    ).toBe(10 * SECOND + 15 * SECOND + 20 * SECOND);
  });

  it('does not depend on the order of the rows', () => {
    const rows = [attempt('2026-12-21T10:00:45'), attempt('2026-12-21T10:00:10'), attempt('2026-12-21T10:00:25')];
    expect(total(rows)).toBe(45 * SECOND);
  });

  it('allows 90 seconds for one attempt', () => expect(MAX_TRIAL_MS).toBe(90 * SECOND));

  it.each([
    ['89 s: all of it', 89, 89],
    ['90 s: all of it', 90, 90],
    ['91 s: capped', 91, 90],
    ['4 min: capped, still the same sitting', 240, 90],
    ['5 min: capped, still the same sitting', 300, 90],
    ['5 min 1 s: a new sitting, only its own answering time', 301, 20],
    ['6 min: a new sitting', 360, 20],
  ])('after a gap of %s', (_, gap, counted) => {
    const start = +new Date('2026-12-21T10:00:00');
    expect(total([attempt(start, 10), attempt(start + gap * SECOND, 20)])).toBe((10 + counted) * SECOND);
  });

  it.each([
    [89, 89],
    [91, 90],
    [3 * 3600, 90],
  ])('caps the answering time that starts a sitting: %d s → %d s', (seconds, counted) => {
    expect(total([attempt('2026-12-21T13:00:00', seconds)])).toBe(counted * SECOND);
  });

  it('ignores a negative time, stored when the clock was set back', () => {
    const row = { ...attempt('2026-12-21T10:00:00', -7200), report_time_ms: 8 * SECOND };
    expect(total([row])).toBe(8 * SECOND);
    expect(total([{ ...row, report_time_ms: -HOUR, response_time_ms: 5 * SECOND }])).toBe(5 * SECOND);
  });

  it('includes the time taken by the self-report', () => {
    const row = { ...attempt('2026-12-21T10:00:00', 6), report_time_ms: 8 * SECOND };
    expect(total([row])).toBe(14 * SECOND);
  });

  it('counts a board that records all its items at the end once', () => {
    const end = +new Date('2026-12-21T10:01:00');
    expect(total([0, 1, 2, 2, 3].map((ms) => attempt(end + ms, 50)))).toBe(50 * SECOND + 3);
  });

  it('counts a practised day even when an attempt has no measured time', () => {
    const byDay = practiceByDay([{ timestamp: new Date('2026-12-21T10:00:00') }]);
    expect([...byDay]).toEqual([['2026-12-21', 0]]);
  });

  it('never goes down when attempts are added', () => {
    const rows = [0, 20, 95, 200, 215, 400, 5000].map((s) => attempt(+new Date('2026-12-21T10:00:00') + s * SECOND, 12));
    const totals = rows.map((_, i) => total(rows.slice(0, i + 1)));
    expect(totals).toEqual([...totals].sort((a, b) => a - b));
  });

  it('splits a session crossing midnight by the day of each answer, losing nothing', () => {
    const byDay = practiceByDay([
      attempt('2026-12-21T23:59:30', 10),
      attempt('2026-12-21T23:59:50', 15),
      attempt('2026-12-22T00:00:05', 12),
    ]);
    expect([...byDay]).toEqual([
      ['2026-12-21', 30 * SECOND],
      ['2026-12-22', 15 * SECOND],
    ]);
  });

  it('measures real time across both clock changes', () => {
    // 2026-03-29 02:00 → 03:00 and 2026-10-25 03:00 → 02:00 in Madrid.
    for (const change of ['2026-03-29T01:00:00Z', '2026-10-25T01:00:00Z']) {
      const at = +new Date(change);
      expect(new Date(at - 1).getTimezoneOffset()).not.toBe(new Date(at).getTimezoneOffset());
      expect(total([attempt(at - 10 * SECOND, 5), attempt(at + 10 * SECOND, 5)])).toBe(25 * SECOND);
    }
  });
});

describe('day ranges', () => {
  const MONDAY_WEEK = [
    '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27',
  ];

  it('a week runs from Monday to Sunday', () => {
    for (const today of ['2026-12-21T00:00:00', '2026-12-23T12:00:00', '2026-12-27T23:59:59']) {
      expect(weekOf(new Date(today))).toEqual(MONDAY_WEEK);
    }
    expect(weekOf(new Date('2026-12-28T00:00:00'))[0]).toBe('2026-12-28');
  });

  it('a week with a clock change still has seven different days', () => {
    expect(weekOf(new Date('2026-10-25T23:30:00'))).toEqual([
      '2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25',
    ]);
  });

  it('lastDays ends today', () => {
    expect(lastDays(new Date('2026-03-01T08:00:00'), 3)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
  });

  it('practiceIn adds up time and practised days inside the range only', () => {
    const byDay = practiceByDay([
      attempt('2026-12-20T18:00:00', 60),
      attempt('2026-12-21T18:00:00', 20),
      attempt('2026-12-23T18:00:00', 30),
    ]);
    expect(practiceIn(byDay, MONDAY_WEEK)).toEqual({ ms: 50 * SECOND, days: 2 });
  });
});

describe('milestoneOf', () => {
  it.each([
    ['0 h', 0, 0, 0, 20, 0],
    ['19 h 59 min', 20 * HOUR - MINUTE, 0, 0, 20, 99],
    ['exactly 20 h', 20 * HOUR, 1, 20, 40, 50],
    ['47 h', 47 * HOUR, 2, 40, 60, 78],
  ])('%s', (_, ms, reached, reachedHours, nextHours, percent) => {
    const milestone = milestoneOf(ms);
    expect(milestone).toMatchObject({ reached, reachedHours, nextHours });
    expect(Math.floor(milestone.percent)).toBe(percent);
  });
});

describe('isReturning', () => {
  const today = new Date('2026-12-23T08:00:00');

  it('is true from the third calendar day on, whatever the hour', () => {
    expect(isReturning(new Date('2026-12-20T23:59:00'), today)).toBe(true);
    expect(isReturning(new Date('2026-11-01T10:00:00'), today)).toBe(true);
  });

  it('is false for more recent practice', () => {
    expect(isReturning(new Date('2026-12-21T00:01:00'), today)).toBe(false);
    expect(isReturning(new Date('2026-12-23T07:00:00'), today)).toBe(false);
  });

  it('is false for someone who has never practised', () => {
    expect(isReturning(undefined, today)).toBe(false);
  });
});
