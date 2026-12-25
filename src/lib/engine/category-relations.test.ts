import { describe, it, expect } from 'vitest';
import { CATEGORIES } from '$lib/types';
import { categoriesWithout, closeness, couldBelongTo } from './category-relations';

const of = (...categories: string[]) => ({ categories });

describe('closeness', () => {
  it('tells related, distant and other categories apart', () => {
    expect(closeness(of('household'), 'clothing')).toBe(1);
    expect(closeness(of('vehicles'), 'clothing')).toBe(-1);
    expect(closeness(of('music'), 'clothing')).toBe(0);
  });

  it('is the same in both directions, and never both related and distant', () => {
    for (const a of CATEGORIES) {
      for (const b of CATEGORIES) expect(closeness(of(a), b), `${a}, ${b}`).toBe(closeness(of(b), a));
    }
  });

  it('has a related and a distant category for every one', () => {
    for (const category of CATEGORIES) {
      const found = new Set(CATEGORIES.map((c) => closeness(of(c), category)));
      expect(found, category).toEqual(new Set([-1, 0, 1]));
    }
  });

  it('is that of the closest category of an item with several', () => {
    expect(closeness(of('vehicles', 'places'), 'food')).toBe(-1);
    expect(closeness(of('vehicles', 'tools'), 'food')).toBe(0);
    expect(closeness(of('vehicles', 'nature'), 'food')).toBe(1);
  });
});

it('couldBelongTo: its own categories, those it is borderline in, and nature for what is natural', () => {
  expect(couldBelongTo({ categories: ['body-parts'], borderline: ['toys'] }, 'toys')).toBe(true);
  expect(couldBelongTo(of('places', 'nature'), 'nature')).toBe(true);
  for (const natural of ['animals', 'weather', 'food']) {
    expect(couldBelongTo(of(natural), 'nature'), natural).toBe(true);
  }
  expect(couldBelongTo(of('nature'), 'animals')).toBe(false);
  expect(couldBelongTo(of('tools'), 'nature')).toBe(false);
});

it('categoriesWithout: all that are wrong for the item without any doubt', () => {
  const without = categoriesWithout({ categories: ['vehicles', 'sports'], borderline: ['toys'] });
  expect([...without, 'vehicles', 'sports', 'toys'].sort()).toEqual([...CATEGORIES].sort());
  expect(categoriesWithout(of('animals'))).not.toContain('nature');
});
