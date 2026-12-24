import type { IMigration } from '../migration.interface.js';

// `is_stop_pending`: the shop stopped an ad and its platform did not confirm that yet. Links into the shop with the
// name of their campaign, and addresses of pictures, can be longer than 255 characters.
const CHANGES = `
alter table marketing.ad_campaign add column if not exists is_stop_pending boolean not null default false;
alter table marketing.ad_campaign alter column link_path type text;
alter table marketing.marketing_post alter column link type text;
alter table marketing.marketing_post alter column image_url type text;
create index if not exists marketing_budget_entry_ad_ref on marketing.marketing_budget_entry (ad_ref);
create or replace trigger marketing_budget_entry_append_only
  before update or delete on marketing.marketing_budget_entry
  for each row execute function platform.reject_mutation('marketing.marketing_budget_entry is append-only');
`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query(CHANGES, { transaction });
};
