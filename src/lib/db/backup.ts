import { db } from './database';
import {
  FORMERLY_MASTERED_KEY,
  countFormerlyMastered,
  normalizeAttempt,
  normalizeCards,
  normalizeSession,
  type StoredAttempt,
  type StoredCard,
  type StoredSession,
} from './normalize';
import { SEED_VERSION_PREFIX } from './words';
import { LANGUAGES } from '$lib/types';

/** The user's data. Words are left out: they are seeded from the app itself. */
export async function exportBackup() {
  return {
    attempts: await db.attempts.toArray(),
    sessions: await db.sessions.toArray(),
    spacedRepetition: await db.spacedRepetition.toArray(),
    settings: await db.settings.toArray(),
    people: await Promise.all(
      (await db.people.toArray()).map(async ({ photo, ...person }) => ({
        ...person,
        photo: await blobToDataUrl(photo),
      }))
    ),
    exportedAt: new Date().toISOString(),
  };
}

/** A person of the backup: the photo travels in the file as a data URL. */
export interface BackupPerson {
  id: string;
  name: string;
  relation: string;
  sex?: 'f' | 'm';
  photo: string;
  created_at: number;
}

/** A backup file written by any version of the app, checked by {@link parseBackup}. */
export interface BackupFile {
  attempts: StoredAttempt[];
  sessions: StoredSession[];
  spacedRepetition: StoredCard[];
  settings: { key: string; value: unknown }[];
  /** The personal faces deck, photos included; absent from files of versions before faces. */
  people: BackupPerson[];
  exportedAt?: string;
}

/** What a backup holds, for the user to recognise it before restoring. */
export function summarizeBackup({ attempts, sessions, people, exportedAt }: BackupFile) {
  return {
    exportedAt: exportedAt === undefined ? undefined : new Date(exportedAt),
    sessions: sessions.length,
    /** Different words and map entities practised. */
    items: new Set(attempts.map((a) => a.word_id)).size,
    people: people.length,
  };
}

/** Read a backup file; null unless every row of every table is well formed. */
export function parseBackup(text: string): BackupFile | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!matches(BACKUP)(data)) return null;
  const file = data as BackupFile;
  // Files written before the faces deck have no people at all.
  file.people ??= [];
  return file;
}

/**
 * Replace the progress on this device with a backup's and apply its settings
 * over the current ones, all or nothing. A setting the file does not have (older
 * files lack newer ones) keeps its value. Rows get new ids: a file's ids mean
 * nothing here.
 */
export async function restoreBackup(file: BackupFile): Promise<void> {
  await db.transaction('rw', [db.attempts, db.sessions, db.spacedRepetition, db.settings, db.people], async () => {
    await db.attempts.clear();
    await db.attempts.bulkAdd(file.attempts.map(normalizeAttempt).map(withoutId));
    await db.sessions.clear();
    await db.sessions.bulkAdd(file.sessions.map(normalizeSession).map(withoutId));
    await db.spacedRepetition.clear();
    await db.spacedRepetition.bulkAdd(normalizeCards(file.spacedRepetition, new Date()).map(withoutId));
    await db.settings.delete(FORMERLY_MASTERED_KEY); // it described the progress just replaced
    await db.settings.bulkPut(file.settings.filter((s) => !describesDevice(s)));
    const formerlyMastered = countFormerlyMastered(file.spacedRepetition);
    if (formerlyMastered > 0) await db.settings.put({ key: FORMERLY_MASTERED_KEY, value: formerlyMastered });
    await db.people.clear();
    await db.people.bulkAdd(
      await Promise.all(file.people.map(async ({ photo, ...person }) => ({ ...person, photo: await dataUrlToBlob(photo) })))
    );
  });
}

// ─── Photos ──────────────────────────────────────────────────────────────

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chars: string[] = [];
  for (let i = 0; i < bytes.length; i += 0x8000) {
    chars.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
  }
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(chars.join(''))}`;
}

async function dataUrlToBlob(url: string): Promise<Blob> {
  const comma = url.indexOf(',');
  const type = /^data:([^;]+)/.exec(url.slice(0, comma))?.[1] ?? 'image/jpeg';
  const binary = atob(url.slice(comma + 1));
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new Blob([bytes], { type });
}

/**
 * The word-bank version says which words this device has stored. Taking it from
 * a file would make the app skip a word update it still needs.
 */
function describesDevice({ key }: { key: string }): boolean {
  return key.startsWith(SEED_VERSION_PREFIX);
}

function withoutId<T extends { id?: number }>({ id, ...row }: T): Omit<T, 'id'> {
  return row;
}

// ─── File format ─────────────────────────────────────────────────────────

type Check = (value: unknown) => boolean;

const isString: Check = (v) => typeof v === 'string';
const isBoolean: Check = (v) => typeof v === 'boolean';
const isNumber: Check = (v) => typeof v === 'number';
const isDate: Check = (v) => typeof v === 'string' && !isNaN(Date.parse(v));
const isPresent: Check = (v) => v !== undefined;
const isLanguage: Check = (v) => LANGUAGES.some((l) => l.value === v);
const oneOf = (...values: unknown[]): Check => (v) => values.includes(v);
const optional = (check: Check): Check => (v) => v === undefined || check(v);
const isPhotoData: Check = (v) => typeof v === 'string' && v.startsWith('data:image/') && v.includes(';base64,');
/** JSON writes a number or date that overflowed as null; normalizeCard repairs those. */
const orNull = (check: Check): Check => (v) => v === null || check(v);
const listOf = (check: Check): Check => (v) => Array.isArray(v) && v.every(check);
const matches = (shape: Record<string, Check>): Check => (v) =>
  typeof v === 'object' &&
  v !== null &&
  Object.entries(shape).every(([key, check]) => check((v as Record<string, unknown>)[key]));

const BACKUP: Record<keyof BackupFile, Check> = {
  attempts: listOf(
    matches({
      word_id: isString,
      exercise_type: isString,
      correct: isBoolean,
      response: isString,
      timestamp: isDate,
      language: isLanguage,
      cue_level_used: optional(isNumber),
      response_time_ms: optional(isNumber),
      direction: optional(oneOf('name', 'place')),
      repeat: optional(isBoolean),
      self_report: optional(oneOf('have', 'not')),
      report_time_ms: optional(isNumber),
      cue_level_reached: optional(isNumber),
      wrong_taps: optional(isNumber),
      asked_category: optional(isString),
    } satisfies Record<Exclude<keyof StoredAttempt, 'id'>, Check>)
  ),
  sessions: listOf(
    matches({
      started_at: isDate,
      ended_at: optional(isDate),
      exercises_completed: isNumber,
      accuracy: isNumber,
      language: isLanguage,
      exercise_types: listOf(isString),
    } satisfies Record<Exclude<keyof StoredSession, 'id'>, Check>)
  ),
  spacedRepetition: listOf(
    matches({
      word_id: isString,
      language: isLanguage,
      interval: orNull(isNumber),
      ease_factor: orNull(isNumber),
      next_review: orNull(isDate),
      repetitions: optional(orNull(isNumber)),
    } satisfies Record<Exclude<keyof StoredCard, 'id'>, Check>)
  ),
  settings: listOf(matches({ key: isString, value: isPresent })),
  // Absent from files written before the faces deck.
  people: optional(
    listOf(
      matches({
        id: isString,
        name: isString,
        relation: isString,
        sex: optional(oneOf('f', 'm')),
        photo: isPhotoData,
        created_at: isNumber,
      } satisfies Record<keyof BackupPerson, Check>)
    )
  ),
  exportedAt: optional(isDate),
};
