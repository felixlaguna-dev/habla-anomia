import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resetDb } from '../../../tests/test-db';
import v3Export from '../../../tests/fixtures/export-v3.json';
import { db } from './database';
import { exportBackup, parseBackup, restoreBackup, summarizeBackup } from './backup';
import { isDue } from '$lib/engine/spaced-repetition';
import { getCards, getSRStats, isMasteryStillLower } from './cards';
import { accuracyOverTime, getAttempts } from './attempts';
import { getAllSettings } from './settings';

const NOW = new Date(2026, 11, 23, 10, 0);
const dueIds = async () =>
  [...(await getCards('es'))].filter(([, card]) => isDue(card, NOW)).map(([id]) => id).sort();
const words = ['gato', 'perro', 'sol'].map((id) => ({ id, language: 'es', categories: ['animals'] }));

/** What this device holds before a restore. Its ids collide with the file's. */
const deviceData = {
  words,
  attempts: [
    { word_id: 'sol', exercise_type: 'yes-no', correct: true, response: 'sí', timestamp: NOW, language: 'es' },
  ],
  sessions: [
    { started_at: NOW, ended_at: NOW, exercises_completed: 1, accuracy: 100, language: 'es', exercise_types: ['yes-no'] },
  ],
  spacedRepetition: [
    { word_id: 'sol', language: 'es', interval: 3, ease_factor: 2.5, next_review: new Date(2026, 11, 25, 12) },
    { word_id: 'gato', language: 'es', interval: 28, ease_factor: 2.4, next_review: new Date(2027, 0, 11, 12) },
  ],
  settings: [
    { key: 'theme', value: 'dark' },
    { key: 'onboarding_complete', value: true },
    { key: 'currentStreak', value: 1 },
    { key: 'seed_version_es', value: 7 },
  ],
};

type Edit = (file: any) => void;
const fileText = (edit: Edit = () => {}) => {
  const file = structuredClone(v3Export);
  edit(file);
  return JSON.stringify(file);
};
const restoreText = (text: string) => restoreBackup(parseBackup(text)!);
const contents = async () =>
  Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as const)));

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  await resetDb(deviceData);
});
afterEach(() => vi.useRealTimers());

describe('restoring a v3 export', () => {
  beforeEach(() => restoreText(fileText()));

  it('replaces the data on the device, whatever the numeric ids', async () => {
    const ids = async (table: 'attempts' | 'spacedRepetition') =>
      (await db.table(table).toArray()).map((r) => r.word_id);
    expect(await ids('attempts')).toEqual(v3Export.attempts.map((a) => a.word_id));
    expect(await ids('spacedRepetition')).toEqual(v3Export.spacedRepetition.map((c) => c.word_id));
    expect(await db.sessions.count()).toBe(v3Export.sessions.length);
    expect(await db.words.count()).toBe(words.length);
  });

  it('caps long intervals, drops repetitions and revives dates', async () => {
    for (const row of await db.spacedRepetition.toArray()) {
      expect(row.next_review).toBeInstanceOf(Date);
      expect(row).not.toHaveProperty('repetitions');
    }
    expect(await db.spacedRepetition.get({ word_id: 'perro' })).toMatchObject({ interval: 27, ease_factor: 2.5 });
    const days = accuracyOverTime(await getAttempts('es'), 14);
    expect(days.reduce((sum, d) => sum + d.total, 0)).toBe(v3Export.attempts.length);
    for (const s of await db.sessions.toArray()) {
      expect(s.started_at).toBeInstanceOf(Date);
      expect(s.ended_at).toBeInstanceOf(Date);
    }
  });

  it('makes overdue map and word cards come due', async () => {
    expect(await dueIds()).toEqual(['country-fra', 'gato']);
    expect(await getSRStats('es')).toEqual({ due: 1, learning: 2, mastered: 0, new: 1 });
  });

  it('applies the settings of the file over those of the device', async () => {
    const settings = new Map((await db.settings.toArray()).map((s) => [s.key, s.value]));
    expect(settings.get('currentStreak')).toBe(4);
    expect(settings.get('difficulty_levels')).toEqual({ 'picture-naming': 2.1 });
    expect(settings.get('theme')).toBe('dark'); // not in the file: kept
    expect(settings.get('seed_version_es')).toBe(7);
  });
});

