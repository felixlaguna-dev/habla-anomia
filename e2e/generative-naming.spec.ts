import { test, expect, type Page } from '@playwright/test';
import { checkNoOverflow, gotoWithHydration, waitForDBSeed } from './helpers';

/** Longer than the time in which a second tap is taken for a slip. */
const SETTLE = 500;

/** Runs in the page: all rows of a table, without going through the app. */
function rows(page: Page, table: string): Promise<Record<string, any>[]> {
  return page.evaluate(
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
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const card = (page: Page, word: string) => page.locator('.card', { has: button(page, word) });
const results = (page: Page) => page.locator('.results-card');

/** Every change of screen is left time to settle, as a patient does. */
async function press(page: Page, name: string) {
  await page.waitForTimeout(SETTLE);
  await button(page, name).click();
}

/** The words on the board, by whether they belong to the category. */
async function readBoard(page: Page) {
  await page.waitForTimeout(SETTLE);
  const animals = new Set(
    (await rows(page, 'words')).filter((w) => w.categories.includes('animals')).map((w) => w.word)
  );
  const words = await page.locator('.card-text').allInnerTexts();
  return {
    words,
    targets: words.filter((word) => animals.has(word)),
    foils: words.filter((word) => !animals.has(word)),
  };
}

async function startAnimals(page: Page) {
  await gotoWithHydration(page, './');
  await waitForDBSeed(page, 500);
  await page.goto('./exercises/generative-naming?category=animals', { waitUntil: 'domcontentloaded' });
  await press(page, 'Empezar');
}

/** Taps every target of the board and says so. The board then moves on by itself. */
async function playPerfectly(page: Page) {
  const board = await readBoard(page);
  const progress = page.locator('.progress');
  const current = await progress.innerText();
  for (const word of board.targets) await button(page, word).click();
  await press(page, 'He terminado');
  await expect
    .poll(async () => (await results(page).count()) > 0 || (await progress.innerText()) !== current, { timeout: 15_000 })
    .toBe(true);
  return board;
}

test.describe('generative naming', () => {
  test('plays small boards, records every tap, shows what was missed and retries it', async ({ page }) => {
    await startAnimals(page);
    await expect(page.getByText('Tablero 1 de 3')).toBeVisible();
    await expect(page.getByRole('timer')).toHaveCount(0);
    expect(await checkNoOverflow(page)).toBe(true);
    const { targets, foils } = await readBoard(page);
    expect([targets.length, foils.length]).toEqual([4, 4]);

    for (const word of targets.slice(0, 2)) await button(page, word).click();
    await expect(card(page, targets[0])).toHaveClass(/found/);
    await button(page, foils[0]).click();
    await expect(page.locator('.card.wrong')).toContainText(`${foils[0]} es de: `);
    await expect.poll(async () => (await rows(page, 'attempts')).length).toBe(3);

    await press(page, 'He terminado');
    await expect(page.locator('.card.missed')).toHaveCount(2);
    for (const word of targets.slice(2)) await expect(card(page, word)).toHaveClass(/missed/);
    await page.waitForTimeout(2500);
    await expect(page.getByText('Tablero 1 de 3')).toBeVisible(); // waits for the patient
    expect((await rows(page, 'attempts')).map((a) => [a.response, a.correct])).toEqual([
      [targets[0], true],
      [targets[1], true],
      [foils[0], false],
      ['', false],
      ['', false],
    ]);
    expect(await rows(page, 'spacedRepetition')).toEqual([]);

    await press(page, 'Siguiente');
    await expect(page.getByText('Tablero 2 de 3')).toBeVisible();
    const others = [await playPerfectly(page), await playPerfectly(page)];
    expect(others.map((board) => [board.targets.length, board.foils.length])).toEqual([[3, 3], [3, 3]]);
    expect(new Set([...foils, ...others.flatMap((board) => board.foils)]).size).toBe(10);

    // 8 found of 10, and one wrong tap.
    await expect(results(page)).toContainText('70%');
    await expect(results(page)).toContainText('Encontradas: 8, menos equivocadas: 1. Total: 7 de 10.');

    await page.getByRole('button', { name: 'Reintentar errores' }).click();
    await press(page, 'Empezar');
    await expect(page.getByText('Tablero 1 de 1')).toBeVisible();
    const retry = await readBoard(page);
    expect(retry.words).toEqual(expect.arrayContaining([...targets.slice(2), foils[0]]));
    expect([retry.targets.length, retry.foils.length]).toEqual([4, 4]);
  });

  test('tapping every card scores nothing and is not celebrated', async ({ page }) => {
    await startAnimals(page);
    for (let i = 0; i < 3; i++) {
      const { words } = await readBoard(page);
      for (const word of words) await button(page, word).click();
      await press(page, 'Siguiente');
    }
    await expect(results(page)).toContainText('Total: 0 de 10.');
    await expect(results(page)).toContainText('¡Sigue practicando!');
    await expect(page.locator('.star-rating, .confetti-container, .celebration-emoji')).toHaveCount(0);
  });

  test('fits a phone without scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await startAnimals(page);
    await expect(button(page, 'He terminado')).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Tablero 1 de 3')).toBeInViewport({ ratio: 1 });
  });

  test('works with the keyboard alone', async ({ page }) => {
    await startAnimals(page);
    const { targets } = await readBoard(page);
    await button(page, targets[0]).focus();
    await page.keyboard.press('Enter');
    await expect(card(page, targets[0])).toHaveClass(/found/);
    await expect(button(page, targets[0])).toBeFocused(); // to go on from there
    await button(page, targets[1]).focus();
    await page.keyboard.press('Space');
    await expect(card(page, targets[1])).toHaveClass(/found/);
    await button(page, 'He terminado').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.card.missed')).toHaveCount(2);
  });
});
