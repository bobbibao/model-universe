import type { IMigration } from '../migration.interface.js';

const TABLES = `
create table if not exists identity.second_factor (
  user_id integer primary key references identity."user" (id) on delete cascade,
  secret text,
  pending_secret text,
  last_time_step integer not null default 0,
  recovery_code_hashes jsonb not null default '[]',
  created_at timestamptz not null,
  updated_at timestamptz not null
);
alter table identity.session add column if not exists step_up_at timestamptz;
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(TABLES, { transaction });
};
