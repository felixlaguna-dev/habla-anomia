import { expect, it } from 'vitest';
import { longestWord } from './longest-word';

it('finds the longest stretch that cannot be broken', () => {
  expect(longestWord('Francia')).toBe(7);
  expect(longestWord('Donostia-San Sebastián')).toBe(9);
});
