import type { IMigration } from '../migration.interface.js';

const SCHEMAS = [
  'platform',
  'audit',
  'products',
  'categories',
  'pricing',
  'inventory',
  'media',
  'checkout',
  'orders',
  'payments',
  'reservations',
  'returns',
  'shipping',
  'identity',
  'loyalty',
  'engagement',
  'trade_in',
  'marketplace',
  'marketing',
  'market',
  'mcp',
  'agent_gateway',
  'finance',
  'policies',
  'notifications',
  'settings',
  'analytics',
];

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(SCHEMAS.map((schema) => `create schema if not exists ${schema};`).join('\n'), { transaction });
  // Used as `before update or delete ... execute function platform.reject_mutation('<message>')` on append-only tables.
  await sequelize.query(
    `create or replace function platform.reject_mutation() returns trigger language plpgsql as $$
     begin
       raise exception '%', tg_argv[0];
     end $$`,
    { transaction },
  );
};
