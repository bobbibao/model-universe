import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { businessDay } from '#common/domain/business-day.js';
import {
  ASSISTANT_ANSWER_REPOSITORY,
  type IAssistantAnswerRepository,
} from '../../ports/assistant-answer.repository.interface.js';
import {
  ASSISTANT_SPENDING_REPOSITORY,
  type IAssistantSpendingRepository,
} from '../../ports/assistant-spending.repository.interface.js';
import { GetAssistantOverviewQuery, type IAssistantOverview } from './get-assistant-overview.query.js';

const DAY_MS = 86_400_000;

@QueryHandler(GetAssistantOverviewQuery)
export class GetAssistantOverviewHandler implements IQueryHandler<GetAssistantOverviewQuery> {
  constructor(
    @Inject(ASSISTANT_ANSWER_REPOSITORY) private readonly answers: IAssistantAnswerRepository,
    @Inject(ASSISTANT_SPENDING_REPOSITORY) private readonly spending: IAssistantSpendingRepository,
  ) {}

  async execute({ days }: GetAssistantOverviewQuery): Promise<IAssistantOverview> {
    const today = businessDay(new Date());
    const [numbers, spentTodayVnd, spentThisMonthVnd] = await Promise.all([
      this.answers.countSince(new Date(Date.now() - days * DAY_MS)),
      this.spending.findSpent(today),
      this.spending.sumSince(`${today.slice(0, 7)}-01`),
    ]);
    return { days, spentTodayVnd, spentThisMonthVnd, ...numbers };
  }
}
