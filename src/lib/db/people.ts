// The personal faces deck, "Mi gente": people with a photo, kept on this device.

import type { Person } from '$lib/types';
import { db } from './database';

/** A new id for a person. */
export const newPersonId = () =>
  `person-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Everyone of Mi gente, oldest first. */
export const getPeople = (): Promise<Person[]> => db.people.orderBy('created_at').toArray();

/** Adds a person or replaces the one with the same id. */
export async function savePerson(person: Person): Promise<void> {
  await db.people.put(person);
}

/**
 * Removes a person and their scheduler card; their attempts stay as history,
 * like those of a word taken out of the bank.
 */
export async function deletePerson(id: string): Promise<void> {
  await db.transaction('rw', db.people, db.spacedRepetition, async () => {
    await db.people.delete(id);
    await db.spacedRepetition.where('word_id').equals(id).delete();
  });
}
