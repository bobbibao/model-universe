import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { returnRequestedEvent } from '#events/returns.events.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { assertGoodsLeft, assertReportable } from '../../../domain/return.policy.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { type IReturnEvidenceStore, RETURN_EVIDENCE_STORE } from '../../ports/return-evidence.store.interface.js';
import { RequestReturnCommand } from './request-return.command.js';

/** The lock on the order keeps two requests from claiming the same goods. */
@CommandHandler(RequestReturnCommand)
export class RequestReturnHandler implements ICommandHandler<RequestReturnCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(RETURN_EVIDENCE_STORE) private readonly evidence: IReturnEvidenceStore,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly orders: OrdersFacade,
  ) {}

  execute({ customerUserId, wish }: RequestReturnCommand): Promise<number> {
    const { orderId, lines, note, evidenceIds } = wish;
    return this.unitOfWork.run(async (transaction) => {
      const order = (await this.orders.lock([orderId], transaction)).get(orderId);
      if (order?.customerUserId !== customerUserId) throw new NotFoundError('The order was not found.');
      assertReportable(order, new Date());
      assertGoodsLeft(order, await this.returns.requestedQuantities(orderId, transaction), lines);
      const returnId = await this.returns.add({ orderId, customerUserId, customerNote: note, lines }, transaction);
      const files = await this.evidence.attach(evidenceIds, returnId, customerUserId, transaction);
      if (!files.some(({ mimeType }) => mimeType.startsWith('video/')))
        throw new InvalidRequestError('Add a video of opening the parcel that shows the problem.', {
          reason: 'RETURN_VIDEO_REQUIRED',
        });
      const items = lines.map(({ orderItemId, quantity, reason }) => ({
        productName: order.lines.find(({ id }) => id === orderItemId)?.productName ?? '',
        quantity,
        reason,
      }));
      const requested = returnRequestedEvent.of({ returnId, orderId, customerUserId, items });
      await this.events.publish([requested], { transaction });
      return returnId;
    });
  }
}
