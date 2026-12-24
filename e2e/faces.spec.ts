import { test, expect, type Page } from '@playwright/test';
import { gotoWithHydration, waitForDBSeed } from './helpers';
import { SETTLE, button, options, panel, press, prompt } from './naming-flow';

/**
 * The faces game on the personal deck "Mi gente": the helper adds people with
 * a photo on /people; a faces session asks who the person is, then their name.
 */

/** A 1 x 1 PNG, the smallest photo the page will take. */
const PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG = Buffer.from(PNG_B64, 'base64');

const rows = (page: Page, table: string): Promise<Record<string, any>[]> =>
  page.evaluate(
    (table) =>
      new Promise<Record<string, any>[]>((resolve, reject) => {
        const open = indexedDB.open('habla-anomia');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction(table).objectStore(table).getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result);
          };
          all.onerror = () => reject(all.error);
        };
      }),
    table
  );

/** Puts one person (with a real PNG photo blob) straight into the deck. */
async function seedPerson(page: Page, person: { id: string; name: string; relation: string; sex?: 'f' | 'm' }) {
  await page.evaluate(
    ([person, png]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('habla-anomia');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('people', 'readwrite');
          const bytes = Uint8Array.from(atob(png as string), (ch) => ch.charCodeAt(0));
          const photo = new Blob([bytes], { type: 'image/png' });
          tx.objectStore('people').put({ ...(person as object), photo, created_at: Date.now() });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [person, PNG_B64] as const
  );
}

test.describe('Mi gente and the faces game', () => {
  test('the helper adds a person with a photo, and they stay after a reload', async ({ page }) => {
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    await page.goto('./people', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Mi gente' })).toBeVisible();

    await page.setInputFiles('#person-photo', { name: 'maria.png', mimeType: 'image/png', buffer: PNG });
    await page.fill('#person-name', 'María');
    await page.fill('#person-relation', 'Tu hija');
    await page.locator('button[aria-label="Mujer"]').click();
    await page.getByRole('button', { name: 'Añadir persona', exact: true }).click();

    await expect(page.getByText('María', { exact: true })).toBeVisible();
    await expect(page.getByText('Tu hija')).toBeVisible();
    await expect(page.locator('.person-row img')).toHaveCount(1);
    const [person] = await rows(page, 'people');
    expect(person).toMatchObject({ name: 'María', relation: 'Tu hija', sex: 'f' });
    // A Blob does not cross the page boundary: ask in the page whether it is one.
    const photo = await page.evaluate(
      () =>
        new Promise<{ blob: boolean; size: number }>((resolve) => {
          const open = indexedDB.open('habla-anomia');
          open.onsuccess = () => {
            const all = open.result.transaction('people').objectStore('people').getAll();
            all.onsuccess = () => {
              open.result.close();
              const p = all.result[0]?.photo;
              resolve({ blob: p instanceof Blob, size: p?.size ?? 0 });
            };
          };
        })
    );
    expect(photo.blob).toBe(true);
    expect(photo.size).toBeGreaterThan(0);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('María', { exact: true })).toBeVisible();
    await expect(page.locator('.person-row img')).toHaveCount(1);
  });

  test('a faces session asks who the person is, then their name, and moves the card', async ({ page }) => {
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    await seedPerson(page, { id: 'person-1', name: 'María', relation: 'Tu hija', sex: 'f' });
    await page.goto('./exercises/faces', { waitUntil: 'domcontentloaded' });

    await expect(prompt(page)).toContainText('¿Quién es?');
    await expect(page.locator('.photo img')).toBeVisible();
    await expect(button(page, 'La tengo')).toHaveCount(0);
    const relations = (await options(page).allInnerTexts()).map((t) => t.trim());
    expect(relations).toContain('Tu hija');
    expect(relations.length).toBe(4);
    await press(page, 'Tu hija');

    await expect(prompt(page)).toContainText('¿Cómo se llama?');
    await expect(button(page, 'La tengo')).toBeVisible();
    await press(page, 'La tengo');
    await expect(panel(page)).toContainText('Elige la palabra');
    // Wrong names of the same sex (the common list) beside the right one.
    const names = (await options(page).allInnerTexts()).map((t) => t.trim());
    expect(names).toContain('María');
    expect(names.length).toBe(3);
    await press(page, 'María');
    await expect(button(page, 'Siguiente')).toBeVisible();
    await expect(panel(page)).toContainText('María');
    await press(page, 'Siguiente');
    await expect(page.locator('.results-detail')).toContainText('1 / 1');

    const [attempt] = await rows(page, 'attempts');
    expect(attempt).toMatchObject({
      word_id: 'person-1', exercise_type: 'faces', direction: 'name', response: 'María',
      correct: true, self_report: 'have', wrong_taps: 0, cue_level_reached: 0,
    });
    // A first encounter named cleanly is kept for a week.
    const [card] = await rows(page, 'spacedRepetition');
    expect(card).toMatchObject({ word_id: 'person-1', interval: 7 });
  });

  test('with nobody in Mi gente the exercise says so and leads to the page', async ({ page }) => {
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    await page.goto('./exercises/faces', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Aún no hay nadie')).toBeVisible();
    await page.getByRole('button', { name: 'Añadir persona', exact: true }).click();
    await expect(page).toHaveURL(/\/people$/);
    await expect(page.getByRole('heading', { name: 'Mi gente' })).toBeVisible();
  });

  test('removing a person takes their photo and their card with them', async ({ page }) => {
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    await seedPerson(page, { id: 'person-1', name: 'María', relation: 'Tu hija', sex: 'f' });
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('habla-anomia');
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('spacedRepetition', 'readwrite');
            tx.objectStore('spacedRepetition').put({
              word_id: 'person-1', language: 'es', interval: 7, ease_factor: 2.5, next_review: new Date(),
            });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        })
    );
    await page.goto('./people', { waitUntil: 'domcontentloaded' });
    await page.locator('button[aria-label="Quitar: María"]').click();
    await expect(page.getByText('¿Quitar a esta persona?')).toBeVisible();
    await page.getByRole('button', { name: 'Quitar', exact: true }).last().click();
    await page.waitForTimeout(SETTLE);
    expect(await rows(page, 'people')).toEqual([]);
    expect(await rows(page, 'spacedRepetition')).toEqual([]);
    await expect(page.getByText('Aún no hay nadie')).toBeVisible();
  });
});
