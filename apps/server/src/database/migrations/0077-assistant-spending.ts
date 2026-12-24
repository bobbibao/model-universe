import type { IMigration } from '../migration.interface.js';

// What the models of the customer assistant cost on each day of the shop, for the limit an admin can set.
const TABLE = `
create table if not exists agent_gateway.assistant_spending (
  day date primary key,
  spent_vnd bigint not null constraint assistant_spending_positive check (spent_vnd >= 0),
  updated_at timestamptz not null
);
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(TABLE, { transaction });
};
