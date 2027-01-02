import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { complaintConfirmedEvent } from '#events/returns.events.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { assertGoodsLeft, assertReportable } from '../../../domain/return.policy.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { type IReturnEvidenceStore, RETURN_EVIDENCE_STORE } from '../../ports/return-evidence.store.interface.js';
import { returnNotFound } from '../../services/return.changer.js';
import { OpenComplaintCommand } from './open-complaint.command.js';

@CommandHandler(OpenComplaintCommand)
export class OpenComplaintHandler implements ICommandHandler<OpenComplaintCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(RETURN_EVIDENCE_STORE) private readonly evidence: IReturnEvidenceStore,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly orders: OrdersFacade,
  ) {}

  execute({ adminUserId, complaint }: OpenComplaintCommand): Promise<number> {
    const { orderId, lines, note, evidenceIds } = complaint;
    return this.unitOfWork.run(async (transaction) => {
      const now = new Date();
      const order = (await this.orders.lock([orderId], transaction)).get(orderId);
      if (!order) throw new NotFoundError('The order was not found.');
      const { customerUserId } = order;
      if (customerUserId === null)
        throw new ConflictError('The order belongs to no account, so nobody could answer an offer.', {
          reason: 'ORDER_WITHOUT_ACCOUNT',
        });
      assertReportable(order, now, true);
      assertGoodsLeft(order, await this.returns.requestedQuantities(orderId, transaction), lines);
      const wish = { orderId, customerUserId, customerNote: note, lines, isOpenedByShop: true };
      const returnId = await this.returns.add(wish, transaction);
      await this.evidence.attach(evidenceIds, returnId, adminUserId, transaction);
      const request = await this.returns.lock(returnId, transaction);
      if (!request) throw returnNotFound();
      request.confirm(adminUserId, now);
      await this.returns.save(request, transaction);
      await this.returns.addEvent({ returnId, actorUserId: adminUserId, action: 'confirmed', version: 0 }, transaction);
      const confirmed = { returnId, orderId, customerUserId, isOpenedByShop: true };
      await this.events.publish([complaintConfirmedEvent.of(confirmed)], { transaction });
      return returnId;
    });
  }
}
