import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { Env } from '#platform/config/env.schema.js';
import { type IProblem, ProblemsService } from './problems.service.js';

/** One night, and time for a few more tries. */
const LONGEST_GAP_HOURS = 26;
const PROBLEM: IProblem = {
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
    private readonly problems: ProblemsService,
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
    if (last?.isRecent) await this.problems.settle(PROBLEM);
    else await this.problems.raise(PROBLEM, last ? `Bản cuối: ${last.name}` : 'Chưa có bản nào.');
  }
}
