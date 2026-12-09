import { cleanupSeededRecalls } from './seed';

// Runs once before the suite: clears recalls seeded by previous runs.
export default async function globalSetup() {
  await cleanupSeededRecalls();
}