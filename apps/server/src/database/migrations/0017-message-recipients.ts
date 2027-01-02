import type { IMigration } from '../migration.interface.js';

const CHANGES = `
-- Who got the message where the recipient does not say it: the Telegram group, or the customer whose browser it is.
alter table notifications.notification_delivery add column if not exists recipient_name text;
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(CHANGES, { transaction });
};
