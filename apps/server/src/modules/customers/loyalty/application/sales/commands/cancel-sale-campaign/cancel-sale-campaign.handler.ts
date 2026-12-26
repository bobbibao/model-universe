import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { PricingFacade } from '../../../../../../catalog/pricing/index.js';
import { discountRefOf, type ISaleCampaign } from '../../../../domain/sales/sale-campaign.policy.js';
import {
  type ISaleCampaignRepository,
  SALE_CAMPAIGN_REPOSITORY,
} from '../../ports/sale-campaign.repository.interface.js';
import { CancelSaleCampaignCommand } from './cancel-sale-campaign.command.js';

@CommandHandler(CancelSaleCampaignCommand)
export class CancelSaleCampaignHandler implements ICommandHandler<CancelSaleCampaignCommand> {
  constructor(
    @Inject(SALE_CAMPAIGN_REPOSITORY) private readonly campaigns: ISaleCampaignRepository,
    private readonly pricing: PricingFacade,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ campaignId, staffUserId }: CancelSaleCampaignCommand): Promise<ISaleCampaign> {
    return this.unitOfWork.run(async (transaction) => {
      const campaign = await this.campaigns.lock(campaignId, transaction);
      if (!campaign) throw new NotFoundError('The sale was not found.');
      if (campaign.revokedAt) return campaign;
      const revokedAt = new Date();
      await this.campaigns.revoke(campaignId, revokedAt, transaction);
      await this.pricing.endDiscounts(discountRefOf(campaignId), transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.cancelSaleCampaign',
          entityType: 'sale_campaign',
          entityId: campaignId,
          details: { title: campaign.title },
        },
        transaction,
      );
      return { ...campaign, revokedAt };
    });
  }
}
