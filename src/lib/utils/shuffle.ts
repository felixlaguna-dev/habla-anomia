/**
 * Fisher-Yates shuffle — returns a new shuffled array without mutating the input.
 *
 * Single canonical implementation shared across the codebase.
 */
export function shuffleArray<T>(array: readonly T[], random: () => number = Math.random): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
