import { test, expect, type Page } from '@playwright/test';
import { gotoWithHydration, waitForDBSeed } from './helpers';
import { button, options, panel, press, prompt } from './naming-flow';

/**
 * The famous faces deck: the one-time recognition over the bundled portraits,
 * then a session over the people recognised by face but not by name.
 */
const DECK = 68;
const FIRST = { id: 'famous-juan-carlos-i-de-espana', name: 'Juan Carlos I de España', occupation: 'Rey' };

const settings = (page: Page, key: string): Promise<any> =>
  page.evaluate(
    (key) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('habla-anomia');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction('settings').objectStore('settings').get(key);
          req.onsuccess = () => {
            open.result.close();
            resolve(req.result?.value);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    key
  );

test.describe('famous faces: recognition, then the deck', () => {
  test('without the recognition the exercise says so and leads to it', async ({ page }) => {
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    await page.goto('./exercises/famous-faces', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Antes de practicar hay que hacer un reconocimiento')).toBeVisible();
    await page.getByRole('button', { name: 'Hacer el reconocimiento', exact: true }).click();
    await expect(page).toHaveURL(/\/triage$/);
    await expect(page.getByRole('heading', { name: '¿A quién conoces?' })).toBeVisible();
    await expect(page.getByText('Cara 1 de 68')).toBeVisible();
  });

  test('the recognition runs over the whole deck and the exercise uses only the people known without their name', async ({ page }) => {
    test.setTimeout(240_000);
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    await page.goto('./triage', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Cara 1 de 68')).toBeVisible();
    await expect(page.locator('.face')).toBeVisible();

    // The first face: recognised but not nameable — the only one to practise with.
    await page.getByRole('button', { name: 'La conozco, pero no me sale el nombre', exact: true }).click();
    await expect(page.getByRole('status')).toContainText(FIRST.name);
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    for (let i = 2; i <= DECK; i++) {
      await expect(page.getByText(`Cara ${i} de ${DECK}`)).toBeVisible();
      await page.getByRole('button', { name: 'No la conozco', exact: true }).click();
      await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    }

    await expect(page.getByRole('heading', { name: 'Reconocimiento terminado' })).toBeVisible();
    await expect(page.getByText('Hay 1 persona para practicar.')).toBeVisible();
    const triage = await settings(page, 'famous_triage');
    expect(Object.values(triage).filter((v) => v === 'tip')).toHaveLength(1);
    expect(triage[FIRST.id]).toBe('tip');
    expect(Object.keys(triage)).toHaveLength(DECK);

    await page.getByRole('button', { name: 'Practicar ahora', exact: true }).click();
    await expect(page).toHaveURL(/\/exercises\/famous-faces$/);
    await expect(page.locator('.exercise-shell')).toContainText('1 de 1');
    await expect(prompt(page)).toContainText('¿Quién es?');
    await expect(page.locator('.photo img')).toHaveAttribute('src', /\/faces\/famous\/famous-juan-carlos-i-de-espana\.jpg$/);
    const relations = (await options(page).allInnerTexts()).map((t) => t.trim());
    expect(relations).toContain(FIRST.occupation);
    await press(page, FIRST.occupation);

    await expect(prompt(page)).toContainText('¿Cómo se llama?');
    await press(page, 'La tengo');
    await expect(panel(page)).toContainText('Elige la palabra');
    const names = (await options(page).allInnerTexts()).map((t) => t.trim());
    expect(names).toContain(FIRST.name);
    expect(names.length).toBe(3);
    await press(page, FIRST.name);
    await expect(button(page, 'Siguiente')).toBeVisible();
    await press(page, 'Siguiente');
    await expect(page.locator('.results-detail')).toContainText('1 / 1');

    const attempts = await page.evaluate(
      () =>
        new Promise<Record<string, any>[]>((resolve) => {
          const open = indexedDB.open('habla-anomia');
          open.onsuccess = () => {
            const all = open.result.transaction('attempts').objectStore('attempts').getAll();
            all.onsuccess = () => {
              open.result.close();
              resolve(all.result);
            };
          };
        })
    );
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({
      word_id: FIRST.id, exercise_type: 'famous-faces', direction: 'name', response: FIRST.name,
      correct: true, self_report: 'have',
    });
  });

  test('the credits list every portrait with its author, licence and source', async ({ page }) => {
    await gotoWithHydration(page, './');
    await page.goto('./credits', { waitUntil: 'domcontentloaded' });
    const portraits = page.locator('.credit-list').first().locator('.credit-row');
    await expect(portraits).toHaveCount(DECK);
    await expect(page.locator('.credit-list').nth(1).locator('.credit-row')).toHaveCount(29); // action photos
    const first = portraits.first();
    await expect(first).toContainText('Juan Carlos I de España');
    await expect(first).toContainText('Irekia');
    await expect(first).toContainText('CC BY 2.0');
    await expect(first.locator('a')).toHaveAttribute('href', /commons\.wikimedia\.org\/wiki\/File:/);
    await expect(page.getByRole('link', { name: 'Repositorio del proyecto' })).toBeVisible();
  });

  test('the admin faces page shows every portrait pending and confirms them on the device', async ({ page }) => {
    await gotoWithHydration(page, './');
    await page.goto('./admin/faces', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('68 of 68 pending.')).toBeVisible();
    await expect(page.locator('.face-row')).toHaveCount(DECK);
    await page.getByRole('button', { name: 'Confirm identity', exact: true }).first().click();
    await expect(page.getByText('67 of 68 pending.')).toBeVisible();
    const confirmed = await page.evaluate(() => JSON.parse(localStorage.getItem('admin-famous-confirmed') ?? '[]'));
    expect(confirmed).toEqual([FIRST.id]);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('67 of 68 pending.')).toBeVisible();
    await expect(page.locator('.face-row').first()).toHaveClass(/confirmed/);
  });
});
