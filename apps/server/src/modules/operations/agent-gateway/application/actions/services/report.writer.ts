import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { MarketFacade } from '../../../../../growth/market/index.js';
import { MarketingFacade } from '../../../../../growth/marketing/index.js';
import { NOTICES_PER_DAY, NotificationsFacade } from '../../../../notifications/index.js';
import type { AgentReport } from '../agent-order.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../settings/ports/agent-settings.repository.interface.js';

/** Data the agent brings. Answers with one line for its record. */
@Injectable()
export class ReportWriter {
  constructor(
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    private readonly notifications: NotificationsFacade,
    private readonly market: MarketFacade,
    private readonly marketing: MarketingFacade,
  ) {}

  async write(report: Exclude<AgentReport, { kind: 'metrics' }>, transaction: ITransaction): Promise<string> {
    if (report.kind === 'market') return this.market.recordObservations(report.report, transaction);
    if (report.kind === 'notice') {
      const outcome = await this.notifications.noticeAdmins(report.notice, transaction);
      if (outcome === 'repeated') return 'already sent today';
      if (outcome === 'over_limit') return `not sent: ${NOTICES_PER_DAY} notifications today already`;
      return `kept for the admins: ${report.notice.subject}`;
    }
    const { verdict, threadId, capability } = report.outcome;
    const isToBeAskedAgain = await this.marketing.recordOutcome(report.outcome, transaction);
    const demoted = isToBeAskedAgain
      ? await this.settings.demote([capability], '2 kết quả âm liên tiếp', transaction)
      : [];
    const detail = `outcome ${verdict} for ${threadId} (${capability})`;
    return demoted.length ? `${detail}; demoted to ask: ${demoted.join(', ')}` : detail;
  }
}
