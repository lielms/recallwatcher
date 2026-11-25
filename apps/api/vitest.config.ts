import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/test-env';

export default defineConfig({
  test: {
    env: { DATABASE_URL: TEST_DATABASE_URL },
    globalSetup: ['./test/global-setup.ts'],
    fileParallelism: false, // all test files share one database
  },
});