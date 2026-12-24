import type { IMigration } from '../migration.interface.js';

// `pending`: written here, and a platform still has to follow. `failed`: the platform refused. The same key may be sent again.
const STATUS = `
alter table agent_gateway.agent_action drop constraint if exists agent_action_status_valid;
alter table agent_gateway.agent_action
  add constraint agent_action_status_valid check (status in ('pending', 'applied', 'reverted', 'failed'));
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(STATUS, { transaction });
};
