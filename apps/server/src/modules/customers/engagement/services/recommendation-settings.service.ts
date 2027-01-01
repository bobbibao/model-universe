import { DEFAULT_RECOMMENDATION_SETTINGS } from '@mu/domain';
import { Inject, Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { z } from 'zod';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { type RecommendationSettings, recommendationSettingsSchema } from '../dto/recommendation-settings.dto.js';

const KEY = 'recommendation.config.v1';

/** As the shop kept it before: `enabled`, and a few settings nothing reads. */
const storedSchema = z
  .looseObject({ enabled: z.boolean().optional() })
  .transform(({ enabled, ...settings }) => ({
    ...DEFAULT_RECOMMENDATION_SETTINGS,
    ...(enabled !== undefined && { isEnabled: enabled }),
    ...settings,
  }))
  .pipe(recommendationSettingsSchema)
  .catch(DEFAULT_RECOMMENDATION_SETTINGS);

@Injectable()
export class RecommendationSettingsService {
  constructor(
    private readonly sequelize: Sequelize,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  async get(): Promise<RecommendationSettings> {
    const [row] = await this.sequelize.query<{ readonly value: unknown }>(
      'SELECT config_value::jsonb AS value FROM settings.config WHERE config_key = :key',
      { replacements: { key: KEY }, type: QueryTypes.SELECT },
    );
    return storedSchema.parse(row?.value ?? {});
  }

  save(settings: RecommendationSettings, actorUserId: number): Promise<RecommendationSettings> {
    return this.unitOfWork.run(async (transaction) => {
      const [row] = await this.sequelize.query<{ readonly id: number }>(
        `INSERT INTO settings.config (config_key, config_value, created_at, updated_at)
         VALUES (:key, :value, now(), now())
         ON CONFLICT (config_key) DO UPDATE SET config_value = excluded.config_value, updated_at = now()
         RETURNING id`,
        {
          replacements: { key: KEY, value: JSON.stringify(settings) },
          type: QueryTypes.SELECT,
          transaction: toSequelizeTransaction(transaction),
        },
      );
      if (!row) throw new Error('The settings could not be saved.');
      const entry = { actorUserId, action: 'engagement.saveRecommendationSettings', entityType: 'setting' };
      await this.auditLog.record({ ...entry, entityId: row.id, details: settings }, transaction);
      return settings;
    });
  }
}
