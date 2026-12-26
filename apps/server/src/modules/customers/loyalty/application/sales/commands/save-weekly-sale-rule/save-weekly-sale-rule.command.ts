import { Command } from '@nestjs/cqrs';
import type { IWeeklySaleRule } from '../../../../domain/sales/sale-campaign.policy.js';

export class SaveWeeklySaleRuleCommand extends Command<IWeeklySaleRule> {
  constructor(
    readonly staffUserId: number,
    readonly rule: IWeeklySaleRule,
  ) {
    super();
  }
}
