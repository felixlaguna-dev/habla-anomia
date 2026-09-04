import { describe, it, expect } from 'vitest';
import { EXERCISE_REGISTRY } from './registry';

describe('EXERCISE_REGISTRY capabilities', () => {
  it('category-sorting is the only exercise requiring a category spread', () => {
    const spreadTypes = EXERCISE_REGISTRY
      .filter((meta) => meta.requiresCategorySpread)
      .map((meta) => meta.type);
    expect(spreadTypes).toEqual(['category-sorting']);
  });
});
