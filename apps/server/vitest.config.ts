import { defineConfig } from 'vitest/config';

// `unit` does no I/O; `db` starts a disposable PostgreSQL (and Redis) in containers.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['{src,test,database}/**/*.test.ts'],
          exclude: ['**/*.db.test.ts', '**/node_modules/**', 'dist/**'],
          setupFiles: ['reflect-metadata'],
        },
      },
      {
        extends: true,
        test: {
          name: 'db',
          include: ['{src,test,database}/**/*.db.test.ts'],
          exclude: ['**/node_modules/**', 'dist/**'],
          setupFiles: ['reflect-metadata'],
          globalSetup: ['test/support/containers.global.ts'],
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
