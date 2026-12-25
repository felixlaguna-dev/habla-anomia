import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { FAMOUS } from './famous';

const STATIC_DIR = resolve(process.cwd(), 'static');

describe('the famous faces deck', () => {
  it('has the people curated from the Commons candidates, Plácido Domingo left out', () => {
    expect(FAMOUS.length).toBe(68);
    expect(new Set(FAMOUS.map((p) => p.id)).size).toBe(FAMOUS.length);
    expect(FAMOUS.some((p) => /domingo/i.test(p.name))).toBe(false);
  });

  it('gives every person a name, an occupation label, a sex, a birth year and a fact', () => {
    for (const person of FAMOUS) {
      expect(person.name, person.id).toBeTruthy();
      expect(person.occupation, person.id).toBeTruthy();
      expect(['f', 'm'], person.id).toContain(person.sex);
      expect(Number.isInteger(person.birth), person.id).toBe(true);
      expect(person.fact, person.id).toBeTruthy();
    }
    // Labels are shared by several people, so wrong labels always exist.
    expect(new Set(FAMOUS.map((p) => p.occupation)).size).toBeGreaterThan(10);
  });

  it('has the photo of every person on disk and a full credit for it', () => {
    for (const person of FAMOUS) {
      expect(person.photo, person.id).toMatch(/^\/faces\/famous\/[a-z0-9-]+\.jpg$/);
      expect(existsSync(join(STATIC_DIR, person.photo)), person.photo).toBe(true);
      expect(person.credit.author, person.id).toBeTruthy();
      expect(person.credit.licence, person.id).toBeTruthy();
      expect(person.credit.page, person.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
  });
});
