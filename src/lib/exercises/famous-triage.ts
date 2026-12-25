// The famous faces deck's one-time triage: who is known by name, who is known
// by face but not by name (the ones to practise), and who is not known.

import { FAMOUS, type FamousPerson } from '$lib/data/people/famous';
import { getSetting, setSetting } from '$lib/db/settings';

export type TriageAnswer = 'known' | 'tip' | 'unknown';
export const FAMOUS_TRIAGE_KEY = 'famous_triage';

/** The answers given so far, by person id. */
export async function getTriage(): Promise<Record<string, TriageAnswer>> {
  return (await getSetting<Record<string, TriageAnswer>>(FAMOUS_TRIAGE_KEY)) ?? {};
}

export async function saveTriage(answers: Record<string, TriageAnswer>): Promise<void> {
  await setSetting(FAMOUS_TRIAGE_KEY, answers);
}

/** Done once every person of the deck has an answer. */
export function isTriageDone(triage: Record<string, TriageAnswer>): boolean {
  return FAMOUS.every((person) => person.id in triage);
}

/** The people to practise: known by face, not by name. */
export function peopleToPractise(triage: Record<string, TriageAnswer>): FamousPerson[] {
  return FAMOUS.filter((person) => triage[person.id] === 'tip');
}
