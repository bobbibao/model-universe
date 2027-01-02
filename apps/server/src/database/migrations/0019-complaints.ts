import type { IMigration } from '../migration.interface.js';

const CHANGES = `
-- The shop agreed that something is wrong; from then on the customer has a code for it.
alter table returns.return_request
  add column if not exists confirmed_at timestamptz,
  add column if not exists confirmed_by_user_id integer constraint return_request_confirmed_by_fkey
    references identity."user" (id) on delete restrict on update cascade,
  -- An admin wrote down what the customer told the shop elsewhere.
  add column if not exists is_opened_by_shop boolean not null default false,
  -- What the shop still wants to see, until the customer sends it or the shop decides.
  add column if not exists evidence_note text,
  add column if not exists evidence_due_at timestamptz;
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(CHANGES, { transaction });
};
