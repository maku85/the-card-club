import { expect, test } from '@playwright/test';

test('a search with no results can be cleared', async ({ page }) => {
  await page.goto('/');
  const search = page.getByRole('textbox', { name: 'Cerca un gioco' });
  const scopa = page.getByRole('link', { name: 'Regole di Scopa', exact: true });

  await search.fill('xyzxyz');
  await expect(page.getByText('Nessun gioco con questi filtri.')).toBeVisible();
  await expect(scopa).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancella ricerca' }).click();
  await expect(search).toHaveValue('');
  await expect(scopa).toBeVisible();
  await expect(page).toHaveURL('/');
});

test('duration includes the upper boundary and survives reload', async ({ page }) => {
  await page.goto('/');
  const duration = page.getByRole('group', { name: 'Durata' });
  const halfHour = duration.getByRole('button', { name: '16–30 min' });
  const scopa = page.getByRole('link', { name: 'Regole di Scopa', exact: true });
  const bridge = page.getByRole('link', { name: 'Regole di Bridge', exact: true });

  await expect(bridge).toBeVisible();
  await halfHour.click();
  await expect(page).toHaveURL('/?durata=16-30');
  await page.reload();
  await expect(halfHour).toHaveAttribute('aria-pressed', 'true');
  await expect(scopa).toBeVisible();
  await expect(bridge).toHaveCount(0);
});

test('favorites persist and the rules link restores the filtered catalog', async ({ page }) => {
  await page.goto('/?durata=16-30');
  const favorite = page.getByRole('button', { name: 'Aggiungi Scopa ai preferiti', exact: true });
  await favorite.click();
  await page.reload();
  const remove = page.getByRole('button', { name: 'Rimuovi Scopa dai preferiti', exact: true });
  await expect(remove).toHaveAttribute('aria-pressed', 'true');
  const favorites = page.getByRole('button', { name: /★ Preferiti/ });
  await favorites.click();

  const scopa = page.getByRole('link', { name: 'Regole di Scopa', exact: true });
  await expect(page.getByRole('link', { name: 'Regole di Marianna', exact: true })).toHaveCount(0);
  await scopa.click();
  await expect(page).toHaveURL('/regole/scopa');
  await page
    .locator('.rules-page-toolbar')
    .getByRole('link', { name: 'Torna al catalogo' })
    .click();
  await expect(page).toHaveURL('/?durata=16-30');
  await expect(favorites).toHaveAttribute('aria-pressed', 'true');
  await expect(scopa).toBeFocused();
  await remove.click();
  await expect(page.getByText('Nessun preferito salvato.')).toBeVisible();
});

test('the related rules link from Marianna opens Scala 40', async ({ page }) => {
  await page.goto('/regole/marianna');
  await page.getByRole('link', { name: 'Scala 40', exact: true }).click();
  await expect(page).toHaveURL('/regole/scala-40');
  await expect(page.getByRole('heading', { name: 'Scala 40', exact: true })).toBeVisible();
});
