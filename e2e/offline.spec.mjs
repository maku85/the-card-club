import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

async function expectNoNetwork(page) {
  expect(
    await page.evaluate(async () => {
      try {
        await fetch('/offline-network-probe', { cache: 'no-store' });
        return true;
      } catch {
        return false;
      }
    }),
  ).toBe(false);
}

async function openHomeOffline(page, context) {
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  // Block network requests even when Chromium recreates the page during a reload.
  await context.route('**/*', (route) => route.abort('internetdisconnected'));
  await context.setOffline(true);
  await expectNoNetwork(page);
}

async function reloadOffline(page) {
  await page.waitForLoadState('load');
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => performance.getEntriesByType('navigation')[0]?.type))
    .toBe('reload');
  await expectNoNetwork(page);
}

test('a rules page never visited before opens from the catalog offline', async ({
  page,
  context,
}) => {
  await openHomeOffline(page, context);
  await page.getByRole('link', { name: 'Regole di Scopa', exact: true }).click();
  await expect(page).toHaveURL('/regole/scopa');
  await expect(page.getByRole('heading', { name: 'Scopa', exact: true })).toBeVisible();
  await reloadOffline(page);
  await expect(page.getByRole('heading', { name: 'Scopa', exact: true })).toBeVisible();
  const scoreboard = page.getByRole('button', { name: 'Segnapunti', exact: true });
  await scoreboard.click();
  await expect(page.getByRole('dialog', { name: 'Segnapunti' })).toBeVisible();
});

test('a direct visit and reload work offline after only opening the home', async ({
  page,
  context,
}) => {
  await openHomeOffline(page, context);
  await page.goto('/regole/briscola');
  await expect(page.getByRole('heading', { name: 'Briscola', exact: true })).toBeVisible();
  await reloadOffline(page);
  await expect(page.getByRole('heading', { name: 'Briscola', exact: true })).toBeVisible();
  await expect(page.locator('.sheet')).toHaveCSS('max-width', '720px');
});

test('a filtered catalog URL still loads from cache after reloading offline', async ({
  page,
  context,
}) => {
  await openHomeOffline(page, context);
  const duration = page.getByRole('button', { name: '16–30 min', exact: true });
  await duration.click();
  await expect(page).toHaveURL('/?durata=16-30');
  await reloadOffline(page);
  await expect(duration).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: 'Regole di Scopa', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Regole di Bridge', exact: true })).toHaveCount(0);
});

test('deck covers are available in the catalog before their first offline use', async ({
  page,
  context,
}) => {
  await openHomeOffline(page, context);
  await page.getByRole('button', { name: 'Mazzi', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Mazzi' });
  await dialog.getByRole('button', { name: 'Francesi', exact: true }).click();
  const cover = dialog.getByRole('img', { name: /Cover$/ });
  await expect(cover).toHaveAttribute('src', '/images/decks/francesi.webp');
  await expect.poll(() => cover.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
});
