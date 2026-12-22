import type { Sequelize, Transaction } from 'sequelize';

export interface IMigrationContext {
  readonly sequelize: Sequelize;
}

/** What a file in `migrations/` exports. `up` runs in one transaction and must be safe to run again. */
export interface IMigration {
  up(context: IMigrationContext & { readonly transaction: Transaction }): Promise<void>;
}
