import type { IMigration } from '../migration.interface.js';

const COLUMNS = `
alter table identity.email_verification
  add column if not exists sign_up_token_hash varchar(64) unique,
  add column if not exists sign_up_expires_at timestamptz;
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(COLUMNS, { transaction });
};
