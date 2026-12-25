import type { IMigration } from '../migration.interface.js';

// Whether the customer had agreed to marketing cookies when they ordered: only then may an ad platform learn, in hashes,
// who bought. Orders of before never asked.
export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(
    'alter table orders."order" add column if not exists has_marketing_consent boolean not null default false',
    { transaction },
  );
};
