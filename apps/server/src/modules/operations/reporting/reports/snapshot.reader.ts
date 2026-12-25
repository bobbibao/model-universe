import { Injectable } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPeriod } from '#common/domain/period.js';

export type Range = Pick<IPeriod, 'startsAt' | 'endsAt'>;
export type Read = <T extends object>(query: string, range?: Range) => Promise<T[]>;

/** Lets a report ask many questions about one moment of the shop. It can only read. */
@Injectable()
export class SnapshotReader {
  constructor(private readonly sequelize: Sequelize) {}

  run<T>({ startsAt, endsAt }: Range, report: (read: Read) => Promise<T>): Promise<T> {
    const isolationLevel = Transaction.ISOLATION_LEVELS.REPEATABLE_READ;
    return this.sequelize.transaction({ isolationLevel, readOnly: true }, (transaction) =>
      report((query, range) =>
        this.sequelize.query(query, {
          replacements: { startsAt, endsAt, ...range },
          type: QueryTypes.SELECT,
          transaction,
        }),
      ),
    );
  }
}
