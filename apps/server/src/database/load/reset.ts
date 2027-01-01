import type { Client } from 'pg';
import { MAPPED_TABLES, schemaOf } from './mapping.js';

/** Every schema the migrations create. */
export const NEW_SCHEMAS: readonly string[] = [
  ...new Set([
    ...MAPPED_TABLES.map(schemaOf),
    'platform',
    'outbox',
    'audit',
    'media',
    'mcp',
    'connections',
    'admin_mcp',
    'api_bridge',
    'capital',
    'parts',
    'gifts',
    'analytics',
  ]),
];

/** A row here was written by the new system itself, never by the load: the database is in use. */
const LIVE_TABLES: Readonly<Record<string, string>> = {
  'audit.audit_event': 'true',
  'audit.incident': 'true',
  'platform.idempotency_key': 'true',
  'outbox.messages': 'true',
  'outbox.dead_letters': 'true',
  'outbox.inbox': 'true',
  'identity.session': 'true',
  'inventory.stock_movement': 'true',
};

/**
 * Removes everything the migrations made, so that they can run again: append-only rows cannot be deleted, and their
 * triggers are never turned off.
 */
export async function dropNewSchemas(target: Client): Promise<void> {
  for (const [table, isLive] of Object.entries(LIVE_TABLES)) {
    const { rows: exists } = await target.query('select where to_regclass($1) is not null', [table]);
    if (exists.length && (await target.query(`select from ${table} where ${isLive} limit 1`)).rowCount)
      throw new Error(`--replace refused: ${table} has rows, so the new system is already in use.`);
  }
  await target.query(`
    drop schema if exists ${NEW_SCHEMAS.join(', ')} cascade;
    drop table if exists public.schema_migration`);
}
