import boundaries from 'eslint-plugin-boundaries';
import { defineConfig } from 'eslint/config';
import { defaultConditionNames } from 'eslint-import-resolver-typescript';
import { baseConfig } from './index.js';

const MODULE = 'src/modules/*/*';
const shared = (...types) => ({ to: { element: { types } } });
/** A layer of the same business module; other modules are reachable only through their `index.ts`. */
const own = (...types) => ({
  to: {
    element: {
      types,
      captured: { area: '{{ from.element.captured.area }}', module: '{{ from.element.captured.module }}' },
    },
  },
});
const layer = (type) => ({ type, pattern: `${MODULE}/${type}`, capture: ['area', 'module'] });

/** Databases, queues, HTTP and providers belong to `infrastructure` and `presentation`. */
const frameworks = [
  'sequelize',
  'sequelize-typescript',
  '@nestjs/sequelize',
  'bullmq',
  '@nestjs/bullmq',
  'express',
  '@payos/*',
];

/** apps/server: the base rules, `process.env` only in the config module, and the layers of a business module. */
export const serverConfig = (tsconfigRootDir) =>
  defineConfig(
    baseConfig(tsconfigRootDir),
    {
      files: ['src/**/*.ts'],
      ignores: ['src/platform/config/**'],
      rules: {
        'no-restricted-properties': [
          'error',
          { object: 'process', property: 'env', message: 'Read configuration through the config module.' },
        ],
      },
    },
    {
      // The rules of a simple module are as pure as a `domain/`.
      files: ['src/modules/*/*/{domain,policies}/**/*.ts', 'src/common/domain/**/*.ts'],
      rules: { 'no-restricted-imports': ['error', { patterns: [...frameworks, '@nestjs/*'] }] },
    },
    {
      files: ['src/modules/*/*/application/**/*.ts', 'src/common/application/**/*.ts'],
      rules: { 'no-restricted-imports': ['error', { patterns: frameworks }] },
    },
    {
      files: ['src/modules/*/*/*.ts'],
      ignores: ['src/modules/*/*/{index,*.module,*.facade}.ts'],
      rules: {
        'no-restricted-syntax': [
          'error',
          {
            selector: 'Program',
            message: 'Only index.ts, the module and its facade lie outside a folder (AGENTS.md).',
          },
        ],
      },
    },
    {
      files: ['src/**/*.ts'],
      plugins: { boundaries },
      settings: {
        // `mu-source` resolves `#common/...` to the source, as in tsconfig.json.
        'import/resolver': {
          typescript: { project: tsconfigRootDir, conditionNames: ['mu-source', ...defaultConditionNames] },
        },
        'boundaries/include': ['src/**/*.ts'],
        'boundaries/elements': [
          { type: 'common', pattern: 'src/common' },
          { type: 'platform', pattern: 'src/platform' },
          // Before `database`: only the migrator and its tests read them.
          { type: 'migrations', pattern: 'src/database/migrations' },
          { type: 'database', pattern: 'src/database' },
          { type: 'events', pattern: 'src/events' },
          { type: 'worker', pattern: 'src/worker' },
          { type: 'check-setup', pattern: 'src/check-setup' },
          layer('domain'),
          layer('application'),
          layer('infrastructure'),
          layer('presentation'),
          { type: 'module', pattern: MODULE, capture: ['area', 'module'] },
        ],
      },
      rules: {
        'boundaries/no-unknown': 'off',
        'boundaries/dependencies': [
          'error',
          {
            default: 'disallow',
            message: '{{ from.element.type }} must not import {{ to.element.type }} (AGENTS.md, layers).',
            policies: [
              // Entry points and the app module wire everything together.
              { from: { file: { path: 'src/*.ts' } }, allow: { to: { element: { type: '*' } } } },
              { from: { element: { type: '*' } }, allow: { to: { file: { path: 'src/*.ts' } } } },
              { from: { element: { type: 'platform' } }, allow: shared('common', 'platform', 'database', 'events') },
              {
                from: { element: { type: 'database' } },
                allow: shared('common', 'platform', 'database', 'migrations'),
              },
              { from: { element: { type: 'migrations' } }, allow: shared('database', 'migrations') },
              {
                from: { element: { type: 'worker' } },
                allow: shared('common', 'platform', 'database', 'events', 'worker', 'module'),
              },
              // It tries the clients of the outside systems one by one, without the modules around them.
              {
                from: { element: { type: 'check-setup' } },
                allow: shared('common', 'platform', 'database', 'check-setup', 'infrastructure', 'module'),
              },
              { from: { element: { type: 'common' } }, allow: shared('common') },
              { from: { element: { type: 'events' } }, allow: shared('common', 'events') },
              { from: { element: { type: 'domain' } }, allow: [shared('common'), own('domain')] },
              {
                from: { element: { type: 'application' } },
                allow: [shared('common', 'events', 'module'), own('application', 'domain')],
              },
              {
                from: { element: { type: 'infrastructure' } },
                allow: [
                  shared('common', 'platform', 'database', 'events', 'module'),
                  own('infrastructure', 'application', 'domain'),
                ],
              },
              {
                from: { element: { type: 'presentation' } },
                allow: [
                  shared('common', 'platform', 'database', 'module'),
                  own('presentation', 'application', 'domain'),
                ],
              },
              {
                from: { element: { type: 'module' } },
                allow: [
                  shared('common', 'platform', 'database', 'events', 'module'),
                  own('presentation', 'application', 'infrastructure', 'domain'),
                ],
              },
            ],
          },
        ],
      },
    },
  );
