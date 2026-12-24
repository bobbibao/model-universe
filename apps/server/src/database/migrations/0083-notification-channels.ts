import type { IMigration } from '../migration.interface.js';

const CHANGES = `
alter table notifications.notification_delivery add column if not exists mailbox text not null default 'general';
create table if not exists notifications.telegram_group (
  topic text primary key,
  chat_id text not null,
  title text not null,
  linked_at timestamptz not null
);
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(CHANGES, { transaction });
};
