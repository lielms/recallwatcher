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

// The card lists the recall's UPCs, lots and dates so the user can compare their package.
test('the card shows what to check on the package', async ({ page }) => {
  const brand = uniqueBrand();
  const upc = uniqueUpc();
  const email = await openAsNewUser(page);
  await seedItem(email, { brand });
  await seedRecall({ brand, upcs: [upc], lotCodes: ['L100', 'L200'], bestByDates: ['2026-12-01'] });

  await goToAlerts(page);
  await checkForRecalls(page);

  const card = alertCard(page, brand);
  await expect(card.getByRole('heading', { name: 'What to check on your package' })).toBeVisible();
  await expect(card.getByRole('list', { name: 'Lot codes to look for' })).toContainText('L100');
  await expect(card.getByRole('list', { name: 'Lot codes to look for' })).toContainText('L200');
  await expect(card.getByRole('list', { name: 'Best-by dates to look for' })).toContainText('2026-12-01');
  await expect(card.getByRole('list', { name: 'UPCs to look for' })).toContainText(upc);
});

// With no identifiers listed, the card tells the user to compare product details instead.
test('a recall with no identifiers tells the user to compare the product', async ({ page }) => {
  const brand = uniqueBrand();
  const email = await openAsNewUser(page);
  await seedItem(email, { brand });
  await seedRecall({ brand });

  await goToAlerts(page);
  await checkForRecalls(page);

  const card = alertCard(page, brand);
  await expect(card.getByText("This recall doesn't list lot codes, dates or UPCs")).toBeVisible();
  await expect(card.getByRole('list', { name: 'Lot codes to look for' })).toHaveCount(0);
});

// Very long lot lists are cut at 10 entries, with a pointer to the full notice.
test('a long lot list is shortened', async ({ page }) => {
  const brand = uniqueBrand();
  const email = await openAsNewUser(page);
  await seedItem(email, { brand });
  const lots = Array.from({ length: 12 }, (_, i) => `LOT${String(i + 1).padStart(2, '0')}`);
  await seedRecall({ brand, lotCodes: lots });

  await goToAlerts(page);
  await checkForRecalls(page);

  const card = alertCard(page, brand);
  await expect(card.getByRole('list', { name: 'Lot codes to look for' }).getByRole('listitem')).toHaveCount(10);
  await expect(card.getByText('and 2 more')).toBeVisible();
});

// Bought 25 days after the recall: shown at the lowest tier, with the explanation.
test('a purchase well after the recall shows the unlikely tier', async ({ page }) => {
  const brand = uniqueBrand();
  const email = await openAsNewUser(page);
  await seedItem(email, { brand, purchaseDate: '2026-12-15' });
  await seedRecall({ brand });

  await goToAlerts(page);
  await checkForRecalls(page);

  const card = alertCard(page, brand);
  await expect(card.getByText('Unlikely (bought after the recall)')).toBeVisible();
  await expect(card.getByRole('list', { name: 'Why this matched' })).toContainText(
    '25 days after this recall was announced',
  );
});

// Bought 30+ days after the recall: no alert at all.
test('a purchase 30+ days after the recall is not alerted', async ({ page }) => {
  const brand = uniqueBrand();
  const email = await openAsNewUser(page);
  await seedItem(email, { brand, purchaseDate: '2027-01-10' });
  await seedRecall({ brand });

  await goToAlerts(page);
  await checkForRecalls(page);

  await expect(page.getByText('Recall check complete.')).toBeVisible();
  await expect(page.getByText('No recalls match your items.')).toBeVisible();
});