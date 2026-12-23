import type { IMigration } from '../migration.interface.js';

const INDEX = `
create unique index if not exists product_cost_profile_one_approved
  on pricing.product_cost_profile (product_id) where status = 'APPROVED';
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(INDEX, { transaction });
};
