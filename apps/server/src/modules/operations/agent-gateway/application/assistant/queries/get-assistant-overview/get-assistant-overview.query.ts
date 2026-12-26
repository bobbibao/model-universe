import { Query } from '@nestjs/cqrs';
import type { IAssistantNumbers } from '../../ports/assistant-answer.repository.interface.js';

export interface IAssistantOverview extends IAssistantNumbers {
  readonly days: number;
  readonly spentTodayVnd: number;
  /** Since the first of the month, in Vietnam. */
  readonly spentThisMonthVnd: number;
}

/** What the shopping assistant did in the last days, and what its models cost. */
export class GetAssistantOverviewQuery extends Query<IAssistantOverview> {
  constructor(readonly days: number) {
    super();
  }
}
