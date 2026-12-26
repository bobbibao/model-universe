import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { PricingFacade } from '../../../../../../catalog/pricing/index.js';
import {
  assertPeriod,
  discountRefOf,
  type ISaleCampaign,
  planSale,
} from '../../../../domain/sales/sale-campaign.policy.js';
import {
  type ISaleCampaignRepository,
  SALE_CAMPAIGN_REPOSITORY,
} from '../../ports/sale-campaign.repository.interface.js';
import { SaleGoodsReader } from '../../services/sale-goods.reader.js';
import { type ISalePlan, StartSaleCampaignCommand } from './start-sale-campaign.command.js';

@CommandHandler(StartSaleCampaignCommand)
export class StartSaleCampaignHandler implements ICommandHandler<StartSaleCampaignCommand> {
  constructor(
    @Inject(SALE_CAMPAIGN_REPOSITORY) private readonly campaigns: ISaleCampaignRepository,
    private readonly goods: SaleGoodsReader,
    private readonly pricing: PricingFacade,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ staffUserId, requestKey: key, plan }: StartSaleCampaignCommand): Promise<ISaleCampaign> {
    return this.unitOfWork.run(async (transaction) => {
      const existing = await this.findSame(key, plan, transaction);
      if (existing) return existing;
      const now = new Date();
      assertPeriod(plan.startsAt, plan.endsAt, now);
      const { title, description, startsAt, endsAt, percent, productIds } = plan;
      const products = planSale(await this.goods.lock([...new Set(productIds)], now, transaction), percent);
      const campaign = await this.campaigns.add(
        { key, kind: 'manual', title, description, startsAt, endsAt, createdByUserId: staffUserId, products },
        transaction,
      );
      if (!campaign) return (await this.findSame(key, plan, transaction)) ?? keyTaken();
      await this.pricing.startDiscounts(
        {
          campaignRef: discountRefOf(campaign.id),
          startsAt,
          endsAt,
          items: products.map(({ id }) => ({ productId: id, percent })),
        },
        transaction,
      );
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.startSaleCampaign',
          entityType: 'sale_campaign',
          entityId: campaign.id,
          details: { title, startsAt, endsAt, products },
        },
        transaction,
      );
      return campaign;
    });
  }

  /** The campaign an earlier try of the request made. */
  private async findSame(key: string, plan: ISalePlan, transaction: ITransaction): Promise<ISaleCampaign | null> {
    const campaign = await this.campaigns.findByKey(key, transaction);
    return campaign && !isSamePlan(campaign, plan) ? keyTaken() : campaign;
  }
}

const isSamePlan = (campaign: ISaleCampaign, plan: ISalePlan): boolean => {
  const productIds = new Set(plan.productIds);
  return (
    campaign.title === plan.title &&
    campaign.description === plan.description &&
    campaign.startsAt.getTime() === plan.startsAt.getTime() &&
    campaign.endsAt.getTime() === plan.endsAt.getTime() &&
    campaign.products.length === productIds.size &&
    campaign.products.every(({ id, percent }) => percent === plan.percent && productIds.has(id))
  );
};

const keyTaken = (): never => {
  throw new ConflictError('This request key was used for another sale.', { reason: 'REQUEST_KEY_REUSED' });
};
