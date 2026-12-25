import { test, expect } from '@playwright/test';
import { checkNoOverflow, gotoWithHydration, waitForDBSeed } from './helpers';
import { SETTLE, button, options, panel, press, prompt, said, startSession, store, tapWrong } from './naming-flow';

const NAME = 'Los huesos';
const FEMUR = ['bone-femur'];
const CUE = 'Es el hueso más largo, el del muslo';

test.describe('bones game', () => {
  test('is on the home page and opens from there', async ({ page }) => {
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    const chip = page.locator(`.exercise-chip[aria-label="${NAME}"]`);
    await expect(chip).toContainText('Huesos');
    await chip.click();
    await expect(page).toHaveURL(/exercises\/skeleton$/);
    await expect(prompt(page)).toHaveText('¿Qué hueso está resaltado?');
    await expect(page.getByRole('img', { name: 'Esqueleto con una zona resaltada' })).toBeVisible();
  });

  test('is on the about page, with the credit of the drawing', async ({ page }) => {
    await gotoWithHydration(page, './about');
    await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
    await expect(page.getByText(/Mariana Ruiz Villarreal \(LadyofHats\).*Dominio público/)).toBeVisible();
    expect(await checkNoOverflow(page)).toBe(true);
  });

  test('a clean success moves the due card', async ({ page }) => {
    await startSession(page, 'skeleton', FEMUR);
    await press(page, 'La tengo');
    await press(page, 'fémur');
    await expect(page.locator('.results-detail')).toContainText('1 / 1');
    expect(await said(page)).toEqual(['fémur']);
    const [attempt] = await store(page, 'attempts');
    expect(attempt).toMatchObject({
      word_id: 'bone-femur', exercise_type: 'skeleton', direction: 'name', correct: true, self_report: 'have',
    });
    const [card] = await store(page, 'spacedRepetition');
    expect(card.interval).toBe(8); // 3 × 2.5
  });

  test('"No me sale" says what the bone is, then how it starts, and counts as partial', async ({ page }) => {
    await startSession(page, 'skeleton', FEMUR);
    await press(page, 'No me sale');
    await expect(panel(page)).toContainText(CUE);
    await press(page, 'Pista');
    await expect(panel(page)).toContainText('fé…');
    await press(page, 'fémur');
    await press(page, 'Siguiente');
    await expect(page.locator('.results-detail')).toContainText('1 / 1');
    expect(await said(page)).toEqual([CUE, 'fe', 'fémur']);
    const [attempt] = await store(page, 'attempts');
    expect(attempt).toMatchObject({ correct: true, self_report: 'not', cue_level_used: 2 });
    const [card] = await store(page, 'spacedRepetition');
    expect(card.interval).toBe(4);
  });

  test('a missed bone is reviewed from the home page, and is no word in the progress', async ({ page }) => {
    await startSession(page, 'skeleton', FEMUR);
    await press(page, 'La tengo');
    await tapWrong(page, 'fémur');
    await press(page, 'fémur');
    await press(page, 'Siguiente');
    await expect(page.locator('.results-detail')).toContainText('0 / 1');

    await page.goto('./progress', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.breakdown-name', { hasText: NAME })).toBeVisible();
    const bank = (await store(page, 'words')).length;
    await expect(page.locator('.counter-value')).toHaveText(['0', '0', String(bank)]); // mastered, learning, new
    await page.goto('./progress/report', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('cell', { name: NAME })).toBeVisible();
    const practised = page.locator('.summary-cell', { hasText: 'Palabras practicadas' });
    await expect(practised.locator('.summary-value')).toHaveText('0');

    await page.goto('./review-failures', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
    await press(page, 'La tengo');
    await press(page, 'fémur');
    await expect.poll(async () => (await store(page, 'attempts')).map((a) => a.correct)).toEqual([false, true]);
  });

  test('a new patient plays a first session to the end', async ({ page }) => {
    test.setTimeout(150_000);
    await gotoWithHydration(page, './');
    await waitForDBSeed(page, 500);
    await page.goto('./exercises/skeleton', { waitUntil: 'domcontentloaded' });
    await expect(prompt(page)).toBeVisible();
    // Help all the way to the answer, which is then marked: the question alone
    // does not tell a test which bone it is. None is named without help, so half
    // of them come back: first to be found on the skeleton, then to be named.
    while (await prompt(page).isVisible()) {
      const question = await prompt(page).innerText();
      const named = question.match(/Encuentra: (.+)/)?.[1];
      if (named) {
        await expect(options(page)).toHaveCount(await page.locator('.option-card.drawn').count());
        await press(page, 'Pista');
        await expect(panel(page)).not.toContainText('Elige el dibujo'); // what the bone is
        await press(page, 'Pista');
        await expect(panel(page)).toContainText('Toca este dibujo');
      } else {
        await press(page, 'No me sale');
        await press(page, 'Pista');
        await expect(panel(page)).toContainText('Empieza por');
        await press(page, 'Pista');
        await expect(panel(page)).toContainText('Toca esta palabra');
      }
      const right = page.locator('.option-card.answer .option-button');
      const answer = named ?? (await right.innerText()).trim();
      await page.waitForTimeout(SETTLE);
      await right.click();
      await expect(panel(page)).toContainText(answer);
      await expect(options(page)).toHaveCount(0);
      await press(page, 'Siguiente');
      await expect(
        page.locator('.results-card').or(button(page, 'No me sale')).or(button(page, 'Pista'))
      ).toBeVisible();
      if (await page.locator('.results-card').isVisible()) break;
    }
    await expect(page.locator('.results-detail')).toContainText('10 / 10');
    const attempts = await store(page, 'attempts');
    const first = attempts.filter((a) => !a.repeat).map((a) => a.word_id);
    expect(new Set(first).size).toBe(10);
    expect(first).toEqual(expect.arrayContaining(['bone-cranium', 'bone-ribs', 'bone-femur', 'bone-patella']));
    const returns = attempts.filter((a) => a.repeat);
    expect(returns.map((a) => a.direction)).toEqual([...Array(5).fill('place'), ...Array(5).fill('name')]);
    expect(returns.every((a) => a.correct)).toBe(true);
    expect((await store(page, 'spacedRepetition')).map((c) => c.interval)).toEqual(Array(10).fill(1));
  });
});
