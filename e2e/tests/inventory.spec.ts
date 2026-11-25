import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

// Every test acts as its own brand-new user, so tests are isolated from each other
// and can run in parallel without cleaning the database.
test.beforeEach(async ({ page }) => {
  await page.goto(`/?as=e2e-${randomUUID()}@example.com`);
});

async function addItem(page: Page, item: { name: string; store: string; brand?: string }) {
  await page.getByLabel('Product name').fill(item.name);
  if (item.brand) await page.getByLabel('Brand').fill(item.brand);
  await page.getByLabel('Store').fill(item.store);
  await page.getByLabel('Purchase date').fill('2026-11-20');
  await page.getByRole('button', { name: 'Add item' }).click();
  // Wait for the save to finish, or the next call can type into a form that is still saving.
  await expect(groceries(page).getByText(item.name)).toBeVisible();
}

const groceries = (page: Page) => page.getByRole('list', { name: 'Groceries' });

test('a new user sees an empty state', async ({ page }) => {
  await expect(page.getByText('No groceries yet')).toBeVisible();
});

test('adds an item and it survives a reload', async ({ page }) => {
  await addItem(page, { name: 'Great Value Organic Strawberries', brand: 'Great Value', store: 'Walmart' });

  const row = groceries(page).getByRole('listitem').filter({ hasText: 'Great Value Organic Strawberries' });
  await expect(row).toContainText('Walmart');
  await expect(page.getByLabel('Product name')).toHaveValue(''); // form reset

  await page.reload();
  await expect(groceries(page).getByText('Great Value Organic Strawberries')).toBeVisible();
});

test('shows validation errors and adds nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'Add item' }).click();

  await expect(page.getByText('Name is required')).toBeVisible();
  await expect(page.getByText('Store is required')).toBeVisible();
  await expect(page.getByLabel('Product name')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('No groceries yet')).toBeVisible();
});

test('rejects a malformed UPC', async ({ page }) => {
  await page.getByLabel('Product name').fill('Milk');
  await page.getByLabel('Store').fill('Costco');
  await page.getByLabel('UPC').fill('123');
  await page.getByRole('button', { name: 'Add item' }).click();

  await expect(page.getByText('UPC must be 8-14 digits')).toBeVisible();
});

test('search filters the list', async ({ page }) => {
  await addItem(page, { name: 'Strawberries', store: 'Walmart' });
  await addItem(page, { name: 'Frozen Peas', store: 'Costco' });
  await expect(groceries(page).getByRole('listitem')).toHaveCount(2);

  await page.getByLabel('Search groceries').fill('peas');
  await expect(groceries(page).getByText('Frozen Peas')).toBeVisible();
  await expect(groceries(page).getByText('Strawberries')).toBeHidden();

  await page.getByLabel('Search groceries').fill('nothing-matches');
  await expect(page.getByText('No items match your search.')).toBeVisible();
});

test('deleting an item removes it, even after reload', async ({ page }) => {
  await addItem(page, { name: 'Frozen Peas', store: 'Costco' });
  await expect(groceries(page).getByText('Frozen Peas')).toBeVisible();

  await page.getByRole('button', { name: 'Delete Frozen Peas' }).click();
  await expect(groceries(page).getByText('Frozen Peas')).toBeHidden();

  await page.reload();
  await expect(page.getByText('No groceries yet')).toBeVisible();
});