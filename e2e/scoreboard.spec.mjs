import { expect, test } from '@playwright/test';

async function openScoreboard(page) {
  await page.getByRole('button', { name: 'Segnapunti', exact: true }).click();
  return page.getByRole('dialog', { name: 'Segnapunti', exact: true });
}

test('Scopa validates both submission paths, saves a tie and resumes the game', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Regole di Scopa', exact: true }).click();
  await expect(page).toHaveURL('/regole/scopa');
  const board = await openScoreboard(page);
  const scope1 = board.getByRole('textbox', { name: 'Scope, G1', exact: true });
  const scope2 = board.getByRole('textbox', { name: 'Scope, G2', exact: true });
  const add = board.getByRole('button', { name: 'Aggiungi Mano' });
  const firstHand = board.getByRole('button', { name: 'Modifica mano 1' });
  const totals = board.locator('.score-total-cell');

  await scope1.fill('1.5');
  await scope1.press('Enter');
  await expect(scope1).toHaveAttribute('aria-invalid', 'true');
  await expect(firstHand).toHaveCount(0);
  await scope1.fill('1e2');
  await add.click();
  await expect(scope1).toHaveAttribute('aria-invalid', 'true');
  await expect(firstHand).toHaveCount(0);

  await scope1.fill('11');
  await scope2.fill('11');
  await scope2.press('Enter');
  await expect(firstHand).toBeVisible();
  await expect(board.getByText('Parità, giocate un’altra mano')).toBeVisible();
  await expect(totals).toHaveText(['11', '11']);

  await page.reload();
  await openScoreboard(page);
  await expect(firstHand).toBeVisible();
  await expect(totals).toHaveText(['11', '11']);
  await scope2.fill('2');
  await add.click();
  await expect(board.getByText('G2 ha vinto con 13 punti!')).toBeVisible();
  await expect(totals).toHaveText(['11', '13']);
});

for (const [game, target] of [
  ['scopone', 11],
  ['tressette', 21],
]) {
  test(`${game} uses two team columns and a target of ${target}`, async ({ page }) => {
    await page.goto(`/regole/${game}`);
    const board = await openScoreboard(page);
    await expect(board.getByRole('textbox', { name: /^Nome squadra/ })).toHaveCount(2);
    await expect(board.getByText(`Traguardo ${target} punti`, { exact: false })).toBeVisible();
    await expect(board.locator('.score-total-cell')).toHaveText(['0', '0']);
  });
}

test('Briscola Chiamata restores the fifth player and their points', async ({ page }) => {
  await page.goto('/regole/briscola-chiamata');
  const board = await openScoreboard(page);
  const playerName = board.getByRole('textbox', { name: 'Nome giocatore 5' });
  await expect(board.getByRole('textbox', { name: /^Nome giocatore/ })).toHaveCount(5);
  await playerName.fill('Eva');
  const points = board.getByRole('textbox', { name: 'Punti Eva' });
  await points.fill('7');
  await points.press('Enter');
  await expect(board.locator('.score-total-cell')).toHaveText(['0', '0', '0', '0', '7']);
  await board.getByRole('button', { name: 'Chiudi' }).click();
  await expect(board).toBeHidden();
  await openScoreboard(page);
  await expect(playerName).toHaveValue('Eva');
  await expect(board.locator('.score-total-cell')).toHaveText(['0', '0', '0', '0', '7']);
});

test('canceling and confirming a legacy team migration preserves the original save', async ({
  page,
}) => {
  const key = 'carte.scoreboard.v1.scopone';
  const original = JSON.stringify({
    numPlayers: 4,
    playerNames: ['Ada', 'Bo', 'Cy', 'Di'],
    scores: [[1, 2, 3, 4]],
  });
  await page.goto('/regole/scopone');
  await page.evaluate(([key, original]) => localStorage.setItem(key, original), [key, original]);
  const trigger = page.getByRole('button', { name: 'Segnapunti', exact: true });
  const migration = page.getByRole('dialog', { name: 'Converti partita salvata' });
  const read = (key) => page.evaluate((item) => localStorage.getItem(item), key);
  await trigger.click();
  await expect(migration.getByRole('button', { name: 'Converti partita' })).toBeDisabled();
  await migration.getByRole('button', { name: 'Annulla' }).click();
  await expect(migration).toBeHidden();
  expect(await read(key)).toBe(original);
  expect(await read('carte.scoreboard.v2.scopone')).toBeNull();

  await trigger.click();
  await migration.getByRole('combobox', { name: 'Compagno di Ada' }).selectOption('2');
  await migration.getByRole('button', { name: 'Converti partita' }).click();
  const board = page.getByRole('dialog', { name: 'Segnapunti', exact: true });
  await expect(board.getByRole('textbox', { name: 'Nome squadra 1' })).toHaveValue('Ada / Cy');
  await expect(board.locator('.score-total-cell')).toHaveText(['4', '6']);
  expect(await read(key)).toBe(original);
  await page.reload();
  await openScoreboard(page);
  await expect(board.locator('.score-total-cell')).toHaveText(['4', '6']);
});

test('resizing clears a draft in the removed columns and does not create an empty turn', async ({
  page,
}) => {
  await page.goto('/');
  const board = await openScoreboard(page);
  const four = board.getByRole('button', { name: '4 giocatori' });
  await four.click();
  const removed = board.getByRole('textbox', { name: 'Punti G4' });
  await removed.fill('7');
  await four.click();
  await expect(removed).toHaveValue('7');

  page.once('dialog', (confirmation) => confirmation.accept());
  await board.getByRole('button', { name: '2 giocatori' }).click();
  await expect(removed).toHaveCount(0);
  await board.getByRole('button', { name: 'Aggiungi Turno' }).click();
  await expect(board.getByRole('button', { name: 'Modifica turno 1' })).toHaveCount(0);
  await expect(board.locator('.score-total-cell')).toHaveText(['0', '0']);
});
