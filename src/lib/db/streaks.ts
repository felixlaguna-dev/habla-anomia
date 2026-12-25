import { addDays } from '$lib/engine/spaced-repetition';
import { dayKey } from '$lib/utils/day-key';
import { getSetting, setSetting } from './settings';

const KEY_LAST_ACTIVE = 'lastActiveDate';
const KEY_CURRENT_STREAK = 'currentStreak';
const KEY_LONGEST_STREAK = 'longestStreak';

export interface StreakInfo {
  current: number;
  longest: number;
  lastActive: string | null;
}

/**
 * Update the streak after a session is completed.
 *
 * - If lastActiveDate is today → do nothing (already counted)
 * - If lastActiveDate is yesterday → increment currentStreak
 * - If lastActiveDate is older → reset to 1
 * - If no lastActiveDate → set to 1 (first ever)
 * Always update longestStreak if currentStreak beats it.
 */
export async function updateStreak(): Promise<void> {
  const now = new Date();
  const today = dayKey(now);
  const yesterday = dayKey(addDays(now, -1));

  const lastActive: string | null = await getSetting<string>(KEY_LAST_ACTIVE);
  let currentStreak: number = (await getSetting<number>(KEY_CURRENT_STREAK)) ?? 0;
  let longestStreak: number = (await getSetting<number>(KEY_LONGEST_STREAK)) ?? 0;

  if (lastActive === today) {
    // Already active today, nothing to do
    return;
  }

  if (lastActive === yesterday) {
    // Consecutive day
    currentStreak++;
  } else {
    // Streak broken or first session ever
    currentStreak = 1;
  }

  if (currentStreak > longestStreak) {
    longestStreak = currentStreak;
  }

  await setSetting(KEY_LAST_ACTIVE, today);
  await setSetting(KEY_CURRENT_STREAK, currentStreak);
  await setSetting(KEY_LONGEST_STREAK, longestStreak);
}

/**
 * Get current streak info.
 */
export async function getStreakInfo(): Promise<StreakInfo> {
  const current: number = (await getSetting<number>(KEY_CURRENT_STREAK)) ?? 0;
  const longest: number = (await getSetting<number>(KEY_LONGEST_STREAK)) ?? 0;
  const lastActive: string | null = await getSetting<string>(KEY_LAST_ACTIVE);

  return { current, longest, lastActive };
}
