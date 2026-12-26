import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IOutcomeCount,
  IOutcomeRepository,
} from '../../../application/campaigns/ports/outcome.repository.interface.js';
import type { AgentCapability } from '../../../domain/shared/capability.js';
import type { IMeasuredOutcome, OutcomeVerdict } from '../../../domain/campaigns/outcome.js';
import { MarketingOutcomeModel } from './marketing-outcome.model.js';

@Injectable()
export class SequelizeOutcomeRepository implements IOutcomeRepository {
  async add(outcome: IMeasuredOutcome, transaction: ITransaction): Promise<void> {
    await MarketingOutcomeModel.create({ ...outcome }, { transaction: toSequelizeTransaction(transaction) });
  }

  async latestVerdicts(
    capability: AgentCapability,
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

  async count(capability: AgentCapability, since: Date, transaction: ITransaction): Promise<IOutcomeCount> {
    const rows = await MarketingOutcomeModel.findAll({
      attributes: ['verdict'],
      where: { capability, measuredAt: { [Op.gt]: since } },
      transaction: toSequelizeTransaction(transaction),
    });
    return { outcomes: rows.length, nonNegative: rows.filter(({ verdict }) => verdict !== 'negative').length };
  }
}
