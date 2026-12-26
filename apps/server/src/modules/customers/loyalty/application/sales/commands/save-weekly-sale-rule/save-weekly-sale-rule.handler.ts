import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import type { IWeeklySaleRule } from '../../../../domain/sales/sale-campaign.policy.js';
import {
  type ISaleCampaignRepository,
  SALE_CAMPAIGN_REPOSITORY,
} from '../../ports/sale-campaign.repository.interface.js';
import { SaveWeeklySaleRuleCommand } from './save-weekly-sale-rule.command.js';

@CommandHandler(SaveWeeklySaleRuleCommand)
export class SaveWeeklySaleRuleHandler implements ICommandHandler<SaveWeeklySaleRuleCommand> {
  constructor(
    @Inject(SALE_CAMPAIGN_REPOSITORY) private readonly campaigns: ISaleCampaignRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ staffUserId, rule }: SaveWeeklySaleRuleCommand): Promise<IWeeklySaleRule> {
    const before = await this.campaigns.findWeeklyRule();
    return this.unitOfWork.run(async (transaction) => {
      const entityId = await this.campaigns.saveWeeklyRule(rule, staffUserId, transaction);
      await this.auditLog.record(
        {
          actorUserId: staffUserId,
          action: 'loyalty.saveWeeklySaleRule',
          entityType: 'sale_campaign',
          entityId,
          details: { before: before?.rule ?? null, after: rule },
        },
        transaction,
      );
      return rule;
    });
  }
}
