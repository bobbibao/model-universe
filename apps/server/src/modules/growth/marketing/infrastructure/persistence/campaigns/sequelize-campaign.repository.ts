import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ICampaignRepository } from '../../../application/campaigns/ports/campaign.repository.interface.js';
import type { CampaignStatus, IMarketingCampaign } from '../../../domain/campaigns/marketing-campaign.js';
import { MarketingCampaignModel } from './marketing-campaign.model.js';

const toCampaign = (row: MarketingCampaignModel): IMarketingCampaign => {
  const createdAt = row.createdAt as Date;
  return {
    ref: row.ref,
    name: row.name,
    kind: row.kind,
    channels: row.channels,
    objective: row.objective,
    status: row.status,
    startsAt: row.startsAt ?? createdAt,
    endsAt: row.endsAt ?? createdAt,
    budgetVnd: row.budgetVnd,
    threadId: row.threadId,
    agentActionId: row.agentActionId,
  };
};

@Injectable()
export class SequelizeCampaignRepository implements ICampaignRepository {
  async add(campaign: IMarketingCampaign, transaction: ITransaction): Promise<void> {
    await MarketingCampaignModel.create(
      { ...campaign, utmCampaign: campaign.ref },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  async listRefs(transaction: ITransaction): Promise<ReadonlySet<string>> {
    const rows = await MarketingCampaignModel.findAll({
      attributes: ['ref'],
      transaction: toSequelizeTransaction(transaction),
    });
    return new Set(rows.map(({ ref }) => ref));
  }

  async lock(ref: string, transaction: ITransaction): Promise<IMarketingCampaign | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await MarketingCampaignModel.findOne({
      where: { ref },
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toCampaign(row);
  }

  async setStatus(ref: string, status: CampaignStatus, transaction: ITransaction): Promise<void> {
    await MarketingCampaignModel.update(
      { status },
      { where: { ref }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async remove(ref: string, transaction: ITransaction): Promise<void> {
    await MarketingCampaignModel.destroy({ where: { ref }, transaction: toSequelizeTransaction(transaction) });
  }
}
