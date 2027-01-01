import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { refundRequestedEvent } from '#events/refunds.events.js';
import { Refund } from '../../../domain/refund.entity.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { RefundSourceRegistry } from '../../services/refund-source.registry.js';
import { type IRefundView, toRefundView } from '../../queries/refund.view.js';
import { RequestRefundCommand } from './request-refund.command.js';

/** The lock on the record makes requests for the same money wait for each other. */
@CommandHandler(RequestRefundCommand)
export class RequestRefundHandler implements ICommandHandler<RequestRefundCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly sources: RefundSourceRegistry,
  ) {}

  async execute({ request, ownerUserId }: RequestRefundCommand): Promise<IRefundView> {
    const { purpose, entityId, amountVnd, requestKey, requestedByUserId } = request;
    const source = this.sources.source(purpose);

    return this.unitOfWork.run(async (transaction) => {
      const { customerUserId, owedVnd, refusal } = await source.lock(entityId, transaction);
      if (ownerUserId !== undefined && customerUserId !== ownerUserId)
        throw new NotFoundError('The requested record was not found.');
      const known = await this.refunds.findByRequestKey(requestKey, transaction);
      if (known) {
        known.assertSameRequest(request);
        return toRefundView(known);
      }
      if (refusal) throw refusal;

      const availableVnd = owedVnd - (await this.refunds.pendingVnd(purpose, entityId, transaction));
      const refundId = await this.refunds.nextId(transaction);
      const refund = Refund.request(refundId, request, availableVnd, new Date());
      await this.refunds.add(refund, transaction);
      const isByCustomer = requestedByUserId === customerUserId;
      const requested = refundRequestedEvent.of({ refundId, purpose, entityId, amountVnd, isByCustomer });
      await this.events.publish([requested], { transaction });
      return toRefundView(refund);
    });
  }
}
