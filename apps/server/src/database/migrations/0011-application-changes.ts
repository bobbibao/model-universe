import type { IMigration } from '../migration.interface.js';

// The hash of an audit row leaves out empty columns, so the rows from before keep theirs.
const APPLICATION_IN_AUDIT = `
  alter table audit.audit_event add column if not exists application text;
  alter table audit.audit_event add column if not exists connection_id integer;`;

// One row for each change that an application asked for through the bridge, for as long as it can be confirmed or
// repeated. What was done stays in the audit log.
const APPLICATION_CHANGE = `
  create schema if not exists api_bridge;
  create table if not exists api_bridge.application_change (
    id uuid primary key,
    connection_id integer not null,
    user_id integer not null references identity."user" (id) on delete cascade,
    request_key text,
    operation text not null,
    input jsonb not null,
    state_digest text,
    is_code_required boolean not null,
    started_at timestamptz,
    outcome jsonb,
    created_at timestamptz not null,
    expires_at timestamptz not null,
    constraint application_change_key_once unique (connection_id, request_key)
  );
  create index if not exists application_change_expires_at on api_bridge.application_change (expires_at);
  create index if not exists application_change_user_id on api_bridge.application_change (user_id);`;

export const up: IMigration['up'] = async ({ sequelize, transaction }) => {
  await sequelize.query([APPLICATION_IN_AUDIT, APPLICATION_CHANGE].join('\n'), { transaction });
};
