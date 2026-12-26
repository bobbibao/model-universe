import { Command } from '@nestjs/cqrs';
import type { IWeeklySaleRule } from '../../../../domain/sale-campaign.policy.js';

export class SaveWeeklySaleRuleCommand extends Command<IWeeklySaleRule> {
  constructor(
    readonly staffUserId: number,
    readonly rule: IWeeklySaleRule,
  ) {
    super();
  }
}
