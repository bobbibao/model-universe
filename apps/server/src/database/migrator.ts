import { basename, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug } from 'umzug';
import type { IMigration, IMigrationContext } from './migration.interface.js';

const isMigration = (module: unknown): module is IMigration =>
  typeof module === 'object' && module !== null && 'up' in module && typeof module.up === 'function';

/** Every file of `migrations/`, in name order; the applied names are kept in `public.schema_migration`. */
export const createMigrator = (sequelize: Sequelize): Umzug<IMigrationContext> =>
  new Umzug<IMigrationContext>({
    migrations: {
      glob: ['*.{ts,js}', { cwd: join(import.meta.dirname, 'migrations'), ignore: '*.d.ts' }],
      resolve: ({ name, path }) => ({
        // The same name in TypeScript (tests) and in the compiled image.
        name: basename(name, extname(name)),
        up: async ({ context }) => {
          if (!path) throw new Error(`Migration ${name} has no file.`);
          const migration: unknown = await import(pathToFileURL(path).href);
          if (!isMigration(migration)) throw new Error(`Migration ${name} does not export up().`);
          await context.sequelize.transaction((transaction) => migration.up({ sequelize, transaction }));
        },
      }),
    },
    context: { sequelize },
    storage: new SequelizeStorage({ sequelize, tableName: 'schema_migration' }),
    logger: undefined,
  });
