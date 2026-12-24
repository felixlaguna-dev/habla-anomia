/** What the specs of the naming flow (shared/NamingExercise.svelte) have in common. */
import { expect, type Page } from '@playwright/test';
import { gotoWithHydration, waitForDBSeed } from './helpers';

const CARD = { interval: 3, ease_factor: 2.5 };

/** Longer than the time in which a second tap is taken for a slip. */
export const SETTLE = 500;

export type Row = Record<string, any>;

/** Runs in the page: the app's database, without going through the app. */
export function store(page: Page, name: string, rows: Row[] = []): Promise<Row[]> {
  return page.evaluate(
    ([name, rows]) =>
      new Promise<Row[]>((resolve, reject) => {
        const open = indexedDB.open('habla-anomia');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(name, 'readwrite');
          const table = tx.objectStore(name);
          rows.forEach((row) => table.put(row));
          const all = table.getAll();
          tx.oncomplete = () => {
            db.close();
            resolve(all.result);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [name, rows] as [string, Row[]]
  );
}

/** A voice that says everything in 300 ms, or a browser without speech. */
export async function installSpeech(page: Page, supported: boolean) {
  await page.addInitScript((supported) => {
    const said: string[] = ((window as any).said = []);
    let current: any = null;
    const speechSynthesis = {
      getVoices: () => [{ lang: 'es-ES', name: 'Test', voiceURI: 'test', localService: true }],
      addEventListener() {},
      removeEventListener() {},
      resume() {},
      get speaking() {
        return current !== null;
      },
      speak(utterance: any) {
        if (utterance.volume === 0) return; // the blank that unlocks speech on an iPhone
        said.push(utterance.text);
        current = utterance;
        utterance.onstart?.();
        setTimeout(() => {
          if (current !== utterance) return;
          current = null;
          utterance.onend?.();
        }, 300);
      },
      cancel() {
        const cut = current;
        current = null;
        if (cut) setTimeout(() => cut.onerror?.({ error: 'interrupted' }));
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: supported ? speechSynthesis : undefined });
    (window as any).SpeechSynthesisUtterance = class {
      constructor(readonly text: string) {}
    };
  }, supported);
}

/** Opens an exercise with a session of these items: all due, so all in it. */
export async function startSession(page: Page, exercise: string, ids: string[], { speech = true } = {}) {
  await installSpeech(page, speech);
  await gotoWithHydration(page, './');
  await waitForDBSeed(page, 500);
  const yesterday = new Date();
  yesterday.setHours(0, 0, 0, 0);
  yesterday.setDate(yesterday.getDate() - 1);
  await store(
    page,
    'spacedRepetition',
    ids.map((word_id) => ({ word_id, language: 'es', ...CARD, next_review: yesterday }))
  );
  await store(page, 'settings', [{ key: 'session_length', value: ids.length }]);
  await page.goto(`./exercises/${exercise}`, { waitUntil: 'domcontentloaded' });
  await expect(button(page, 'La tengo')).toBeVisible();
}

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
export const controls = (page: Page) => page.locator('.controls');
/** The help or word on show; the others wait, invisible, in the same place. */
export const panel = (page: Page) => page.locator('.panel:not(.waiting)');
export const options = (page: Page) => page.locator('.option-button');
export const prompt = (page: Page) => page.locator('.prompt p');
export const said = (page: Page) => page.evaluate(() => (window as any).said as string[]);

/** Every action leaves the screen time to settle, as a patient does. */
export async function press(page: Page, name: string | RegExp) {
  await expect(button(page, name)).toBeVisible();
  await page.waitForTimeout(SETTLE);
  await button(page, name).click();
}

/** Taps any option that is wrong and still in play. */
export async function tapWrong(page: Page, answer: string) {
  await page.waitForTimeout(SETTLE);
  const texts = await options(page).allInnerTexts();
  for (let i = 0; i < texts.length; i++) {
    if (texts[i].trim() !== answer && (await options(page).nth(i).isEnabled())) {
      await options(page).nth(i).click();
      return texts[i].trim();
    }
  }
  throw new Error('No wrong option left');
}
