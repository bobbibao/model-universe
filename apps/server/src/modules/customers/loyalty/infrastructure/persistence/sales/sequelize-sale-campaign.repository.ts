import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ISaleCampaignRepository,
  ISavedWeeklyRule,
} from '../../../application/sales/ports/sale-campaign.repository.interface.js';
import type { INewSaleCampaign, ISaleCampaign, IWeeklySaleRule } from '../../../domain/sales/sale-campaign.policy.js';
import { SaleCampaignModel } from './sale-campaign.model.js';

const RULE_KEY = 'weekly-rule';
const CAMPAIGNS = { kind: ['manual', 'weekly'] };

const toCampaign = (row: SaleCampaignModel): ISaleCampaign => ({
  id: row.id as number,
  key: row.key,
  kind: row.kind === 'weekly' ? 'weekly' : 'manual',
  title: row.title,
  description: row.description ?? '',
  startsAt: row.startsAt,
  endsAt: row.endsAt ?? row.startsAt,
  revokedAt: row.revokedAt,
  createdByUserId: row.createdByUserId,
  createdAt: row.createdAt as Date,
  products: 'products' in row.settings ? (row.settings.products ?? []) : [],
});

@Injectable()
export class SequelizeSaleCampaignRepository implements ISaleCampaignRepository {
  async listLatest(limit: number): Promise<ISaleCampaign[]> {
    const rows = await SaleCampaignModel.findAll({
      where: CAMPAIGNS,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
    });
    return rows.map(toCampaign);
  }

  async listRunning(now: Date): Promise<ISaleCampaign[]> {
    const rows = await SaleCampaignModel.findAll({
      where: { ...CAMPAIGNS, revokedAt: null, startsAt: { [Op.lte]: now }, endsAt: { [Op.gt]: now } },
      order: [
        ['startsAt', 'DESC'],
        ['id', 'DESC'],
      ],
    });
    return rows.map(toCampaign);
  }

  async find(id: number): Promise<ISaleCampaign | null> {
    const row = await SaleCampaignModel.findOne({ where: { ...CAMPAIGNS, id } });
    return row && toCampaign(row);
  }

  async findByKey(key: string, transaction?: ITransaction): Promise<ISaleCampaign | null> {
    const row = await SaleCampaignModel.findOne({
      where: { ...CAMPAIGNS, key },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toCampaign(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<ISaleCampaign | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await SaleCampaignModel.findOne({
      where: { ...CAMPAIGNS, id },
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toCampaign(row);
  }

  async add({ products, ...campaign }: INewSaleCampaign, transaction: ITransaction): Promise<ISaleCampaign | null> {
    const [row] = await SaleCampaignModel.bulkCreate([{ ...campaign, settings: { products } }], {
      ignoreDuplicates: true,
      returning: true,
      transaction: toSequelizeTransaction(transaction),
    });
    // Without an id the key was taken: PostgreSQL wrote nothing.
    return row?.id ? toCampaign(row) : null;
  }

  async revoke(id: number, now: Date, transaction: ITransaction): Promise<void> {
    await SaleCampaignModel.update(
      { revokedAt: now },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async findWeeklyRule(): Promise<ISavedWeeklyRule | null> {
    const row = await SaleCampaignModel.findOne({ where: { key: RULE_KEY } });
    return row && { rule: row.settings as IWeeklySaleRule, createdByUserId: row.createdByUserId };
  }

  async saveWeeklyRule(rule: IWeeklySaleRule, staffUserId: number, transaction: ITransaction): Promise<number> {
    const [row] = await SaleCampaignModel.bulkCreate(
      [
        {
          key: RULE_KEY,
          kind: 'weekly_rule',
          title: 'Weekly inventory sale rule',
          startsAt: new Date(),
          settings: rule,
          createdByUserId: staffUserId,
        },
      ],
      {
        conflictAttributes: ['key'],
        updateOnDuplicate: ['settings', 'updatedAt'],
        returning: true,
        transaction: toSequelizeTransaction(transaction),
      },
    );
    return row?.id as number;
  }
}
