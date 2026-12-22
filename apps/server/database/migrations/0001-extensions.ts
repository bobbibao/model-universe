import type { IMigration } from '../migration.interface.js';

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query('CREATE EXTENSION IF NOT EXISTS vector', { transaction });
};
