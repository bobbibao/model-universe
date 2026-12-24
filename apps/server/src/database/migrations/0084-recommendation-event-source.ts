import type { IMigration } from '../migration.interface.js';

const CHANGES = `
create index if not exists recommendation_event_source_created_idx
  on engagement.recommendation_event (source_product_id, created_at) where source_product_id is not null;
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(CHANGES, { transaction });
};
