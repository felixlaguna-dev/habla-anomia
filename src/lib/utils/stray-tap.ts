const SETTLE_MS = 400;

/**
 * Whether a tap comes so soon after the screen changed that it was meant for
 * what was there before: the second tap of an unsteady hand must not choose an
 * option that has just appeared under the finger.
 */
export const isStrayTap = (changedAt: number, now: number): boolean => now - changedAt < SETTLE_MS;
