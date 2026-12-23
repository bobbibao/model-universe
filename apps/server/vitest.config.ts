import { defineConfig } from 'vitest/config';

// `unit` does no I/O; `db` starts a disposable PostgreSQL (and Redis) in containers.
export default defineConfig({
  // The rules of the live shop, which tests compare with, find their library here: its own packages are not installed.
  resolve: { tsconfigPaths: true, dedupe: ['decimal.js'] },
  // `#common/...` is the source here and `dist` in the built app: "imports" in package.json.
  // Without 'module', which Node does not know: tests load the same files of a library as the server.
  ssr: { resolve: { conditions: ['mu-source', 'node', 'development|production'] } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['test/**/*.test.ts'],
          exclude: ['**/*.db.test.ts', '**/node_modules/**', 'dist/**'],
          setupFiles: ['reflect-metadata'],
        },
      },
      {
        extends: true,
        test: {
          name: 'db',
          include: ['test/**/*.db.test.ts'],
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
