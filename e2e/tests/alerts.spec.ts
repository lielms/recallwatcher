import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addItem } from '../support/ui';
import { SEED_RECALL_URL, seedItem, seedRecall, uniqueBrand, uniqueUpc } from '../support/seed';

// Opens the app as a brand-new user and returns their email (needed for seeding).
async function openAsNewUser(page: Page) {
  const email = `e2e-${randomUUID()}@example.com`;
  await page.goto(`/?as=${email}`);
  return email;
}

const goToAlerts = (page: Page) => page.getByRole('link', { name: 'Recall alerts' }).click();
const checkForRecalls = (page: Page) => page.getByRole('button', { name: 'Check for recalls' }).click();
const alertCard = (page: Page, text: string) => page.getByRole('article').filter({ hasText: text });

// A user with nothing matching sees a clear empty state.
test('shows an empty state when nothing matches', async ({ page }) => {
  await openAsNewUser(page);
  await goToAlerts(page);
  await expect(page.getByText('No recalls match your items.')).toBeVisible();
});

// Brand + product with no lot info is a possible match; reasons, recall details and link are shown, and it persists.
test('a possible match shows its reasons and survives a reload', async ({ page }) => {
  const brand = uniqueBrand();
  await openAsNewUser(page);
  await addItem(page, { name: 'Creamy Peanut Butter 16 oz', brand, store: 'Test Mart' });
  await seedRecall({ brand });

  await goToAlerts(page);
  await checkForRecalls(page);
  await expect(page.getByText('Recall check complete.')).toBeVisible();

  const card = alertCard(page, brand);
  await expect(card.getByText('Possible match')).toBeVisible();
  await expect(card.getByRole('list', { name: 'Why this matched' })).toContainText(`Brand matches "${brand}".`);
  await expect(card.getByRole('list', { name: 'Why this matched' })).toContainText('no usable lot code');
  await expect(card).toContainText('Possible Salmonella contamination');
  await expect(card.getByRole('link', { name: 'View recall notice' })).toHaveAttribute('href', SEED_RECALL_URL);

  await page.reload();
  await expect(alertCard(page, brand)).toBeVisible();
});

// A UPC listed in the recall confirms the match on its own.
test('a UPC match is confirmed', async ({ page }) => {
  const upc = uniqueUpc();
  await openAsNewUser(page);
  await addItem(page, { name: 'Creamy Peanut Butter 16 oz', brand: uniqueBrand(), store: 'Test Mart', upc });
  await seedRecall({ brand: uniqueBrand(), upcs: [upc] });

  await goToAlerts(page);
  await checkForRecalls(page);

  const card = alertCard(page, 'Creamy Peanut Butter 16 oz');
  await expect(card.getByText('Confirmed match')).toBeVisible();
  await expect(card.getByRole('list', { name: 'Why this matched' })).toContainText(`UPC ${upc} is listed in this recall.`);
});

// A lot typed in the form (with a hyphen) matches the recall's lot after normalization.
test('a lot code entered in the form confirms the match', async ({ page }) => {
  const brand = uniqueBrand();
  await openAsNewUser(page);
  await addItem(page, { name: 'Creamy Peanut Butter 16 oz', brand, store: 'Test Mart', lotCode: 'L-100' });
  await seedRecall({ brand, lotCodes: ['L100'] });

  await goToAlerts(page);
  await checkForRecalls(page);

  const card = alertCard(page, brand);
  await expect(card.getByText('Confirmed match')).toBeVisible();
  await expect(card.getByRole('list', { name: 'Why this matched' })).toContainText('Lot L-100 is listed in this recall.');
});

// A best-by date entered in the form confirms the match when the recall lists that date.
test('a best-by date entered in the form confirms the match', async ({ page }) => {
  const brand = uniqueBrand();
  await openAsNewUser(page);
  await addItem(page, { name: 'Creamy Peanut Butter 16 oz', brand, store: 'Test Mart', bestBy: '2026-12-01' });
  await seedRecall({ brand, bestByDates: ['2026-12-01'] });

  await goToAlerts(page);
  await checkForRecalls(page);

  const card = alertCard(page, brand);
  await expect(card.getByText('Confirmed match')).toBeVisible();
  await expect(card.getByRole('list', { name: 'Why this matched' })).toContainText('Date 2026-12-01 is listed in this recall.');
});

// A known lot that the recall doesn't list is still shown, at the lower tier (item seeded: the form has no lot field yet).
test('a lot that is not listed shows the lower tier', async ({ page }) => {
  const brand = uniqueBrand();
  const email = await openAsNewUser(page);
  await seedItem(email, { brand, lotCode: 'ZZ999' });
  await seedRecall({ brand, lotCodes: ['L100'] });

  await goToAlerts(page);
  await checkForRecalls(page);

  const card = alertCard(page, brand);
  await expect(card.getByText('Same product, lot not listed')).toBeVisible();
  await expect(card.getByRole('list', { name: 'Why this matched' })).toContainText(
    "Lot ZZ999 isn't among the lots listed in this recall.",
  );
});

// One user's alerts never appear for another user.
test("another user doesn't see my alerts", async ({ page }) => {
  const brand = uniqueBrand();
  const owner = await openAsNewUser(page);
  await seedItem(owner, { brand });
  await seedRecall({ brand });
  await goToAlerts(page);
  await checkForRecalls(page);
  await expect(alertCard(page, brand)).toBeVisible();

  await openAsNewUser(page); // different user
  await goToAlerts(page);
  await expect(page.getByText('No recalls match your items.')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
});