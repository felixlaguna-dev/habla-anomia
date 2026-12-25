import { expect, it } from 'vitest';
import { isStrayTap } from './stray-tap';

it('a tap right after the screen changed is not meant for the new screen', () => {
  expect(isStrayTap(1000, 1399)).toBe(true);
  expect(isStrayTap(1000, 1400)).toBe(false);
});
