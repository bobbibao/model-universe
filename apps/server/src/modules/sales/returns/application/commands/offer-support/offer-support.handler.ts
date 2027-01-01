import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { supportOfferedEvent } from '#events/returns.events.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import type { IOrder } from '../../../../orders/index.js';
import type { ISupportTerms, ReturnRequest } from '../../../domain/return.entity.js';
import { assertRefundOffer, replacementFrom } from '../../../domain/support-offer.policy.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { ReturnChanger } from '../../services/return.changer.js';
import { OfferSupportCommand, type SupportOffer } from './offer-support.command.js';

@CommandHandler(OfferSupportCommand)
export class OfferSupportHandler implements ICommandHandler<OfferSupportCommand> {
  constructor(
    private readonly changer: ReturnChanger,
    private readonly products: ProductsFacade,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ returnId, adminUserId, expectedVersion, offer }: OfferSupportCommand): Promise<void> {
    return this.changer.change(returnId, async (request, order, transaction) => {
      request.assertVersion(expectedVersion);
      const terms = await this.termsOf(offer, request, order, transaction);
      request.offer(terms);
      const { orderId, customerUserId, resolutionVersion: version } = request.props;
      const { outcome, refundVnd } = terms;
      const event = { returnId, orderId, customerUserId, version, outcome, refundVnd };
      await this.returns.addEvent(
        { returnId, actorUserId: adminUserId, action: 'offered', version, terms },
        transaction,
      );
      await this.events.publish([supportOfferedEvent.of(event)], { transaction });
    });
  }

  private async termsOf(
    offer: SupportOffer,
    { props }: ReturnRequest,
    order: IOrder,
    transaction: ITransaction,
  ): Promise<ISupportTerms> {
    const { outcome, details } = offer;
    const terms = { outcome, details, refundVnd: 0, replacement: null };
    if ('refundVnd' in offer) {
      const { refundVnd } = offer;
      assertRefundOffer({ outcome, refundVnd }, order, props.lines);
      return { ...terms, refundVnd };
    }
    if (!('productId' in offer)) return terms;
    const item = (await this.products.findSaleItems([offer.productId], transaction)).get(offer.productId);
    return { ...terms, replacement: replacementFrom(item, offer.quantity) };
  }
}
