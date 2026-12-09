import { expect, type Page } from '@playwright/test';

// The grocery list on the inventory page.
export const groceries = (page: Page) => page.getByRole('list', { name: 'Groceries' });

// Fills and submits the add form, then waits for the item to appear in the list.
export async function addItem(
  page: Page,
  item: { name: string; store: string; brand?: string; upc?: string },
) {
  await page.getByLabel('Product name').fill(item.name);
  if (item.brand) await page.getByLabel('Brand').fill(item.brand);
  if (item.upc) await page.getByLabel('UPC').fill(item.upc);
  await page.getByLabel('Store').fill(item.store);
  await page.getByLabel('Purchase date').fill('2026-11-20');
  await page.getByRole('button', { name: 'Add item' }).click();
  // Wait for the save to finish, or the next call can type into a form that is still saving.
  await expect(groceries(page).getByText(item.name)).toBeVisible();
}