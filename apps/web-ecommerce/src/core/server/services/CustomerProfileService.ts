import { Op, type Transaction } from 'sequelize';
import UserModel from '../database/internal/models/User.Model';
import OrderModel from '../database/client/models/Order.Model';
import OrderItemModel from '../database/client/models/OrderItem.Model';
import CustomerAddressModel from '../database/client/models/CustomerAddress.Model';
import LoyaltyLedgerModel from '../database/client/models/LoyaltyLedger.Model';
import CouponModel from '../database/client/models/Coupon.Model';
import ContactMessageModel from '../database/client/models/ContactMessage.Model';
import ReservationModel from '../database/client/models/Reservation.Model';
import ReturnRequestModel from '../database/client/models/ReturnRequest.Model';
import WishlistItemModel from '../database/client/models/WishlistItem.Model';
import HttpError from '../../../shared/server/utils/HttpError';
import { loyaltyBalances } from '../../../shared/loyalty-rules';

// Phone numbers compared and shown one way: digits only, +84 written as a leading 0.
export const normalizePhone = (value: unknown) => {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.startsWith('84') && digits.length === 11 ? `0${digits.slice(2)}` : digits;
};

const joinAddress = (parts: (string | null | undefined)[]) =>
  parts
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(', ');

type OrderContact = Pick<
  OrderModel,
  'userId' | 'phone' | 'recipientName' | 'address' | 'ward' | 'district' | 'city' | 'fulfillmentMethod'
>;

// A delivery address the customer gave: courier orders only (a showroom meeting carries the showroom's address).
const deliveryAddressOf = (order: OrderContact) =>
  order.fulfillmentMethod === 'COURIER_COD' ? joinAddress([order.address, order.ward, order.district, order.city]) : '';

// The admin's view of one customer: the account, what the shop learned from their orders and address book, and
// everything they did with the shop. Contact details are collected automatically: each order fills the account's
// phone and address when the customer has not set their own (learnFromOrder).
export default class CustomerProfileService {
  // Fills the account's empty phone and address from an order. Never overwrites what the customer entered.
  // `delivery`: whether the order's address is where the customer receives goods (a reservation delivered by courier
  // has no fulfillment method; by default only courier orders count).
  async learnFromOrder(
    order: OrderContact,
    transaction?: Transaction,
    delivery = order.fulfillmentMethod === 'COURIER_COD',
  ) {
    if (!order.userId) return;
    const user = await UserModel.findByPk(order.userId, { transaction });
    if (!user || user.role !== 'USER') return;
    const changes: Partial<Pick<UserModel, 'phone' | 'address'>> = {};
    const phone = normalizePhone(order.phone);
    if (!user.phone?.trim() && phone.length >= 9) changes.phone = phone;
    const address = delivery ? joinAddress([order.address, order.ward, order.district, order.city]) : '';
    if (!user.address?.trim() && address) changes.address = address;
    if (Object.keys(changes).length) await user.update(changes, { transaction });
  }

  // What the customer types at checkout, saved as they type (before any order is placed): the same rule as an order,
  // filling only the account's empty phone and address.
  async learnFromCheckout(userId: number, data: Record<string, unknown>) {
    const user = await UserModel.findByPk(userId);
    if (!user || user.role !== 'USER') return { saved: [] as string[] };
    const changes: Partial<Pick<UserModel, 'phone' | 'address'>> = {};
    const phone = normalizePhone(data.phone);
    if (!user.phone?.trim() && phone.length >= 9 && phone.length <= 11) changes.phone = phone;
    const address = joinAddress(
      [data.street, data.ward, data.district, data.city].map((part) => String(part ?? '').slice(0, 200)),
    );
    if (!user.address?.trim() && String(data.street ?? '').trim().length >= 4 && data.city) changes.address = address;
    if (Object.keys(changes).length) await user.update(changes);
    return { saved: Object.keys(changes) };
  }

