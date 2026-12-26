import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { MarketingFacade } from '../../../../../../growth/marketing/index.js';
import type { AgentOrder, IAgentOutcome } from '../../agent-order.js';
import type { IAgentAnswer, IAgentRequest } from '../../../../domain/actions/agent-request.js';
import {
  GRANT_VERIFIER,
  type GrantCheck,
  type IGrantVerifier,
} from '../../../approvals/ports/grant.verifier.interface.js';
import { ActionRecorder } from '../../services/action.recorder.js';
import { grantOf } from '../../../approvals/services/checked-grant.js';
import { MarketingWriter } from '../../services/marketing.writer.js';
import { PromotionWriter } from '../../services/promotion.writer.js';
import { ReportWriter } from '../../services/report.writer.js';
import { ShopWriter } from '../../services/shop.writer.js';
import { ApplyAgentRequestCommand } from './apply-agent-request.command.js';

type OrderOf<TTarget extends AgentOrder['target']> = Extract<AgentOrder, { readonly target: TTarget }>;
type Work = Parameters<ActionRecorder['record']>[1];

const ingested = (detail: string): IAgentOutcome => ({
  detail,
  undo: null,
  writeClass: 'ingestion',
  approval: 'ingestion',
  capabilities: [],
  grant: null,
});

@CommandHandler(ApplyAgentRequestCommand)
export class ApplyAgentRequestHandler implements ICommandHandler<ApplyAgentRequestCommand> {
  constructor(
    @Inject(GRANT_VERIFIER) private readonly grants: IGrantVerifier,
    private readonly recorder: ActionRecorder,
    private readonly promotions: PromotionWriter,
    private readonly shop: ShopWriter,
    private readonly reports: ReportWriter,
    private readonly marketingWriter: MarketingWriter,
    private readonly marketing: MarketingFacade,
  ) {}

  execute({ request, order, grantToken, isDryRun }: ApplyAgentRequestCommand): Promise<IAgentAnswer> {
    const apply = () => this.apply(request, order, grantToken, isDryRun);
    return isDryRun ? apply() : this.recorder.once(request, apply);
  }

  private async apply(
    request: IAgentRequest,
    order: AgentOrder,
    grantToken: string | null,
    isDryRun: boolean,
  ): Promise<IAgentAnswer> {
    if (order.target === 'reports') return this.report(request, order, isDryRun);
    const check = await this.check(request, grantToken);
    if (order.target === 'marketing') return this.marketingWriter.write(request, order.write, check, isDryRun);

    // Protective: always allowed, whatever is wrong with a grant it came with.
    const isProtective = order.write.kind === 'end_promotions';
    const grant = isProtective && check !== null && 'problem' in check ? null : grantOf(check);
    const work: Work = (transaction, id, now) =>
      order.target === 'promotions'
        ? this.promotions.write(order.write, grant, id, transaction, now)
        : this.shop.write(order.write, grant, id, transaction, now);
    return isDryRun ? this.recorder.preview(request, work) : this.recorder.record(request, work);
  }

  private async check(request: IAgentRequest, token: string | null): Promise<GrantCheck | null> {
    if (token === null) return null;
    const { endpoint, idempotencyKey, requestHash, context } = request;
    return this.grants.verify(token, { endpoint, idempotencyKey, requestHash, actionId: context.actionId });
  }

  private async report(
    request: IAgentRequest,
    { report }: OrderOf<'reports'>,
    isDryRun: boolean,
  ): Promise<IAgentAnswer> {
    if (report.kind !== 'metrics') {
      const work: Work = async (transaction) => ingested(await this.reports.write(report, transaction));
      return isDryRun ? this.recorder.preview(request, work) : this.recorder.record(request, work);
    }
    const { lookbackDays } = report;
    if (isDryRun) return { ref: 'dry-run', detail: `dry run: would sync the metrics of ${lookbackDays} day(s)` };
    // It asks the platforms, so it runs before the record: reading the same days twice changes nothing.
    const synced = await this.marketing.syncMetrics(lookbackDays);
    return this.recorder.record(request, () => Promise.resolve(ingested(JSON.stringify(synced))));
  }
}
