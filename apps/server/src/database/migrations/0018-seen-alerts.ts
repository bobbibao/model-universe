import type { IMigration } from '../migration.interface.js';

const CHANGES = `
-- Which alerts each member of staff has looked at. Seen is not settled: the work of the alert still waits.
create table if not exists notifications.admin_alert_seen (
  user_id integer not null references identity."user" (id) on delete cascade,
  alert_id integer not null references notifications.admin_alert (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, alert_id)
);
create index if not exists admin_alert_seen_alert_id on notifications.admin_alert_seen (alert_id);
-- Browsers kept this for themselves before. What is older than a day is no news to anybody any more.
insert into notifications.admin_alert_seen (user_id, alert_id)
  select person.id, alert.id
    from identity."user" person cross join notifications.admin_alert alert
   where person.role in ('ADMIN', 'STAFF') and alert.status = 'open' and alert.created_at < now() - interval '1 day'
  on conflict do nothing;
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(CHANGES, { transaction });
};
