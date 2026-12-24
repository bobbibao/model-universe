import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IOutcomeRepository } from '../../application/ports/outcome.repository.interface.js';
import type { GrowthCapability } from '../../domain/capability.js';
import type { IMeasuredOutcome, OutcomeVerdict } from '../../domain/outcome.js';
import { MarketingOutcomeModel } from './marketing-outcome.model.js';

@Injectable()
export class SequelizeOutcomeRepository implements IOutcomeRepository {
  async add(outcome: IMeasuredOutcome, transaction: ITransaction): Promise<void> {
    await MarketingOutcomeModel.create({ ...outcome }, { transaction: toSequelizeTransaction(transaction) });
  }

  async latestVerdicts(
    capability: GrowthCapability,
    limit: number,
    transaction: ITransaction,
  ): Promise<OutcomeVerdict[]> {
    const rows = await MarketingOutcomeModel.findAll({
      where: { capability },
      order: [
        ['measuredAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map(({ verdict }) => verdict);
  }
}
