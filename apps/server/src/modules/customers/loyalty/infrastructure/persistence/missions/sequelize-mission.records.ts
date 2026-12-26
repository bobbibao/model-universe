import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IMissionRecords } from '../../../application/missions/ports/mission-records.interface.js';
import type { Mission } from '../../../domain/missions/mission.policy.js';

const DONE = `
  SELECT 'share' AS mission
  UNION ALL
  SELECT 'complete_profile' FROM identity."user"
   WHERE id = :userId AND coalesce(phone, '') <> '' AND coalesce(address, '') <> ''
  UNION ALL
  SELECT 'first_order' WHERE EXISTS
    (SELECT 1 FROM orders."order" WHERE user_id = :userId AND status = 'DELIVERED')
  UNION ALL
  SELECT 'review' WHERE EXISTS
    (SELECT 1 FROM engagement.review WHERE user_id = :userId AND length(btrim(content, E' \\t\\r\\n')) >= 30)`;

/** Reads, and never writes, what identity, orders and engagement keep. Orders import this module, not the reverse. */
@Injectable()
export class SequelizeMissionRecords implements IMissionRecords {
  constructor(private readonly sequelize: Sequelize) {}

  async listDone(userId: number): Promise<ReadonlySet<Mission>> {
    const rows = await this.sequelize.query<{ readonly mission: Mission }>(DONE, {
      replacements: { userId },
      type: QueryTypes.SELECT,
    });
    return new Set(rows.map(({ mission }) => mission));
  }
}
