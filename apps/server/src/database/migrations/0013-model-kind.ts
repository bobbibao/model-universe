import type { IMigration } from '../migration.interface.js';

/** Products from before stay without one until somebody edits them. */
const MODEL_KIND = `
alter table products.product add column if not exists model_kind varchar(16)
  constraint product_model_kind_valid check (model_kind in ('kit', 'metal_build'));
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(MODEL_KIND, { transaction });
};
