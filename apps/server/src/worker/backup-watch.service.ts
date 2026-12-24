import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { type IIncident, type IIncidentLog, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import type { Env } from '#platform/config/env.schema.js';

/** One night, and time for a few more tries. */
const LONGEST_GAP_HOURS = 26;
const PROBLEM: IIncident = {
  source: 'worker',
  where: 'backup',
  code: 'backup_missing',
  message: `Hơn ${LONGEST_GAP_HOURS} giờ chưa có bản sao lưu dữ liệu nào hoàn tất.`,
};

/** Tells the owner when the nightly backups stop. The backup itself says when it is done, so no process can read them. */
@Injectable()
export class BackupWatchService {
  private readonly hasBackups: boolean;

  constructor(
    config: ConfigService<Env, true>,
    private readonly sequelize: Sequelize,
    @Inject(INCIDENT_LOG) private readonly incidents: IIncidentLog,
  ) {
    this.hasBackups = config.get('HAS_BACKUPS', { infer: true });
  }

  async check(): Promise<void> {
    if (!this.hasBackups) return;
    const [last] = await this.sequelize.query<{ name: string; isRecent: boolean }>(
      `SELECT name, finished_at > now() - make_interval(hours => :hours) AS "isRecent"
         FROM platform.backup_run ORDER BY finished_at DESC LIMIT 1`,
      { replacements: { hours: LONGEST_GAP_HOURS }, type: QueryTypes.SELECT },
    );
    if (last?.isRecent) await this.incidents.settle(PROBLEM);
    else await this.incidents.raise({ ...PROBLEM, detail: last ? `Bản cuối: ${last.name}` : 'Chưa có bản nào.' });
  }
}
