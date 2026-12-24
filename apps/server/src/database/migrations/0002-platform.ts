import { PostgresOutboxStore } from '@nestjs/outbox/postgres';
import { QueryTypes } from 'sequelize';
import type { IMigration } from '../migration.interface.js';

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(
    `CREATE SCHEMA IF NOT EXISTS platform;
     CREATE TABLE IF NOT EXISTS platform.idempotency_key (
       key_hash text PRIMARY KEY,
       owner text,
       fingerprint text NOT NULL,
       -- Not jsonb, which refuses some valid answers (a zero character in a text).
       response json,
       expires_at timestamptz NOT NULL
     );
     CREATE INDEX IF NOT EXISTS idempotency_key_expires_at ON platform.idempotency_key (expires_at);

     -- For append-only tables: BEFORE UPDATE OR DELETE ... EXECUTE FUNCTION platform.reject_mutation('<message>').
     CREATE OR REPLACE FUNCTION platform.reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
     BEGIN
       RAISE EXCEPTION '%', TG_ARGV[0];
     END $$;

     -- The version table of the outbox library, so that its own SQL can be asked for what is missing.
     CREATE SCHEMA IF NOT EXISTS outbox;
     CREATE TABLE IF NOT EXISTS outbox.migrations (
       version integer PRIMARY KEY,
       name text NOT NULL,
       applied_at timestamptz NOT NULL DEFAULT now()
     );`,
    { transaction },
  );
  const [applied] = await sequelize.query<{ version: number }>(
    'SELECT coalesce(max(version), 0) AS version FROM outbox.migrations',
    { transaction, type: QueryTypes.SELECT },
  );
  const from = applied?.version ?? 0;
  if (from < PostgresOutboxStore.schemaVersion) {
    await sequelize.query(PostgresOutboxStore.migrationSql({ schema: 'outbox', from }), { transaction });
  }
};
