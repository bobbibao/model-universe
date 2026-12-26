import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { z } from 'zod';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IGrowthSettingsReader } from '../../../application/agent/ports/growth-settings.reader.interface.js';
import type { IGrowthSettings } from '../../../domain/agent/growth-settings.js';

const mode = z.enum(['off', 'shadow', 'ask', 'auto_low']);

/** What holds until the owner saved something else; the same as in today's shop. */
const settingsSchema = z
  .object({
    'growth.enabled': z.boolean().default(true),
    'growth.caps': z
      .object({ per_campaign_vnd: z.int(), per_day_vnd: z.int() })
      .default({ per_campaign_vnd: 3_000_000, per_day_vnd: 500_000 }),
    autonomy: z
      .object({
        promotion: mode.default('ask'),
        facebook_post: mode.default('shadow'),
        ads_meta: mode.default('shadow'),
        ads_google: mode.default('shadow'),
        ads_tiktok: mode.default('shadow'),
      })
      .prefault({}),
  })
  .transform(({ 'growth.enabled': isAgentEnabled, 'growth.caps': caps, autonomy: modes }): IGrowthSettings => ({
    isAgentEnabled,
    perCampaignCapVnd: caps.per_campaign_vnd,
    perDayCapVnd: caps.per_day_vnd,
    modes,
  }));

/**
 * Reads, and never writes, the settings of the agent. Its gateway calls this module, so asking the facade of the gateway
 * would close a circle.
 */
@Injectable()
export class SequelizeGrowthSettingsReader implements IGrowthSettingsReader {
  constructor(private readonly sequelize: Sequelize) {}

  async read(transaction: ITransaction): Promise<IGrowthSettings> {
    const rows = await this.sequelize.query<{ readonly key: string; readonly value: unknown }>(
      `SELECT key, value FROM agent_gateway.agent_setting WHERE key IN ('growth.enabled', 'growth.caps', 'autonomy')`,
      { type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
    );
    return settingsSchema.parse(Object.fromEntries(rows.map(({ key, value }) => [key, value])));
  }

  async readMonthlyAdCapVnd(transaction: ITransaction): Promise<number> {
    const [row] = await this.sequelize.query<{ readonly capVnd: string | null }>(
      'SELECT monthly_ad_cap_vnd AS "capVnd" FROM analytics.growth_targets',
      { type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
    );
    return Number(row?.capVnd ?? 0);
  }
}
