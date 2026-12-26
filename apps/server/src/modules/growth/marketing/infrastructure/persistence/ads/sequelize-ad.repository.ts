import { Injectable } from '@nestjs/common';
import { Op, type WhereOptions } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IAdDay } from '../../../application/ads/ports/ad-platform.interface.js';
import type { IAdRepository } from '../../../application/ads/ports/ad.repository.interface.js';
import { Ad } from '../../../domain/ads/ad.entity.js';
import type { AdPlatformName } from '../../../domain/shared/capability.js';
import { AdCampaignModel } from './ad-campaign.model.js';
import { readCreative, writeCreative } from './ad-creative.schema.js';
import { AdMetricDailyModel } from './ad-metric-daily.model.js';

const OPEN = { [Op.notIn]: ['ended', 'reverted'] };

const toRow = ({ props: { ids, creative, ...columns } }: Ad) => ({
  ...columns,
  creative: writeCreative(creative, columns.platform === 'tiktok'),
  externalId: ids?.externalId ?? null,
  platformData: ids?.platformData ?? {},
});

const toAd = (row: AdCampaignModel): Ad => {
  const createdAt = row.createdAt as Date;
  return Ad.restore({
    ref: row.ref,
    campaignRef: row.campaignRef,
    platform: row.platform,
    status: row.status,
    objective: row.objective,
    dailyBudgetVnd: row.dailyBudgetVnd,
    totalBudgetVnd: row.totalBudgetVnd,
    startsAt: row.startsAt ?? createdAt,
    // An ad without an end is one nobody may start any more.
    endsAt: row.endsAt ?? createdAt,
    activatedAt: row.activatedAt,
    linkPath: row.linkPath,
    creative: readCreative(row.creative),
    ids: row.externalId === null ? null : { externalId: row.externalId, platformData: row.platformData },
    isStopPending: row.isStopPending,
    agentActionId: row.agentActionId,
  });
};

@Injectable()
export class SequelizeAdRepository implements IAdRepository {
  async add(ad: Ad, transaction: ITransaction): Promise<void> {
    await AdCampaignModel.create(toRow(ad), { transaction: toSequelizeTransaction(transaction) });
  }

  async lock(ref: string, transaction: ITransaction): Promise<Ad | null> {
    const [ad] = await this.lockAll({ ref }, transaction);
    return ad ?? null;
  }

  async save(ad: Ad, transaction: ITransaction): Promise<void> {
    await AdCampaignModel.update(toRow(ad), {
      where: { ref: ad.props.ref },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async remove(ref: string, transaction: ITransaction): Promise<void> {
    await AdCampaignModel.destroy({ where: { ref }, transaction: toSequelizeTransaction(transaction) });
  }

  async find(ref: string): Promise<Ad | null> {
    const row = await AdCampaignModel.findOne({ where: { ref } });
    return row && toAd(row);
  }

  async platformsOf(refs: readonly string[], transaction: ITransaction): Promise<ReadonlyMap<string, AdPlatformName>> {
    const rows = await AdCampaignModel.findAll({
      attributes: ['ref', 'platform'],
      where: { ref: [...refs] },
      transaction: toSequelizeTransaction(transaction),
    });
    return new Map(rows.map(({ ref, platform }) => [ref, platform]));
  }

  lockActive({ isOfAgentOnly }: { readonly isOfAgentOnly: boolean }, transaction: ITransaction): Promise<Ad[]> {
    return this.lockAll({ status: 'active', ...(isOfAgentOnly && { agentActionId: { [Op.ne]: null } }) }, transaction);
  }

  lockOpenOfCampaign(campaignRef: string, transaction: ITransaction): Promise<Ad[]> {
    return this.lockAll({ campaignRef, status: OPEN }, transaction);
  }

  listPendingStops(): Promise<Ad[]> {
    return this.list({ isStopPending: true });
  }

  listCreatingSince(before: Date): Promise<Ad[]> {
    return this.list({ status: 'creating', createdAt: { [Op.lt]: before } });
  }

  listDelivered(endedAfter: Date): Promise<Ad[]> {
    return this.list({
      activatedAt: { [Op.ne]: null },
      externalId: { [Op.ne]: null },
      status: { [Op.ne]: 'reverted' },
      endsAt: { [Op.or]: [{ [Op.is]: null }, { [Op.gt]: endedAfter }] },
    });
  }

  async saveDay({ props }: Ad, { date, ...totals }: IAdDay, transaction: ITransaction): Promise<number> {
    const inTransaction = { transaction: toSequelizeTransaction(transaction) };
    const [row, isNew] = await AdMetricDailyModel.findOrCreate({
      where: { adRef: props.ref, date },
      defaults: { ...totals, adRef: props.ref, date, platform: props.platform },
      ...inTransaction,
    });
    if (isNew) return totals.spendVnd;
    const knownVnd = row.spendVnd;
    await row.update(totals, inTransaction);
    return totals.spendVnd - knownVnd;
  }

  private async list(where: WhereOptions): Promise<Ad[]> {
    return (await AdCampaignModel.findAll({ where, order: [['id', 'ASC']] })).map(toAd);
  }

  private async lockAll(where: WhereOptions, transaction: ITransaction): Promise<Ad[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const rows = await AdCampaignModel.findAll({
      where,
      order: [['id', 'ASC']],
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return rows.map(toAd);
  }
}
