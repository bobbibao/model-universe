import type { IMigration } from '../migration.interface.js';

/** Nobody has to tell either; the code is the one typed while signing up. */
const COLUMNS = `
alter table identity."user" add column if not exists birth_date date,
  add column if not exists referral_code varchar(32);
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(COLUMNS, { transaction });
};
