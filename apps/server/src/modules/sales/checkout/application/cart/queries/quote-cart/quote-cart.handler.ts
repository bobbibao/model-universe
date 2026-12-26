import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PaymentsFacade } from '../../../../../payments/index.js';
import { ShippingFacade } from '../../../../../shipping/index.js';
import { subtotalVnd } from '../../../../domain/cart/cart.js';
import { depositOf } from '../../../../domain/checkout/order-totals.js';
import { CartPricer, type IPricedLine, isOrderable, quoteContent } from '../../services/cart.pricer.js';
import { QuoteSigner } from '../../services/quote.signer.js';
import { type ICartView, QuoteCartQuery } from './quote-cart.query.js';

const toLineView = ({ item, price, ...line }: IPricedLine): ICartView['lines'][number] => ({
  ...line,
  product: item &&
    price && {
      id: item.id,
      slug: item.slug,
      name: item.name,
      brandName: item.brandName,
      imageUrl: item.imageUrl,
      partnerId: item.partnerId,
      listPriceVnd: item.listPriceVnd,
      condition: item.condition,
      itemType: item.itemType,
      modelFamilyId: item.modelFamilyId,
      conditionNodeIds: item.conditionNodeIds,
      conditionLabels: item.conditionLabels,
      ...price,
    },
});

@QueryHandler(QuoteCartQuery)
export class QuoteCartHandler implements IQueryHandler<QuoteCartQuery> {
  constructor(
    private readonly pricer: CartPricer,
    private readonly signer: QuoteSigner,
    private readonly shipping: ShippingFacade,
    private readonly payments: PaymentsFacade,
  ) {}

  async execute({ cart, isCourierDelivery }: QuoteCartQuery): Promise<ICartView> {
    const priced = await this.pricer.price(cart);
    const { lines, benefits } = priced;
    const { couponCode, freeshipCode } = quoteContent(cart.customerUserId, priced);
    const hasIssues = !lines.every(isOrderable);
    const goodsVnd = subtotalVnd(lines);
    const { shippingFeeVnd } = cart;
    const { discountVnd, shippingDiscountVnd } = benefits;
    const amounts = { subtotalVnd: goodsVnd, discountVnd, shippingFeeVnd, shippingDiscountVnd };
    return {
      quote: hasIssues ? null : this.signer.sign(quoteContent(cart.customerUserId, priced)),
      lines: lines.map(toLineView),
      subtotalVnd: goodsVnd,
      benefitSubtotalVnd: subtotalVnd(lines.filter(({ item }) => item?.partnerId === null)),
      discountVnd,
      totalVnd: goodsVnd - discountVnd,
      depositVnd: depositOf(amounts, isCourierDelivery ? this.shipping.codLimitVnd : null),
      isOnlinePayment: this.payments.isOnline,
      couponCode,
      voucherDiscountVnd: benefits.voucherDiscountVnd,
      voucherRefusal: benefits.voucherRefusal,
      rank: benefits.rank,
      rankDiscountVnd: benefits.rankDiscountVnd,
      rankRefusal: benefits.rankRefusal,
      freeshipCode,
      shippingDiscountVnd,
      freeshipRefusal: benefits.freeshipRefusal,
      earnedPoints: benefits.earnedPoints,
      itemCount: lines.reduce((sum, { quantity }) => sum + quantity, 0),
      hasIssues,
    };
  }
}
