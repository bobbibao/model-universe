import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { z } from 'zod';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { AgentCapability } from '../../domain/capability.js';
import type { IAgentSettingsRepository } from '../../application/ports/agent-settings.repository.interface.js';
import { type AutonomyModes, DEFAULT_AGENT_SETTINGS, type IAgentSettings } from '../../domain/agent-settings.js';

const { modes: defaults, isAgentEnabled, marginFloorPercent } = DEFAULT_AGENT_SETTINGS;
const modeOf = (capability: AgentCapability) =>
  z.enum(['off', 'shadow', 'ask', 'auto_low']).default(defaults[capability]);
const modesSchema = z.object({
  promotion: modeOf('promotion'),
  facebook_post: modeOf('facebook_post'),
  ads_meta: modeOf('ads_meta'),
  ads_google: modeOf('ads_google'),
  ads_tiktok: modeOf('ads_tiktok'),
  inventory: modeOf('inventory'),
  ops_tasks: modeOf('ops_tasks'),
});

/** A value that makes no sense stops the write: the agent never falls back to a rule the owner did not choose. */
const settingsSchema = z.object({
  'growth.enabled': z.boolean().default(isAgentEnabled),
  'growth.goal': z.object({ margin_floor_pct: z.number() }).default({ margin_floor_pct: marginFloorPercent }),
  autonomy: modesSchema.prefault({}),
});

@Injectable()
export class SequelizeAgentSettingsRepository implements IAgentSettingsRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async read(transaction: ITransaction): Promise<IAgentSettings> {
    const rows = await this.sequelize.query<{ readonly key: string; readonly value: unknown }>(
      `SELECT key, value FROM agent_gateway.agent_setting WHERE key IN ('growth.enabled', 'growth.goal', 'autonomy')`,
      { type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
    );
    const settings = settingsSchema.parse(Object.fromEntries(rows.map(({ key, value }) => [key, value])));
    return {
      isAgentEnabled: settings['growth.enabled'],
      modes: settings.autonomy,
      marginFloorPercent: settings['growth.goal'].margin_floor_pct,
    };
  }

  async demote(
    capabilities: readonly AgentCapability[],
    reason: string,
    transaction: ITransaction,
  ): Promise<AgentCapability[]> {
    const inTransaction = { transaction: toSequelizeTransaction(transaction) };
    const [row] = await this.sequelize.query<{ readonly value: unknown; readonly version: number }>(
      `SELECT value, version FROM agent_gateway.agent_setting WHERE key = 'autonomy' FOR UPDATE`,
      { type: QueryTypes.SELECT, ...inTransaction },
    );
    // Nothing acts alone until the owner saved it.
    if (!row) return [];
    const before: AutonomyModes = modesSchema.parse(row.value);
    const demoted = capabilities.filter((capability) => before[capability] === 'auto_low');
    if (!demoted.length) return [];
    const after = { ...before, ...Object.fromEntries(demoted.map((capability) => [capability, 'ask'])) };
    await this.sequelize.query(
      `WITH saved AS (
         UPDATE agent_gateway.agent_setting
            SET value = CAST(:after AS jsonb), version = :version, updated_by_user_id = NULL, updated_at = now()
          WHERE key = 'autonomy')
       INSERT INTO agent_gateway.agent_setting_audit (key, old_value, new_value, version, reason, created_at)
       VALUES ('autonomy', CAST(:before AS jsonb), CAST(:after AS jsonb), :version, :reason, now())`,
      {
        replacements: {
          before: JSON.stringify(row.value),
          after: JSON.stringify(after),
          version: row.version + 1,
          reason: `auto-demotion: ${reason}`,
        },
        ...inTransaction,
      },
    );
    return demoted;
  }
}