  async detail(id: number) {
    const user = await UserModel.findByPk(id);
    if (!user) throw HttpError.notFound('Không tìm thấy khách hàng.');
    const [orders, addresses, ledger, coupons, messages, reservations, returns, wishlist] = await Promise.all([
      OrderModel.findAll({
        where: { userId: id },
        attributes: [
          'id',
          'status',
          'total',
          'discount',
          'createdAt',
          'deliveredAt',
          'paymentStatus',
          'paymentSource',
          'fulfillmentMethod',
          'salesChannel',
          'couponCode',
          'recipientName',
          'phone',
          'address',
          'ward',
          'district',
          'city',
          'userId',
        ],
        order: [['createdAt', 'DESC']],
      }),
      CustomerAddressModel.findAll({ where: { userId: id }, order: [['updatedAt', 'DESC']] }),
      LoyaltyLedgerModel.findAll({ where: { userId: id } }),
      CouponModel.findAll({
        where: { ownerUserId: id, isActive: true, expirationDate: { [Op.gte]: new Date() }, usedAt: null },
        attributes: ['code', 'title', 'discountPercent', 'fixedAmountVnd', 'benefitType', 'expirationDate', 'kind'],
        order: [['expirationDate', 'ASC']],
      }),
      ContactMessageModel.findAll({
        where: { email: { [Op.iLike]: user.email } },
        attributes: ['id', 'message', 'status', 'createdAt', 'phone'],
        order: [['createdAt', 'DESC']],
        limit: 10,
      }),
      ReservationModel.findAll({
        where: { userId: id },
        attributes: ['id', 'productName', 'status', 'totalVnd', 'paidVnd', 'createdAt', 'shipping'],
        order: [['createdAt', 'DESC']],
        limit: 10,
      }),
      ReturnRequestModel.findAll({
        where: { userId: id },
        attributes: ['id', 'orderId', 'status', 'createdAt'],
        order: [['createdAt', 'DESC']],
        limit: 10,
      }),
      WishlistItemModel.count({ where: { userId: id } }),
    ]);
    const items = orders.length
      ? await OrderItemModel.findAll({
          where: { orderId: orders.map((order) => order.id) },
          attributes: ['orderId', 'productId', 'productName', 'quantity', 'unitPrice'],
        })
      : [];

    // Contacts the customer used anywhere, most used first, with where they came from.
    const phones = new Map<
      string,
      { value: string; names: Set<string>; sources: Set<string>; uses: number; lastAt: number }
    >();
    const places = new Map<string, { value: string; sources: Set<string>; uses: number; lastAt: number }>();
    const notePhone = (raw: unknown, source: string, at: Date | string, name?: string | null) => {
      const value = normalizePhone(raw);
      if (value.length < 9) return;
      const row = phones.get(value) ?? { value, names: new Set(), sources: new Set(), uses: 0, lastAt: 0 };
      row.uses++;
      row.sources.add(source);
      if (name?.trim()) row.names.add(name.trim());
      row.lastAt = Math.max(row.lastAt, new Date(at).getTime());
      phones.set(value, row);
    };
    const notePlace = (value: string, source: string, at: Date | string) => {
      if (!value) return;
      const key = value.toLowerCase();
      const row = places.get(key) ?? { value, sources: new Set(), uses: 0, lastAt: 0 };
      row.uses++;
      row.sources.add(source);
      row.lastAt = Math.max(row.lastAt, new Date(at).getTime());
      places.set(key, row);
    };
    if (user.phone) notePhone(user.phone, 'profile', user.updatedAt);
    if (user.address) notePlace(user.address.trim(), 'profile', user.updatedAt);
    for (const order of orders) {
      notePhone(order.phone, 'order', order.createdAt, order.recipientName);
      notePlace(deliveryAddressOf(order), 'order', order.createdAt);
    }
    for (const row of addresses) {
      const shipping = row.shipping as unknown as Record<string, string>;
      notePhone(shipping.phone, 'address_book', row.updatedAt, shipping.recipientName);
      notePlace(
        joinAddress([shipping.address, shipping.ward, shipping.district, shipping.city]),
        'address_book',
        row.updatedAt,
      );
    }
    for (const row of reservations) {
      const shipping = (row.shipping ?? {}) as Record<string, string>;
      notePhone(shipping.phone, 'reservation', row.createdAt, shipping.recipientName);
      notePlace(
        joinAddress([shipping.address, shipping.ward, shipping.district, shipping.city]),
        'reservation',
        row.createdAt,
      );
    }
    for (const message of messages) notePhone(message.phone, 'contact', message.createdAt);
    const byUse = <T extends { uses: number; lastAt: number }>(a: T, b: T) => b.uses - a.uses || b.lastAt - a.lastAt;

    const delivered = orders.filter((order) => order.status === 'DELIVERED');
    const spentVnd = delivered.reduce((sum, order) => sum + Number(order.total), 0);
    const products = new Map<number, { productId: number; name: string; quantity: number }>();
    for (const item of items) {
      if (orders.find((order) => order.id === item.orderId)?.status === 'CANCELLED') continue;
      const row = products.get(item.productId) ?? { productId: item.productId, name: item.productName, quantity: 0 };
      row.quantity += item.quantity;
      products.set(item.productId, row);
    }
    const balances = loyaltyBalances(ledger);
    const plain = user.get({ plain: true }) as Record<string, unknown>;
    return {
      account: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone || null,
        address: user.address || null,
        gender: user.gender || null,
        role: user.role,
        isActive: user.isActive,
        avatar: user.avatar || null,
        googleLinked: !!user.googleSubject,
        createdAt: plain.createdAt,
        updatedAt: plain.updatedAt,
      },
      stats: {
        orders: orders.length,
        delivered: delivered.length,
        open: orders.filter((order) => ['PROCESSING', 'SHIPPED'].includes(order.status)).length,
        cancelled: orders.filter((order) => order.status === 'CANCELLED').length,
        spentVnd,
        averageOrderVnd: delivered.length ? Math.round(spentVnd / delivered.length) : null,
        discountVnd: delivered.reduce((sum, order) => sum + Number(order.discount || 0), 0),
        firstOrderAt: orders.at(-1)?.createdAt ?? null,
        lastOrderAt: orders[0]?.createdAt ?? null,
        // As the customer list counts it: the latest delivery (or that order's date when no delivery time is kept).
        lastDeliveredAt:
          delivered
            .map((order) => order.deliveredAt ?? order.createdAt)
            .filter(Boolean)
            .sort((a, b) => new Date(b as Date).getTime() - new Date(a as Date).getTime())[0] ?? null,
        returns: returns.length,
        wishlist,
      },
      loyalty: {
        tier: balances.tier.name,
        points: balances.available,
        lifetime: balances.lifetime,
        nextTier: balances.nextTier ? { name: balances.nextTier.name, points: balances.nextTier.points } : null,
        // The latest ledger lines, so staff see where every point came from (the member page shows the same lines).
        history: [...ledger]
          .sort((a, b) => b.id - a.id)
          .slice(0, 30)
          .map((entry) => ({
            id: entry.id,
            kind: entry.kind,
            balanceDelta: entry.balanceDelta,
            lifetimeDelta: entry.lifetimeDelta,
            reason: entry.reason,
            details: entry.details,
            createdAt: (entry.get({ plain: true }) as { createdAt: string }).createdAt,
          })),
        entries: ledger.length,
      },
      phones: [...phones.values()].sort(byUse).map((row) => ({
        value: row.value,
        names: [...row.names].slice(0, 3),
        sources: [...row.sources],
        uses: row.uses,
        lastAt: new Date(row.lastAt).toISOString(),
      })),
      addresses: [...places.values()].sort(byUse).map((row) => ({
        value: row.value,
        sources: [...row.sources],
        uses: row.uses,
        lastAt: new Date(row.lastAt).toISOString(),
      })),
      orders: orders.slice(0, 50).map((order) => ({
        id: order.id,
        status: order.status,
        total: Number(order.total),
        createdAt: order.createdAt,
        deliveredAt: order.deliveredAt ?? null,
        paymentStatus: order.paymentStatus,
        fulfillmentMethod: order.fulfillmentMethod ?? null,
        salesChannel: order.salesChannel ?? null,
        couponCode: order.couponCode ?? null,
        items: items
          .filter((item) => item.orderId === order.id)
          .map((item) => ({ name: item.productName, quantity: item.quantity })),
      })),
      topProducts: [...products.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 8),
      vouchers: coupons.map((coupon) => ({
        code: coupon.code,
        title: coupon.title,
        benefitType: coupon.benefitType,
        discountPercent: coupon.discountPercent,
        fixedAmountVnd: coupon.fixedAmountVnd || null,
        expiresAt: coupon.expirationDate,
      })),
      reservations: reservations.map((row) => ({
        id: row.id,
        productName: row.productName,
        status: row.status,
        totalVnd: row.totalVnd,
        paidVnd: row.paidVnd,
        createdAt: row.createdAt,
      })),
      returns: returns.map((row) => ({
        id: row.id,
        orderId: row.orderId,
        status: row.status,
        createdAt: row.createdAt,
      })),
      messages: messages.map((row) => ({
        id: row.id,
        message: row.message.slice(0, 300),
        status: row.status,
        createdAt: row.createdAt,
      })),
    };
  }
}
