import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { supportAnsweredEvent } from '#events/returns.events.js';
import { StockFacade } from '../../../../../catalog/inventory/index.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import type { IReplacement } from '../../../domain/return.entity.js';
import { assertSameReplacement } from '../../../domain/support-offer.policy.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { ReturnChanger } from '../../services/return.changer.js';
import { AnswerOfferCommand } from './answer-offer.command.js';

/** A replacement leaves the shelf as soon as the customer accepts it. */
@CommandHandler(AnswerOfferCommand)
export class AnswerOfferHandler implements ICommandHandler<AnswerOfferCommand> {
  constructor(
    private readonly changer: ReturnChanger,
    private readonly products: ProductsFacade,
    private readonly stock: StockFacade,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ returnId, customerUserId, answer }: AnswerOfferCommand): Promise<void> {
    const { decision, expectedVersion } = answer;
    const note = decision === 'rejected' ? answer.note : undefined;
    const answerOffer: Parameters<ReturnChanger['change']>[1] = async (request, _order, transaction) => {
      request.assertVersion(expectedVersion);
      const terms = request.answer(decision);
      if (!terms) return;
      if (decision === 'accepted' && terms.replacement) await this.setAside(terms.replacement, returnId, transaction);
      const { orderId, resolutionVersion: version } = request.props;
      const { outcome, refundVnd } = terms;
      const offer = { returnId, orderId, customerUserId, version, outcome, refundVnd };
      await this.returns.addEvent(
        { returnId, actorUserId: customerUserId, action: decision, version, terms, note },
        transaction,
      );
      await this.events.publish([supportAnsweredEvent.of({ ...offer, decision, hasNote: note !== undefined })], {
        transaction,
      });
    };
    return this.changer.change(returnId, answerOffer, { customerUserId });
  }

  private async setAside(replacement: IReplacement, returnId: number, transaction: ITransaction): Promise<void> {
    const { productId, quantity } = replacement;
    assertSameReplacement(replacement, (await this.products.lockSaleItems([productId], transaction)).get(productId));
    await this.stock.take([{ productId, quantity }], { type: 'support_case', id: returnId }, transaction);
  }
}
