import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import { omit } from '#common/domain/omit.js';
import { type IReadOrder, OrdersFacade } from '../../../sales/orders/index.js';
import { ReservationsFacade } from '../../../sales/reservations/index.js';
import { ReturnsFacade } from '../../../sales/returns/index.js';
import { EngagementFacade } from '../../engagement/index.js';
import { IdentityFacade } from '../../identity/index.js';
import { LoyaltyFacade } from '../../loyalty/index.js';
import { AddressModel } from '../models/address.model.js';
import { contactBook, type ISeenContact } from '../policies/contact-book.policy.js';

const MAX_ORDERS = 50;
const MAX_PRODUCTS = 8;
const MAX_POINTS = 30;
/** Of holds, returns and messages. */
const MAX_RECENT = 10;
const MAX_MESSAGE_LENGTH = 300;

const statsOf = (orders: readonly IReadOrder[]) => {
  const all = orders.map(({ order }) => order.props);
  const delivered = all.filter(({ status }) => status === 'DELIVERED');
  const spentVnd = delivered.reduce((sum, { totalVnd }) => sum + totalVnd, 0);
  const deliveries = delivered.map(({ deliveredAt, createdAt }) => (deliveredAt ?? createdAt).getTime());
  return {
    orders: all.length,
    delivered: delivered.length,
    open: all.filter(({ status }) => status === 'PROCESSING' || status === 'SHIPPED').length,
    cancelled: all.filter(({ status }) => status === 'CANCELLED').length,
    spentVnd,
    averageOrderVnd: delivered.length ? Math.round(spentVnd / delivered.length) : null,
    discountVnd: delivered.reduce((sum, { discountVnd }) => sum + discountVnd, 0),
    lastDeliveredAt: deliveries.length ? new Date(Math.max(...deliveries)) : null,
  };
};

const topProductsOf = (orders: readonly IReadOrder[]) => {
  const products = new Map<number, { readonly productId: number; readonly name: string; quantity: number }>();
  for (const { order } of orders) {
    if (order.props.status === 'CANCELLED') continue;
    for (const { productId, productName: name, quantity } of order.props.lines) {
      const known = products.get(productId);
      if (known) known.quantity += quantity;
      else products.set(productId, { productId, name, quantity });
    }
  }
  return [...products.values()].toSorted((a, b) => b.quantity - a.quantity).slice(0, MAX_PRODUCTS);
};

const contactOfOrder = ({ order: { props }, details }: IReadOrder): ISeenContact => ({
  source: 'order',
  at: props.createdAt,
  name: props.recipientName,
  phone: props.phone,
  address: details.address,
  ward: details.ward,
  district: details.district,
  city: details.city,
  isDeliveryAddress: props.fulfillmentMethod === 'COURIER_COD',
});

/** Everything the shop knows about one customer, for its admins. */
@Injectable()
export class CustomerPageService {
  constructor(
    private readonly identity: IdentityFacade,
    private readonly orders: OrdersFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly holds: ReservationsFacade,
    private readonly returns: ReturnsFacade,
    private readonly engagement: EngagementFacade,
  ) {}

  async read(userId: number) {
    const account = await this.identity.findAccount(userId);
    if (!account) throw new NotFoundError('The customer was not found.');
    const [orders, saved, { balances, history }, vouchers, holds, returns, messages, wishlist] = await Promise.all([
      this.orders.listAllOfCustomer(userId),
      AddressModel.findAll({ where: { userId } }),
      this.loyalty.getMembership(userId),
      this.loyalty.listPersonalVouchers(userId),
      this.holds.listOfCustomer(userId),
      this.returns.listOfCustomer(userId, { page: 1, perPage: MAX_RECENT }),
      this.engagement.listMessagesFrom(account.email, MAX_RECENT),
      this.engagement.listWishlist(userId),
    ]);
    const { phones, addresses } = contactBook([
      { source: 'profile', at: account.updatedAt, phone: account.phone, address: account.address },
      ...orders.map(contactOfOrder),
      ...saved.map(({ shipping, updatedAt }): ISeenContact => ({
        ...shipping,
        source: 'address_book',
        at: updatedAt as Date,
        name: shipping.recipientName,
      })),
      ...holds.map(({ recipient, createdAt }): ISeenContact => ({
        ...recipient,
        source: 'hold',
        at: createdAt,
        name: recipient?.recipientName ?? '',
      })),
      ...messages.map(({ phone, createdAt }): ISeenContact => ({ source: 'contact', at: new Date(createdAt), phone })),
    ]);
    return {
      account: omit(account, 'commerceScopes', 'updatedAt'),
      stats: { ...statsOf(orders), returns: returns.total, wishlist: wishlist.length },
      orders: orders.slice(0, MAX_ORDERS).map(({ order: { props } }) => ({
        id: props.id,
        status: props.status,
        totalVnd: props.totalVnd,
        couponCode: props.couponCode,
        createdAt: props.createdAt,
        items: props.lines.map(({ productName, quantity }) => ({ productName, quantity })),
      })),
      topProducts: topProductsOf(orders),
      phones,
      addresses,
      loyalty: {
        ...omit(balances, 'used', 'debt'),
        history: history
          .slice(0, MAX_POINTS)
          .map((entry) => omit(entry, 'userId', 'sourceReference', 'usedDelta', 'policyVersion')),
      },
      vouchers: vouchers.map(({ code, title, benefitType, discountPercent, fixedAmountVnd, expiresAt }) => ({
        ...{ code, title, benefitType, discountPercent, fixedAmountVnd, expiresAt },
      })),
      holds: holds.slice(0, MAX_RECENT).map(({ id, productName, status, totalVnd, paidVnd, createdAt }) => ({
        ...{ id, productName, status, totalVnd, paidVnd, createdAt },
      })),
      returns: returns.items,
      messages: messages.map(({ id, message, status, createdAt }) => ({
        ...{ id, status, createdAt },
        message: message.slice(0, MAX_MESSAGE_LENGTH),
      })),
    };
  }
}
