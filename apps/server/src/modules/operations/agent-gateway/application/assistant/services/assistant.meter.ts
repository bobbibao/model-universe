import { Inject, Injectable, Logger } from '@nestjs/common';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { businessDay } from '#common/domain/business-day.js';
import { NotificationsFacade } from '../../../../notifications/index.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../settings/ports/agent-settings.repository.interface.js';
import {
  ASSISTANT_SPENDING_REPOSITORY,
  type IAssistantSpendingRepository,
} from '../ports/assistant-spending.repository.interface.js';

/**
 * What the admin allows the customer assistant, and what it cost today. At the daily limit the agent answers with the
 * small model only; answers under way can go a little over it.
 */
@Injectable()
export class AssistantMeter {
  private readonly logger = new Logger(AssistantMeter.name);

  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    @Inject(ASSISTANT_SPENDING_REPOSITORY) private readonly spending: IAssistantSpendingRepository,
    private readonly notifications: NotificationsFacade,
  ) {}

  /** The names are those of the agent (`apps/agent-service`, domain/customer/settings.py). */
  async settingsForAgent() {
    const [{ values }, spentTodayVnd] = await Promise.all([
      this.settings.readAll(),
      this.spending.findSpent(businessDay(new Date())),
    ]);
    const memory = values['assistant.memory'];
    return {
      memory: { enabled: memory.enabled, retentionDays: memory.retention_days, categories: memory.categories },
      reflexesEnabled: values['assistant.reflexes'],
      dailyBudgetVnd: values['assistant.budget'].daily_vnd,
      spentTodayVnd,
    };
  }

  /** The admins hear of the answer that reaches the limit. A cost that cannot be saved never costs the customer an answer. */
  async charge(costVnd: number): Promise<void> {
    if (costVnd === 0) return;
    const day = businessDay(new Date());
    try {
      await this.unitOfWork.run(async (transaction) => {
        const { values } = await this.settings.readAll(transaction);
        const spentVnd = await this.spending.add(day, costVnd, transaction);
        const limitVnd = values['assistant.budget'].daily_vnd;
        if (limitVnd === null || spentVnd < limitVnd || spentVnd - costVnd >= limitVnd) return;
        await this.notifications.noticeAdmins(
          {
            subject: 'Trợ lý khách hàng đã dùng hết ngân sách hôm nay',
            message:
              `Đã dùng ${spentVnd.toLocaleString('vi-VN')} VND, giới hạn ${limitVnd.toLocaleString('vi-VN')} VND.\n` +
              'Đến hết hôm nay, trợ lý chỉ trả lời bằng mô hình nhỏ.',
            severity: 'warning',
            dedupeKey: `assistant-budget:${day}`,
          },
          transaction,
        );
      });
    } catch (error) {
      this.logger.error(error);
    }
  }
}
