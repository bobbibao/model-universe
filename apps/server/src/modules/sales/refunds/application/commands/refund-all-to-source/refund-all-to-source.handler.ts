import { Inject, Logger } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DomainError } from '#common/domain/domain.error.js';
import type { SourceRefundPurpose } from '../../../domain/refund.entity.js';
import { type IPayoutGateway, PAYOUT_GATEWAY } from '../../ports/payout-gateway.interface.js';
import { type IRefundOptions, REFUND_OPTIONS } from '../../ports/refund-options.interface.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { AutomaticPayoutSender } from '../../services/automatic-payout.sender.js';
import { RefundSourceRegistry } from '../../services/refund-source.registry.js';
import { RefundToSourceCommand } from '../refund-to-source/refund-to-source.command.js';
import { RefundAllToSourceCommand } from './refund-all-to-source.command.js';

const PURPOSES: readonly SourceRefundPurpose[] = ['purchase_refund', 'hold_refund'];
const BATCH_SIZE = 25;
const HOUR_MS = 3_600_000;
/** An older record is a decision for a person. */
const MAX_AGE_MS = 60 * 24 * HOUR_MS;

@CommandHandler(RefundAllToSourceCommand)
export class RefundAllToSourceHandler implements ICommandHandler<RefundAllToSourceCommand> {
  private readonly logger = new Logger(RefundAllToSourceHandler.name);
  /** When to look again at records that cannot be refunded now, so that they do not fill every batch. */
  private readonly retryAt = new Map<string, number>();

  constructor(
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(PAYOUT_GATEWAY) private readonly gateway: IPayoutGateway,
    @Inject(REFUND_OPTIONS) private readonly options: IRefundOptions,
    private readonly sources: RefundSourceRegistry,
    private readonly sender: AutomaticPayoutSender,
    private readonly commandBus: CommandBus,
  ) {}

  async execute(): Promise<void> {
    await this.finishEarlierRuns();
    const now = Date.now();
    for (const [key, at] of this.retryAt) if (at <= now) this.retryAt.delete(key);
    for (const purpose of this.sources.among(PURPOSES)) {
      const ended = await this.sources.source(purpose).listRefundable(new Date(now - MAX_AGE_MS));
      const waiting = (await this.refunds.withoutRefund(purpose, ended)).filter(
        (id) => !this.retryAt.has(`${purpose}:${id}`),
      );
      for (const entityId of waiting.slice(0, BATCH_SIZE)) await this.refund(purpose, entityId);
    }
  }

  /** Approved by the policy, but the process stopped before payOS was asked; or the owner turned the switch off since. */
  private async finishEarlierRuns(): Promise<void> {
    if (this.options.isAutomatic && !this.gateway.isEnabled) return;
    for (const refund of await this.refunds.listUnsentAutomatic(BATCH_SIZE))
      try {
        if (this.options.isAutomatic) await this.sender.send(refund);
        else await this.sender.returnToReview(refund.props.id, 'Automatic refunds are off (REFUND_TO_SOURCE_AUTO).');
      } catch (error) {
        // The ones behind it must not wait for it.
        this.logger.error({ err: error, refundId: refund.props.id }, 'Approved refund not handled');
      }
  }

  private async refund(purpose: SourceRefundPurpose, entityId: number): Promise<void> {
    try {
      await this.commandBus.execute(new RefundToSourceCommand(purpose, entityId, null));
    } catch (error) {
      this.retryAt.set(`${purpose}:${entityId}`, Date.now() + HOUR_MS);
      // A refusal by the rules is left for the finance desk; anything else is a fault.
      if (!(error instanceof DomainError))
        this.logger.error({ err: error, purpose, entityId }, 'Refund to the paying account failed');
    }
  }
}
