import { describe, it, expect } from 'vitest';
import {
  clampLevel,
  targetDifficultyFromAccuracy,
  computeEMAUpdate,
  MIN_LEVEL,
  MAX_LEVEL,
  EMA_ALPHA,
} from './adaptive-difficulty';

describe('clampLevel', () => {
  it('clamps values below 1.0 to 1.0', () => {
    expect(clampLevel(0)).toBe(MIN_LEVEL);
    expect(clampLevel(-5)).toBe(MIN_LEVEL);
    expect(clampLevel(0.99)).toBe(MIN_LEVEL);
  });

  it('clamps values above 5.0 to 5.0', () => {
    expect(clampLevel(6)).toBe(MAX_LEVEL);
    expect(clampLevel(100)).toBe(MAX_LEVEL);
    expect(clampLevel(5.01)).toBe(MAX_LEVEL);
  });

  it('passes through values within [1.0, 5.0]', () => {
    expect(clampLevel(1.0)).toBe(1.0);
    expect(clampLevel(3.5)).toBe(3.5);
    expect(clampLevel(5.0)).toBe(5.0);
  });
});

describe('targetDifficultyFromAccuracy', () => {
  it('maps < 60% to 1.5', () => {
    expect(targetDifficultyFromAccuracy(0)).toBe(1.5);
    expect(targetDifficultyFromAccuracy(59.9)).toBe(1.5);
  });

  it('maps 60–75% to 2.5', () => {
    expect(targetDifficultyFromAccuracy(60)).toBe(2.5);
    expect(targetDifficultyFromAccuracy(74.9)).toBe(2.5);
  });

  it('maps 75–85% to 3.5', () => {
    expect(targetDifficultyFromAccuracy(75)).toBe(3.5);
    expect(targetDifficultyFromAccuracy(84.9)).toBe(3.5);
  });

  it('maps ≥ 85% to 4.5', () => {
    expect(targetDifficultyFromAccuracy(85)).toBe(4.5);
    expect(targetDifficultyFromAccuracy(100)).toBe(4.5);
  });
});

describe('computeEMAUpdate', () => {
  it('blends target with old level using alpha', () => {
    // α=0.3: 0.3 * 3.0 + 0.7 * 1.0 = 0.9 + 0.7 = 1.6
    expect(computeEMAUpdate(1.0, 3.0)).toBeCloseTo(1.6, 5);
  });

  it('uses default alpha of 0.3', () => {
    const withDefault = computeEMAUpdate(2.0, 4.0);
    const explicit = computeEMAUpdate(2.0, 4.0, EMA_ALPHA);
    expect(withDefault).toBe(explicit);
  });

  it('clamps the result to [1.0, 5.0]', () => {
    expect(computeEMAUpdate(1.0, 0)).toBe(MIN_LEVEL);
    expect(computeEMAUpdate(5.0, 100)).toBe(MAX_LEVEL);
  });
});