describe('restoring odd but valid files', () => {
  it('from before the onboarding wizard existed does not send the user back to it', async () => {
    expect(v3Export.settings.map((s) => s.key)).not.toContain('onboarding_complete');
    await restoreText(fileText());
    expect((await getAllSettings()).onboarding_complete).toBe(true);
  });

  it('accepts null repetitions: a current card practised by the old app', async () => {
    await restoreText(
      fileText((f) => Object.assign(f.spacedRepetition[0], { repetitions: null, interval: 70 }))
    );
    const card = await db.spacedRepetition.get({ word_id: 'gato' });
    expect(card).toMatchObject({ interval: 27 });
    expect(card).not.toHaveProperty('repetitions');
  });

  it('never brings in a word-bank version the device does not have', async () => {
    await db.settings.delete('seed_version_es');
    await restoreText(fileText((f) => f.settings.push({ key: 'seed_version_es', value: 99 })));
    expect(await db.settings.get('seed_version_es')).toBeUndefined();
  });

  it('collapses duplicate cards and keeps every attempt even if ids repeat', async () => {
    await restoreText(
      fileText((f) => {
        f.spacedRepetition.push({ ...f.spacedRepetition[1], id: 1, interval: 2 });
        for (const a of f.attempts) a.id = 1;
      })
    );
    expect(await db.spacedRepetition.where('word_id').equals('perro').toArray()).toMatchObject([{ interval: 2 }]);
    expect(await db.attempts.count()).toBe(v3Export.attempts.length);
  });

  it('accepts a card JSON could not write a date or a number for, and makes it due', async () => {
    await restoreText(
      fileText((f) => Object.assign(f.spacedRepetition[0], { next_review: null, interval: null, ease_factor: null }))
    );
    expect(await dueIds()).toContain('gato');
  });
});

describe('how many words the previous version showed as mastered', () => {
  const formerly = async () => (await db.settings.get('formerly_mastered'))?.value;

  it('is kept when restoring a v3 file', async () => {
    await restoreText(fileText());
    expect(await formerly()).toBe(1);
    expect(await isMasteryStillLower(0)).toBe(true);
  });

  it('travels with a current backup', async () => {
    await db.settings.put({ key: 'formerly_mastered', value: 9 });
    const file = JSON.stringify(await exportBackup());
    await resetDb({ words });
    await restoreText(file);
    expect(await formerly()).toBe(9);
  });

  it('is gone after restoring the current backup of a device that never had it', async () => {
    const file = JSON.stringify(await exportBackup());
    await db.settings.put({ key: 'formerly_mastered', value: 9 });
    await restoreText(file);
    expect(await formerly()).toBeUndefined();
    expect(await isMasteryStillLower(0)).toBe(false);
  });
});

describe('backup round trip', () => {
  it('export → wipe → restore brings back every row, mastered cards included', async () => {
    const withoutIds = async () => {
      const { attempts, sessions, spacedRepetition } = await contents();
      return [attempts, sessions, spacedRepetition].map((rows) => rows.map(({ id, ...row }) => row));
    };
    const before = await withoutIds();
    const settings = (await contents()).settings;
    const file = JSON.stringify(await exportBackup());
    await resetDb({ words });
    await restoreText(file);
    expect(await withoutIds()).toEqual(before);
    const restored = (await contents()).settings;
    expect(restored).toEqual(expect.arrayContaining(settings.filter((s) => s.key !== 'seed_version_es')));
    expect(restored.map((s) => s.key)).not.toContain('seed_version_es');
  });
});

describe('the summary shown before restoring', () => {
  const summary = (edit?: Edit) => summarizeBackup(parseBackup(fileText(edit))!);

  it('has the export date, the sessions and the different items practised', () => {
    expect(summary((f) => f.attempts.push({ ...f.attempts[0], id: 9 }))).toEqual({
      exportedAt: new Date(v3Export.exportedAt),
      sessions: 2,
      items: 3,
      people: 0,
    });
  });

  it('shows an empty file without a date for what it is', () => {
    expect(
      summary((f) => {
        delete f.exportedAt;
        f.attempts = f.sessions = f.spacedRepetition = [];
      })
    ).toEqual({ exportedAt: undefined, sessions: 0, items: 0, people: 0 });
  });
});

