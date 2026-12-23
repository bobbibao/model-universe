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
  'refunds',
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
};
