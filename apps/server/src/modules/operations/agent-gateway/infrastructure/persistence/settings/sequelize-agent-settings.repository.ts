import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { z } from 'zod';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { AgentCapability } from '../../../domain/settings/capability.js';
import type {
  IAgentSettingsRepository,
  IGrowthTargets,
  ISettingHistoryEntry,
  ISettingSave,
  IStoredSettings,
} from '../../../application/settings/ports/agent-settings.repository.interface.js';
import type { AutonomyModes, IAgentSettings } from '../../../domain/settings/agent-settings.js';
import { AUTONOMY_MODES } from '../../../domain/settings/capability.js';
import { SETTING_DEFAULTS } from '../../../domain/settings/saved-setting.js';
import { AgentSettingAuditModel } from './agent-setting-audit.model.js';
import { AgentSettingModel } from './agent-setting.model.js';

const modeOf = (capability: AgentCapability) => z.enum(AUTONOMY_MODES).default(SETTING_DEFAULTS.autonomy[capability]);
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
  'growth.enabled': z.boolean().default(SETTING_DEFAULTS['growth.enabled']),
  'growth.goal': z.object({ margin_floor_pct: z.number() }).default(SETTING_DEFAULTS['growth.goal']),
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

  async readAll(transaction?: ITransaction): Promise<IStoredSettings> {
    const rows = await AgentSettingModel.findAll(
      transaction ? { transaction: toSequelizeTransaction(transaction) } : {},
    );
    return {
      values: { ...SETTING_DEFAULTS, ...Object.fromEntries(rows.map(({ key, value }) => [key, value])) },
      saved: new Map(rows.map(({ key, version, updatedAt }) => [key, { version, updatedAt: updatedAt as Date }])),
    };
  }

  async save(
    { change: { key, value }, oldValue, expectedVersion, userId, reason }: ISettingSave,
    transaction: ITransaction,
  ): Promise<boolean> {
    const inTransaction = { transaction: toSequelizeTransaction(transaction) };
    const version = expectedVersion + 1;
    // Of two people who saved at the same time, the version lets one in.
    const [saved] = await this.sequelize.query(
      `INSERT INTO agent_gateway.agent_setting AS setting
              (key, value, version, updated_by_user_id, created_at, updated_at)
       VALUES (:key, CAST(:value AS jsonb), :version, :userId, now(), now())
       ON CONFLICT (key) DO UPDATE
          SET value = EXCLUDED.value, version = EXCLUDED.version, updated_by_user_id = EXCLUDED.updated_by_user_id,
              updated_at = now()
        WHERE setting.version = :expectedVersion
       RETURNING version`,
      {
        replacements: { key, value: JSON.stringify(value), version, userId, expectedVersion },
        type: QueryTypes.SELECT,
        ...inTransaction,
      },
    );
    const isSaved = saved !== undefined;
    if (isSaved)
      await AgentSettingAuditModel.create(
        { key, oldValue, newValue: value, version, changedByUserId: userId, reason },
        inTransaction,
      );
    return isSaved;
  }

  async listHistory(limit: number): Promise<ISettingHistoryEntry[]> {
    const rows = await AgentSettingAuditModel.findAll({ order: [['id', 'DESC']], limit });
    return rows.map((row) => ({
      id: row.id as number,
      key: row.key,
      oldValue: row.oldValue,
      newValue: row.newValue,
      version: row.version,
      changedByUserId: row.changedByUserId,
      reason: row.reason,
      createdAt: row.createdAt as Date,
    }));
  }

  async findTargets(): Promise<IGrowthTargets | null> {
    const [targets] = await this.sequelize.query<IGrowthTargets>(
      `SELECT month::text AS month,
              trailing_monthly_revenue_vnd::float8 AS "trailingMonthlyRevenueVnd",
              revenue_target_vnd::float8 AS "revenueTargetVnd",
              revenue_target_source AS "revenueTargetSource",
              coalesce(monthly_ad_cap_vnd, 0)::float8 AS "monthlyAdCapVnd",
              monthly_ad_cap_source AS "monthlyAdCapSource"
         FROM analytics.growth_targets`,
      { type: QueryTypes.SELECT },
    );
    return targets ?? null;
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