describe('a file that is not a valid backup', () => {
  const everyTable = (value: unknown): [string, Edit][] =>
    ['attempts', 'sessions', 'spacedRepetition', 'settings', 'people']
      // Files from before the faces deck have no people key at all: that is valid.
      .filter((t) => !(t === 'people' && value === undefined))
      .map((t) => [`${t}: ${JSON.stringify(value)}`, (f) => (f[t] = value)]);

  it.each<[string, Edit]>([
    ...[[{}], [5], ['abc'], [null], [[]], undefined, {}, 'x'].flatMap(everyTable),
    ['attempt without a word', (f) => delete f.attempts[0].word_id],
    ['attempt with a text result', (f) => (f.attempts[0].correct = 'true')],
    ['attempt with an unreadable date', (f) => (f.attempts[0].timestamp = 'yesterday')],
    ['attempt with a numeric date', (f) => (f.attempts[0].timestamp = 5)],
    ['attempt in an unknown language', (f) => (f.attempts[0].language = 'xx')],
    ['attempt with a text time', (f) => (f.attempts[0].response_time_ms = '900')],
    ['attempt in an unknown direction', (f) => (f.attempts[0].direction = 'up')],
    ['session without a start', (f) => delete f.sessions[0].started_at],
    ['session with a broken end', (f) => (f.sessions[0].ended_at = 'later')],
    ['session with a text accuracy', (f) => (f.sessions[0].accuracy = '80')],
    ['session with broken types', (f) => (f.sessions[0].exercise_types = [1])],
    ['card without a word', (f) => delete f.spacedRepetition[0].word_id],
    ['card with a text interval', (f) => (f.spacedRepetition[0].interval = '6')],
    ['card without an interval', (f) => delete f.spacedRepetition[0].interval],
    ['card with an unreadable date', (f) => (f.spacedRepetition[0].next_review = 'soon')],
    ['card with text repetitions', (f) => (f.spacedRepetition[0].repetitions = '3')],
    ['unreadable export date', (f) => (f.exportedAt = 'today')],
    ['setting without a value', (f) => delete f.settings[0].value],
    ['one bad row after good ones', (f) => f.attempts.push({})],
  ])('%s is rejected', (_, edit) => {
    expect(parseBackup(fileText(edit))).toBeNull();
  });

  it.each(['', 'not json', 'null', '3', '[]', '{}'])('the text %j is rejected', (text) => {
    expect(parseBackup(text)).toBeNull();
  });
});

describe('a restore that fails half way', () => {
  it.each(['attempts', 'sessions', 'spacedRepetition', 'settings'] as const)(
    'writing %s: the data on the device is untouched',
    async (table) => {
      const before = await contents();
      const fail = () => {
        throw new Error('disk full');
      };
      db.table(table).hook('creating', fail);
      try {
        await expect(restoreText(fileText())).rejects.toThrow('disk full');
      } finally {
        db.table(table).hook('creating').unsubscribe(fail);
      }
      expect(await contents()).toEqual(before);
    }
  );
});

describe('the people of Mi gente in a backup', () => {
  const PHOTO = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10];
  const photo = () => new Blob([new Uint8Array(PHOTO)], { type: 'image/jpeg' });
  const person = (id: string, name: string) => ({
    id, name, relation: 'Tu hija', sex: 'f' as const, photo: photo(), created_at: 5,
  });

  it('exports their photos inside the file and restores them on another device', async () => {
    await db.people.put(person('person-a', 'María'));
    const text = JSON.stringify(await exportBackup());
    const file = JSON.parse(text);
    expect(file.people).toHaveLength(1);
    expect(file.people[0].photo).toMatch(/^data:image\/jpeg;base64,/);
    expect(summarizeBackup(parseBackup(text)!)).toMatchObject({ people: 1 });

    await resetDb({ people: [person('person-x', 'Otro')] });
    await restoreText(text);
    const restored = await db.people.toArray();
    expect(restored.map((p) => [p.id, p.name, p.relation, p.sex])).toEqual([['person-a', 'María', 'Tu hija', 'f']]);
    expect(restored[0].photo).toBeInstanceOf(Blob);
    expect(restored[0].photo.type).toBe('image/jpeg');
    expect([...new Uint8Array(await restored[0].photo.arrayBuffer())]).toEqual(PHOTO);
  });

  it('leaves Mi gente empty when a file from before faces is restored', async () => {
    await db.people.put(person('person-a', 'María'));
    expect(parseBackup(fileText())!.people).toEqual([]);
    await restoreText(fileText());
    expect(await db.people.count()).toBe(0);
  });

  it('rejects a person whose photo is not an image or who misses a field', async () => {
    await db.people.put(person('person-a', 'María'));
    const base = JSON.parse(JSON.stringify(await exportBackup()));
    const broken = (edit: (p: any) => void) => {
      const file = structuredClone(base);
      edit(file.people[0]);
      return parseBackup(JSON.stringify(file));
    };
    expect(broken((p) => (p.photo = 'not-a-photo'))).toBeNull();
    expect(broken((p) => (p.photo = 'data:text/plain;base64,aGk='))).toBeNull();
    expect(broken((p) => delete p.name)).toBeNull();
    expect(broken((p) => (p.sex = 'x'))).toBeNull();
    expect(broken((p) => (p.created_at = 'ayer'))).toBeNull();
    expect(broken((p) => (p.sex = undefined))).not.toBeNull();
  });
});
