import type { IMigration } from '../migration.interface.js';

// A unit a customer sold, pawned or took in a trade moves once for its request.
const INDEX = `
create unique index if not exists stock_movement_of_unit on inventory.stock_movement (cause, cause_id)
  where cause in ('buyback', 'buyback_trade', 'pawn');
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(INDEX, { transaction });
};
