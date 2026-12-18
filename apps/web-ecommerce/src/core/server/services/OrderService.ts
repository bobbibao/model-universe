import CustomerProfileService from './CustomerProfileService';
import { TO_CONFIRM_SQL, orderOutstandingSql } from './AdminListOverviewService';
/* eslint-disable @typescript-eslint/no-var-requires -- Resolve mutually dependent workflow services only when an operation runs. */
import { effectiveItemType } from '../../../shared/condition-tree';
import CatalogTreeService from './catalog/CatalogTreeService';
import { conditionPath } from '../../../shared/condition-tree';
import LoyaltyService from './LoyaltyService';
import Logger from '../../../shared/server/utils/logger';
import MoneyReferenceService from './MoneyReferenceService';
import { validateShipping } from '../../../shared/server/utils/ShippingValidation';
import { Op, Transaction, WhereOptions, col, literal } from 'sequelize';
import { containsPattern, foldedContains } from '../../../shared/server/utils/FoldedSearch';
import { createHash, randomInt } from 'crypto';
import OrderModel, { OrderStatus } from '../database/client/models/Order.Model';
import OrderItemModel from '../database/client/models/OrderItem.Model';
import OrderReceiptModel from '../database/client/models/OrderReceipt.Model';
import OrderPrepaymentModel, { type OrderPrepaymentKind } from '../database/client/models/OrderPrepayment.Model';
import ReservationModel from '../database/client/models/Reservation.Model';
import ReservationEventModel from '../database/client/models/ReservationEvent.Model';
import ProductModel from '../database/client/models/Product.Model';
import CouponModel from '../database/client/models/Coupon.Model';
import UserModel from '../database/internal/models/User.Model';
import DatabaseProvider from '../database/Database.Provider';
import { BaseServiceInterface } from './BaseServiceInterface';
import CartService, { normalizeCartItems } from './CartService';
import { normalizeCouponCode } from './CouponService';
import ConversionService from './marketing/ConversionService';
import HttpError from '../../../shared/server/utils/HttpError';
import { asTrimmedString, toInteger } from '../../../shared/server/utils/ValidationUtils';
import type { Attribution } from '../../../shared/server/utils/AttributionUtils';
import type { ConsentChoice } from '../../../shared/server/utils/ConsentUtils';
import { depositDueVnd, isPaymentPlan, transferMemo, upfrontDueVnd } from '../../../shared/payment';
import OrderShipmentModel from '../database/client/models/OrderShipment.Model';
import MoneyOperationModel from '../database/client/models/MoneyOperation.Model';
import OrderShipmentEventModel from '../database/client/models/OrderShipmentEvent.Model';
import {
  ACTIVE_SHIPMENT_STATUSES,
  isFulfillmentMethod,
  MEETING_SLOTS,
  vnDate,
  type OrderMeeting,
  type ShippingQuoteSnapshot,
  DEFAULT_MEETING_LEAD_HOURS,
  isMeetingSlotOpen,
} from '../../../shared/fulfillment';
import NotificationDispatchService from './NotificationDispatchService';
import {
  renderOrderConfirmationEmail,
  renderOrderCancelledEmail,
  renderServiceNoticeEmail,
  renderShipmentEmail,
} from './mail/EmailTemplate';
import { shopPublicUrl } from './marketing/platforms';
import ShippingService from './ShippingService';
import PackagePlanService, { planItems } from './PackagePlanService';
import { checkQuote, quoteContent } from './CheckoutQuote';
import PromotionService, { publicBenefitSnapshot } from './PromotionService';
import { orderPaymentHours, paymentsEnabled } from './PaymentConfig';
import { shippingCodLimitVnd } from './delivery/SuperAiClient';
import FulfillmentNotices from './delivery/FulfillmentNotices';
import {
  CANCEL_NOTE_MAX,
  CANCEL_NOTE_MIN,
  CUSTOMER_CANCEL_REASONS,
  STAFF_CANCEL_REASONS,
  cancellationFeeVnd,
  isCustomerSideCancellation,
  type CancelRequest,
  type CustomerCancelReason,
} from '../../../shared/cancellation';
import { siteUrl } from '../../../shared/server/utils/SiteUrl';
import { formatVND } from '../../../shared/server/utils/utils';
import { adminOrderUrl } from './delivery/Messages';
import { shownOrderPrices } from '../../../shared/order-line-prices';
import { shopBankAccount } from './ShopBankAccount';

// A waybill in one of these states has left the shop: the order can no longer be cancelled.
const PICKED_UP_STATUSES = [
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNING',
  'EXCEPTION',
];

const cancelReasonOf = (data: Record<string, unknown>, allowed: readonly string[]) => {
  const reason = asTrimmedString(data.reason);
  const note = asTrimmedString(data.note) || null;
  if (!allowed.includes(reason))
    throw HttpError.badRequest('Choose why the order is cancelled.', undefined, 'CANCEL_REASON_REQUIRED');
  if ((note?.length || 0) > CANCEL_NOTE_MAX)
    throw HttpError.badRequest(
      `The note may be at most ${CANCEL_NOTE_MAX} characters.`,
      undefined,
      'CANCEL_REASON_REQUIRED',
    );
  if (reason === 'other' && (note?.length || 0) < CANCEL_NOTE_MIN)
    throw HttpError.badRequest(
      `Explain the reason in at least ${CANCEL_NOTE_MIN} characters.`,
      undefined,
      'CANCEL_REASON_REQUIRED',
    );
  return { reason, note };
};

export interface OrderListQuery {
  channel?: string | string[];
  status?: string | string[];
  attention?: string;
  q?: string;
  limit: number;
  offset: number;
  sortKey?: string;
  sortDirection?: string;
}

const STATUSES: OrderStatus[] = ['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

const STATUS_LABELS: Record<OrderStatus, string> = {
  PROCESSING: 'Đang xử lý',
  SHIPPED: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã huỷ',
};

// Allowed status changes. Cancelling is only possible before shipping.
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const TAX = 0;
// SuperAI's "carrier accepted the waybill" status (the parcel is still at the shop).
const SUPERAI_ACCEPTED_STATUS = '23';
const SORTABLE_COLUMNS = ['id', 'total', 'status', 'createdAt', 'updatedAt'];

const itemsInclude = { model: OrderItemModel, as: 'items' };

// The order tabs of the customer's purchases page (like large marketplaces' "Đơn mua"). `to_review` and `returns` are
// worked out per customer (OrderService.dynamicTab): received orders still waiting for a review (within the review
// window), and cancelled orders, cancellation requests and returns.
const ORDER_TABS: Record<string, WhereOptions> = {
  all: {},
  to_pay: { status: 'PROCESSING', prepaidVnd: 0, paymentPlan: { [Op.ne]: null } },
  to_ship: { status: 'PROCESSING', [Op.or]: [{ prepaidVnd: { [Op.gt]: 0 } }, { paymentPlan: null }] },
  shipping: { status: 'SHIPPED' },
};
const DYNAMIC_TABS = ['to_review', 'returns'] as const;
type DynamicTab = (typeof DYNAMIC_TABS)[number];
const isDynamicTab = (tab: string): tab is DynamicTab => (DYNAMIC_TABS as readonly string[]).includes(tab);

// The totals a checkout would get, computed by placeOrder without creating anything (checkout sessions).
export interface CheckoutPreview {
  subtotal: number;
  discount: number;
  shippingFee: number;
  // What the free-shipping code took off the shipping fee, and the rank benefit inside `discount`. Points are no longer
  // spent at checkout (`pointsUsed` stays 0; kept for older clients).
  shippingDiscountVnd: number;
  rankDiscountVnd: number;
  pointsUsed: number;
  total: number;
  upfrontDue: number;
  // The deposit plan's amount for this request (whatever plan was asked for).
  depositDue: number;
  shippingQuote: ShippingQuoteSnapshot | null;
}
class CheckoutPreviewResult extends Error {
  constructor(public preview: CheckoutPreview) {
    super('checkout preview');
  }
}
const userInclude = { model: UserModel, as: 'user', attributes: ['id', 'firstName', 'lastName', 'email', 'phone'] };

export default class OrderService implements BaseServiceInterface<OrderModel> {
  private cartService = new CartService();

  findByPk(id: string | number): Promise<OrderModel | null> {
    return OrderModel.findByPk(id);
  }

  findAll(): Promise<OrderModel[]> {
    return OrderModel.findAll({ order: [['id', 'DESC']] });
  }

  // Orders are created through placeOrder only.
  insert(): Promise<OrderModel | null> {
    throw new Error('Use OrderService.placeOrder to create orders.');
  }

  bulkInsert(): Promise<OrderModel[] | null> {
    throw new Error('Method not implemented.');
  }

  validateShipping(data: Record<string, unknown>) {
    return validateShipping(data);
  }

  // Places a COD order: re-checks every line against locked product rows, applies the coupon,
  // takes the stock and records the order in one transaction, with where the visit came from (`attribution`, the
  // storefront's last non-direct click; null for a direct visit). Then the purchase goes to the ad platforms whose
  // tag is configured (ConversionService; customer identifiers only with marketing `consent`), without delaying the
  // answer.
  // `options.shippingQuote`: the carrier and fee a checkout session already showed (the order keeps them).
  async placeOrder(
    userId: number,
    data: Record<string, unknown>,
    attribution: Attribution | null = null,
    consent: ConsentChoice | null = null,
    options: {
      shippingQuote?: ShippingQuoteSnapshot | null;
      dryRun?: boolean;
      // Runs first inside the order transaction (a paid checkout gives back the stock it held, which the order takes).
      beforeLines?: (transaction: Transaction) => Promise<void>;
      // A paid checkout: the confirmation and the shop alert wait until the payment is on the order.
      deferNotices?: boolean;
    } = {},
  ) {
    const items = normalizeCartItems(data.items);
    if (items.length === 0) throw HttpError.badRequest('Giỏ hàng đang trống.');
    // An in-person order is collected at the shop: its address is the shop's, whatever the client sent.
    const showroom = data.fulfillmentMethod === 'DIRECT_MEETING' ? await new ShippingService().showroom() : null;
    if (data.fulfillmentMethod === 'DIRECT_MEETING' && !showroom)
      throw HttpError.conflict(
        'The shop has not set the address where customers collect orders yet.',
        'SHOWROOM_MISSING',
      );
    const shipping = this.validateShipping({
      ...((data.shipping as Record<string, unknown>) || {}),
      ...(showroom ? { address: showroom.address, ward: null, district: null, city: showroom.city } : {}),
    });
    if (
      data.expectedTotal !== undefined &&
      (typeof data.expectedTotal !== 'number' || !Number.isSafeInteger(data.expectedTotal) || data.expectedTotal < 0)
    ) {
      throw HttpError.badRequest('Tổng tiền xác nhận không hợp lệ.');
    }
    const couponCode = normalizeCouponCode(data.couponCode);
    const freeshipCode = normalizeCouponCode(data.freeshipCode);
    const redeemPoints = toInteger(data.redeemPoints) ?? 0;
    // The flat tier discount was retired: under v6.2 the tier's rank benefit is added to one main voucher automatically,
    // when both profit checks pass.
    if (data.useMemberDiscount === true)
      throw HttpError.conflict(
        'Ưu đãi hạng được cộng tự động cùng một mã giảm giá đủ điều kiện, không dùng riêng.',
        'BENEFIT_RETIRED',
      );
    const checkoutKey = data.requestKey;
    if (checkoutKey !== undefined && (typeof checkoutKey !== 'string' || !/^[A-Za-z0-9:_-]{8,128}$/.test(checkoutKey)))
      throw HttpError.badRequest('Invalid checkout request reference.');
    // Every new order is paid upfront by bank transfer: in full, or a deposit of at least 10% (src/shared/payment.ts).
    const paymentPlan = data.paymentPlan;
    if (!isPaymentPlan(paymentPlan))
      throw HttpError.badRequest(
        'Choose a deposit of at least 10% or full payment.',
        undefined,
        'PAYMENT_PLAN_REQUIRED',
      );
    const depositVnd = paymentPlan === 'deposit' ? data.depositVnd : undefined;
    // How the order is received (docs/business/deposit-delivery-specification.md): courier delivery through SuperAI with
    // the balance as COD, or an in-person handover ("GDTT") at a place and time the shop confirms.
    // API callers that send neither keep the earlier contract: no carrier integration, staff ship it by hand.
    const fulfillmentMethod = data.fulfillmentMethod ?? (data.deliveryAddress !== undefined ? 'COURIER_COD' : null);
    if (fulfillmentMethod !== null && !isFulfillmentMethod(fulfillmentMethod))
      throw HttpError.badRequest(
        'Choose courier delivery or an in-person handover.',
        undefined,
        'FULFILLMENT_REQUIRED',
      );
    const meetingRequest =
      fulfillmentMethod === 'DIRECT_MEETING'
        ? validateMeetingRequest(data.meeting, shipping, showroom?.leadHours ?? DEFAULT_MEETING_LEAD_HOURS)
        : null;
    // Courier: an address checked against SuperAI's area master data; the shop pays the carrier and the quoted fee is
    // part of the order total, so the COD is simply what the order still owes.
    const deliveryAddress =
      fulfillmentMethod === 'COURIER_COD' ? await new ShippingService().validateAddress(data.deliveryAddress) : null;
    if (deliveryAddress)
      Object.assign(shipping, {
        address: deliveryAddress.street,
        ward: deliveryAddress.communeName,
        district: deliveryAddress.districtName,
        city: deliveryAddress.provinceName,
      });
    const shippingFeePayer = fulfillmentMethod === 'COURIER_COD' ? 'shop' : null;
    const checkoutDigest = createHash('sha256')
      .update(
        JSON.stringify({
          items,
          shipping,
          couponCode,
          freeshipCode,
          redeemPoints,
          expectedTotal: data.expectedTotal,
          paymentPlan,
          depositVnd,
          fulfillmentMethod,
          meetingRequest,
          deliveryAddress,
        }),
      )
      .digest('hex');
    const replay = async () => {
      if (!checkoutKey) return null;
      const existing = await OrderModel.findOne({ where: { userId, checkoutKey } });
      if (!existing) return null;
      if (existing.checkoutDigest !== checkoutDigest)
        throw HttpError.conflict('This checkout reference was already used for a different order request.');
      return this.getForUser(userId, existing.id);
    };
    const previous = options.dryRun ? null : await replay();
    if (previous) return previous;
    let purchaseLines: { sku: string; quantity: number; unitPriceVnd: number }[] = [];
    // The cheapest carrier's fee for this parcel, quoted before the order transaction (an external call never holds
    // row locks), unless the checkout session already fixed it. The declared value is the merchandise at today's
    // prices; the customer confirmed this total.
    let shippingQuote: ShippingQuoteSnapshot | null = null;
    if (deliveryAddress) {
      if (options.shippingQuote) shippingQuote = options.shippingQuote;
      else {
        const preview = await this.cartService.resolveLines(items);
        shippingQuote = await new ShippingService().quote({
          items: planItems(preview.lines, preview.products),
          address: deliveryAddress,
        });
      }
    }
    const shippingFee = shippingQuote?.feeVnd ?? 0;

    let orderId: number;
    try {
      orderId = await DatabaseProvider.getInstance().transaction(async (transaction) => {
        if (options.beforeLines) await options.beforeLines(transaction);
        const { lines, products } = await this.cartService.resolveLines(items, { transaction, lock: true });
        if ([...products.values()].some((product) => product.partnerId))
          throw HttpError.conflict(
            'Partner merchandise requires accepted seller shipping and the marketplace payment workflow.',
            'MARKETPLACE_CHECKOUT_REQUIRED',
          );
        const problems = lines.filter((line) => line.status !== 'OK');
        if (problems.length > 0) {
          throw HttpError.badRequest(
            'Một số sản phẩm trong giỏ hàng không còn hợp lệ, vui lòng kiểm tra lại giỏ hàng.',
            problems.map((line) => `${line.product?.name || `Sản phẩm #${line.productId}`}: ${line.message}`),
          );
        }

        const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
        if (!Number.isSafeInteger(subtotal) || subtotal < 1 || subtotal > 2147483647)
          throw HttpError.badRequest('The merchandise total exceeds the supported integer VND range.');
        // One main voucher, at most one rank benefit on top, and one free-shipping code whose cost is inside the profit
        // checks (rules v6.2, src/shared/promotions.ts). A refused benefit is an error with its reason; nothing is
        // shrunk silently.
        const benefits = await new PromotionService().resolve({
          userId,
          lines,
          products,
          shippingFeeVnd: shippingFee,
          couponCode,
          freeshipCode,
          redeemPoints,
          transaction,
          strict: true,
        });
        const discount = benefits.benefits.discountVnd;
        const shippingDiscountVnd = benefits.benefits.shippingDiscountVnd;
        const benefitSnapshot = benefits.snapshot;

        // A signed cart quote (CheckoutQuote.ts): forged, expired or no longer matching means the customer confirms again.
        if (data.quoteId !== undefined) {
          const check = checkQuote(data.quoteId, quoteContent(userId, lines, benefits));
          if (check === 'EXPIRED')
            throw HttpError.conflict('Báo giá đã hết hạn. Vui lòng xem lại giỏ hàng và xác nhận lại.', 'QUOTE_EXPIRED');
          if (check === 'INVALID') throw HttpError.badRequest('Báo giá không hợp lệ.', undefined, 'QUOTE_INVALID');
          if (check === 'CHANGED')
            throw HttpError.conflict('The price changed. Review and confirm the latest quote.', 'PRICE_CHANGED');
        }
        if (
          data.expectedTotal !== undefined &&
          data.expectedTotal !== subtotal - discount + shippingFee - shippingDiscountVnd + TAX
        ) {
          throw HttpError.conflict('The price changed. Review and confirm the latest quote.', 'PRICE_CHANGED');
        }
        const total = subtotal - discount + shippingFee - shippingDiscountVnd + TAX;
        // The minimum deposit is 10% of the merchandise after the voucher; the shipping fee is paid with the rest.
        const merchandiseVnd = subtotal - discount;
        // The deposit covers at least the shipping fee (the shop pays the carrier even for a refused parcel) and what
        // the carrier cannot collect on delivery (total − COD limit).
        const codFloor = deliveryAddress ? Math.max(0, total - shippingCodLimitVnd()) : 0;
        const depositFloor = Math.max(codFloor, Math.min(shippingFee, total));
        const upfrontDue = upfrontDueVnd(paymentPlan, total, depositVnd, merchandiseVnd, depositFloor);
        if (upfrontDue === null)
          throw HttpError.badRequest(
            `The deposit is ${depositDueVnd(total, merchandiseVnd, depositFloor)} VND (or pay the full ${total}).`,
            undefined,
            'DEPOSIT_INVALID',
          );
        // Checkout sessions only need the totals: nothing is written (the transaction rolls back).
        if (options.dryRun)
          throw new CheckoutPreviewResult({
            subtotal,
            discount,
            shippingFee,
            shippingDiscountVnd,
            rankDiscountVnd: benefits.benefits.rankDiscountVnd,
            pointsUsed: 0,
            total,
            upfrontDue,
            depositDue: depositDueVnd(total, merchandiseVnd, depositFloor),
            shippingQuote,
          });
        const estimatedShippingFeeVnd = shippingFee;
        const meeting: OrderMeeting | null = meetingRequest
          ? {
              status: 'WAITING_FOR_APPOINTMENT',
              requested: meetingRequest,
              changeRequest: null,
              confirmedAddress: null,
              confirmedAt: null,
              confirmedByUserId: null,
              handoverAt: null,
              handoverByUserId: null,
              history: [
                {
                  at: new Date().toISOString(),
                  actorUserId: userId,
                  action: 'requested',
                  details: { ...meetingRequest },
                },
              ],
            }
          : null;
        const order = await OrderModel.create(
          {
            userId,
            fulfillmentMethod,
            shippingFeePayer,
            estimatedShippingFeeVnd,
            provinceCode: deliveryAddress?.provinceCode ?? null,
            districtCode: deliveryAddress?.districtCode ?? null,
            communeCode: deliveryAddress?.communeCode ?? null,
            shippingQuote,
            latitude: deliveryAddress?.latitude ?? null,
            longitude: deliveryAddress?.longitude ?? null,
            meeting,
            handoverCode: meeting ? String(randomInt(100000, 1000000)) : null,
            checkoutKey: checkoutKey || null,
            checkoutDigest: checkoutKey ? checkoutDigest : null,
            status: 'PROCESSING',
            paymentMethod: 'COD',
            paymentStatus: 'PENDING',
            paymentPlan,
            upfrontDueVnd: upfrontDue,
            paymentDueAt: upfrontDue > 0 ? new Date(Date.now() + orderPaymentHours() * 3_600_000) : null,
            // A full transfer settles the order; a deposit leaves the balance to COD on delivery.
            paymentSource: upfrontDue === total ? 'BANK_TRANSFER' : 'TRANSFER_PLUS_COD',
            requiresCollectionConfirmation: true,
            subtotal,
            discount,
            shippingFee,
            tax: TAX,
            total,
            couponCode: couponCode || null,
            freeshipCode: freeshipCode || null,
            shippingDiscountVnd,
            pointsUsed: 0,
            benefitSnapshot,
            ...shipping,
            ...(attribution ?? {}),
          },
          { transaction },
        );
        await new CustomerProfileService().learnFromOrder(order, transaction);
        await new PromotionService().apply(order, benefits, transaction);
        const conditionTree = await new CatalogTreeService().nodes(transaction);
        const orderItems = await OrderItemModel.bulkCreate(
          lines.map((line) => ({
            orderId: order.id,
            productId: line.productId,
            productName: line.product?.name,
            imageUrl: line.product?.imageUrl,
            quantity: line.quantity,
            modelSnapshot: (() => {
              const product = products.get(line.productId) as ProductModel;
              return {
                sku: product.sku,
                financeListUnitVnd: product.price,
                partnerId: product.partnerId,
                listingVersion: product.listingVersion,
                shopBenefitEligible: !product.partnerId,
                scale: product.scale,
                modelCode: product.modelCode,
                condition: product.condition,
                modelFamilyId: product.modelFamilyId,
                itemTypeKey: effectiveItemType(product),
                conditionNodeIds: product.conditionNodeIds,
                conditionLabels: (product.conditionNodeIds ?? []).map((id) => conditionPath(id, conditionTree)),
                conditionNote: product.conditionNote ?? null,
                assemblyState: product.assemblyState,
                boxCondition: product.boxCondition,
                includedAccessories: product.includedAccessories,
                missingAccessories: product.missingAccessories,
                defects: product.defects,
                descriptionEn: product.descriptionEn,
                descriptionVi: product.descriptionVi,
              };
            })(),
            // The effective price (after any running discount) the line was charged at.
            unitPrice: line.product?.salePrice,
          })),
          { transaction },
        );
        // The packing the customer paid for becomes the order's first package plan.
        if (shippingQuote)
          await new PackagePlanService().recordQuoted(
            order.id,
            shippingQuote,
            orderItems.map((item) => item.id),
            transaction,
          );
        for (const line of lines) {
          const product = products.get(line.productId) as ProductModel;
          await product.update(
            { stock: product.stock - line.quantity, sold: product.sold + line.quantity },
            { transaction },
          );
        }
        purchaseLines = lines.map((line) => ({
          sku: (products.get(line.productId) as ProductModel).sku,
          quantity: line.quantity,
          unitPriceVnd: line.product?.salePrice ?? 0,
        }));
        return order.id;
      });
    } catch (error) {
      if (error instanceof CheckoutPreviewResult) throw error;
      const completed = await replay();
      if (completed) return completed;
      throw error;
    }
    const order = await this.getForUser(userId, orderId);
    const user = await UserModel.findByPk(userId, { attributes: ['email'] });
    void new ConversionService().recordPurchase({ order, email: user?.email ?? null, lines: purchaseLines, consent });

    // A paid checkout announces its order once the payment is recorded on it (one email, one alert, both with it).
    if (!options.deferNotices) await this.announcePlaced(order, userId, user?.email ?? null);

    return order;
  }

  // The customer's order confirmation and the shop's new-order alert (Telegram), sent once per order.
  async announcePlaced(order: OrderModel, userId: number, email: string | null) {
    try {
      const baseUrl = siteUrl();
      const orderUrl = `${baseUrl}/vi/user-profile?section=orders`;
      // The address parts, each once (a showroom pickup stores the showroom's full address in `address`).
      const parts: string[] = [];
      for (const part of [order.address, order.ward, order.district, order.city]) {
        const value = (part || '').trim();
        if (value && !parts.some((kept) => kept.toLowerCase().includes(value.toLowerCase()))) parts.push(value);
      }
      const shippingAddress = parts.length ? parts.join(', ') : 'Nhận trực tiếp tại showroom';
      const paymentMethod =
        order.fulfillmentMethod === 'DIRECT_MEETING' ? 'Nhận trực tiếp tại showroom' : 'Giao hàng tận nơi';
      const rawItems = (order.getDataValue('items') || []) as OrderItemModel[];
      // Member and sale prices shown per item with the list price struck, as on the shop.
      const shown = shownOrderPrices(
        rawItems.map((it) => ({ ...it.get({ plain: true }), unitPrice: it.unitPrice || 0 })),
        order,
        order.benefitSnapshot as Parameters<typeof shownOrderPrices>[2],
      );
      const items = rawItems.map((it: OrderItemModel, index) => ({
        name: it.productName || `Mô hình #${it.productId}`,
        quantity: it.quantity,
        unitPrice: shown.lines[index].unitVnd,
        listUnitPrice: shown.lines[index].listUnitVnd,
      }));
      const emailHtml = renderOrderConfirmationEmail({
        orderId: order.id,
        orderCode: transferMemo(order.id),
        customerName: order.recipientName || email || 'Quý khách',
        totalVnd: order.total,
        paymentMethod,
        shippingAddress,
        items,
        orderUrl,
        placedAt: order.createdAt ? new Date(order.createdAt) : undefined,
        money: {
          subtotalVnd: shown.subtotalVnd,
          discountVnd: shown.discountVnd,
          shippingFeeVnd: order.shippingFee || 0,
          shippingDiscountVnd: order.shippingDiscountVnd || 0,
          paidVnd: Math.min(order.prepaidVnd || 0, order.total),
        },
      });
      await new NotificationDispatchService().notifyCustomer({
        userId,
        kind: 'order_confirmed',
        entityId: order.id,
        dedupeKey: `order:${order.id}:placed`,
        details: { orderCode: transferMemo(order.id), total: order.total },
        email: {
          subject: `Xác nhận đơn hàng #${transferMemo(order.id)} thành công`,
          body: emailHtml,
        },
      });
      new NotificationDispatchService().dispatchSoon();
    } catch (e) {
      Logger.ERROR('Failed to dispatch order confirmation email:', e);
    }
    await OrderService.alertNewOrder(order).catch((error: unknown) =>
      Logger.ERROR(`New order alert for ${order.id} failed:`, error),
    );
  }

  // A paid checkout's order, announced after its payment is recorded (placeOrder with `deferNotices`).
  async announcePaidCheckoutOrder(orderId: number, userId: number) {
    const order = await this.getForUser(userId, orderId);
    const user = await UserModel.findByPk(userId, { attributes: ['email'] });
    await this.announcePlaced(order, userId, user?.email ?? null);
  }

  // The totals and upfront amount the order request would get now (the same checks as placeOrder, nothing created).
  // `beforeLines`: e.g. give back the stock the customer's own checkout holds (rolled back with the preview).
  async previewOrder(
    userId: number,
    data: Record<string, unknown>,
    shippingQuote?: ShippingQuoteSnapshot | null,
    beforeLines?: (transaction: Transaction) => Promise<void>,
  ) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { requestKey, ...request } = data;
      await this.placeOrder(userId, request, null, null, { dryRun: true, shippingQuote, beforeLines });
    } catch (error) {
      if (error instanceof CheckoutPreviewResult) return error.preview;
      throw error;
    }
    throw new Error('The checkout preview produced no totals.');
  }

  // The customer's orders by tab, as large shops show them: to ship (paid, still at the shop), shipping, delivered,
  // cancelled; `to_pay` holds orders still waiting for their upfront payment (QR checkouts are listed separately).
  async listForUser(userId: number, limit: number, offset: number, tab = 'all') {
    const where: WhereOptions = isDynamicTab(tab)
      ? { userId, id: (await this.dynamicTab(userId, tab)).listed }
      : { userId, ...ORDER_TABS[tab in ORDER_TABS ? tab : 'all'] };
    const page = await OrderModel.findAndCountAll({
      where,
      include: [itemsInclude],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
      distinct: true,
    });
    const { default: ReturnRequestModel } =
      require('../database/client/models/ReturnRequest.Model') as typeof import('../database/client/models/ReturnRequest.Model');
    const returnStatus = new Map(
      (
        await ReturnRequestModel.findAll({
          where: { orderId: page.rows.map((order) => order.id) },
          attributes: ['orderId', 'status', 'resolutionStatus'],
          order: [['id', 'ASC']],
        })
      ).map((row) => [
        row.orderId,
        // Once the shop has offered a resolution, the badge says whose move it is rather than "awaiting inspection".
        row.status !== 'REJECTED' && row.resolutionStatus === 'offered'
          ? ('OFFERED' as const)
          : row.status !== 'REJECTED' && row.resolutionStatus === 'accepted'
            ? ('AGREED' as const)
            : row.status !== 'REJECTED' && row.resolutionStatus === 'resolved'
              ? ('RESOLVED' as const)
              : row.status,
      ]),
    );
    for (const order of page.rows) {
      order.setDataValue('benefitSnapshot', publicBenefitSnapshot(order.benefitSnapshot));
      order.setDataValue('paymentPurpose', order.paymentPlan === 'deposit' ? 'PURCHASE_DEPOSIT' : 'PURCHASE_PAYMENT');
      order.setDataValue('transferInstructions', this.transferInstructions(order));
      order.setDataValue('shipments', await this.shipments(order.id));
      const { refunds, refundToSource } = await this.customerRefunds(order);
      order.setDataValue('refunds', refunds);
      order.setDataValue('refundToSource', refundToSource);
      order.setDataValue('returnStatus', returnStatus.get(order.id) ?? null);
      // A cancelled order has no handover: its pickup code is not shown anywhere.
      if (order.status === 'CANCELLED') order.setDataValue('handoverCode', null);
      order.setDataValue(
        'prepayments',
        await OrderPrepaymentModel.findAll({
          where: { orderId: order.id },
          attributes: ['id', 'kind', 'amountVnd', 'createdAt'],
          order: [['id', 'ASC']],
        }),
      );
    }
    return page;
  }

  // How many orders each tab holds; `to_review` and `returns` count only what still needs something (a review to
  // write, a cancellation, refund or return in progress), so their numbers go away once handled.
  async tabCounts(userId: number) {
    const counts: Record<string, number> = {};
    for (const [tab, where] of Object.entries(ORDER_TABS))
      counts[tab] = await OrderModel.count({ where: { userId, ...where } });
    for (const tab of DYNAMIC_TABS) counts[tab] = (await this.dynamicTab(userId, tab)).open.length;
    return counts;
  }

  // The orders a per-customer tab lists and those still open in it.
  //   to_review: delivered orders with a product not reviewed yet, within the review window (listed = open);
  //   returns:   cancelled orders, cancellation requests and returns; open while the request waits, a return is not
  //              received yet or a cancelled payment is still owed back.
  private async dynamicTab(userId: number, tab: DynamicTab): Promise<{ listed: number[]; open: number[] }> {
    if (tab === 'to_review') {
      const { default: ReviewService } = require('./ReviewService') as typeof import('./ReviewService');
      const ids = [...new Set((await new ReviewService().pending(userId, 100)).map((row) => row.orderId))];
      return { listed: ids, open: ids };
    }
    const { default: ReturnRequestModel } =
      require('../database/client/models/ReturnRequest.Model') as typeof import('../database/client/models/ReturnRequest.Model');
    const returns = await ReturnRequestModel.findAll({ where: { userId }, attributes: ['orderId', 'status'] });
    const orders = await OrderModel.findAll({
      where: {
        userId,
        [Op.or]: [
          { status: 'CANCELLED' },
          { cancelRequest: { [Op.ne]: null } },
          { id: returns.map((row) => row.orderId) },
        ],
      },
      attributes: ['id', 'status', 'cancelRequest', 'prepaidVnd', 'cancellationFeeVnd'],
    });
    const owed = orders.filter(
      (order) => order.status === 'CANCELLED' && order.prepaidVnd - (order.cancellationFeeVnd || 0) > 0,
    );
    const refunded = new Set(
      (
        await MoneyOperationModel.findAll({
          where: { purpose: 'purchase_refund', entityId: owed.map((order) => order.id), status: 'completed' },
          attributes: ['entityId'],
        })
      ).map((row) => row.entityId),
    );
    const returning = new Set(returns.filter((row) => row.status === 'REQUESTED').map((row) => row.orderId));
    const open = orders
      .filter(
        (order) =>
          (order.status !== 'CANCELLED' && order.cancelRequest?.status === 'PENDING') ||
          returning.has(order.id) ||
          (owed.includes(order) && !refunded.has(order.id)),
      )
      .map((order) => order.id);
    return { listed: orders.map((order) => order.id), open };
  }

  // Tells the customer that their order was cancelled, why, and what happens to their money.
  private async notifyCancelled(order: OrderModel, transaction: Transaction) {
    const reason = order.cancelReason || '';
    // No automatic deposit forfeiture; actual refunds require review and provider confirmation.
    const feeVnd = isCustomerSideCancellation(order) ? cancellationFeeVnd(order) : 0;
    await order.update({ cancellationFeeVnd: feeVnd }, { transaction });
    const refundVnd = order.prepaidVnd - feeVnd;
    const refund = refundVnd > 0;
    // Refund to source: when payOS reported the single account that paid, the background job refunds it there.
    // Otherwise the customer names the account in the order (a refund request) and Finance approves it.
    const { default: MoneyOperationsService, sendsAutomatically } =
      require('./MoneyOperationsService') as typeof import('./MoneyOperationsService');
    const toSource =
      refund &&
      feeVnd === 0 &&
      (await new MoneyOperationsService().sourceFor('purchase_refund', order.id, refundVnd, transaction)).ok;
    await new NotificationDispatchService().notifyCustomer(
      {
        userId: order.userId,
        kind: 'order_cancelled',
        entityId: order.id,
        dedupeKey: `order:${order.id}:cancelled`,
        details: { orderCode: transferMemo(order.id), reason, by: order.cancelledBy, refundVnd, feeVnd },
        email: {
          subject: `Đơn hàng #${transferMemo(order.id)} đã được huỷ`,
          body: renderOrderCancelledEmail({
            orderCode: transferMemo(order.id),
            reasonText:
              reason === 'payment_timeout'
                ? 'Quá thời hạn thanh toán đơn hàng'
                : order.cancelNote || 'Theo yêu cầu huỷ đơn',
            feeVnd,
            refundVnd,
            prepaidVnd: order.prepaidVnd,
            askForAccount: refund && !toSource,
          }),
        },
      },
      transaction,
    );
    if (refund) {
      // Staff must not also transfer by hand. Say what the system will really do with this refund: the same switch,
      // payout channel and limit decide it.
      const next = !toSource
        ? 'Khách được mời gửi Yêu cầu hoàn tiền kèm tài khoản nhận trong đơn; khi có, duyệt ở Tài chính → Hoàn tiền (người duyệt khác người lập yêu cầu).'
        : sendsAutomatically(refundVnd)
          ? 'Hệ thống tự hoàn về đúng tài khoản đã thanh toán trong khoảng 1 phút nếu còn hạn mức tự động trong ngày; hết hạn mức thì lệnh chờ duyệt ở Tài chính → Hoàn tiền.\nKHÔNG chuyển khoản tay.'
          : 'Hệ thống tạo lệnh hoàn về đúng tài khoản đã thanh toán nhưng KHÔNG tự gửi (vượt hạn mức mỗi lệnh, hoàn tự động đang tắt, hoặc chưa có payOS Chi hộ).\nVào Tài chính → Hoàn tiền để duyệt và gửi. KHÔNG chuyển khoản tay ngoài hệ thống.';
      await new NotificationDispatchService().alertAdmins(
        {
          kind: 'refund_due',
          orderId: order.id,
          dedupeKey: `order:${order.id}:refund-due`,
          title: 'Đơn đã huỷ, cần hoàn tiền',
          content: `Mã đơn: ${transferMemo(order.id)}\nĐã thu: ${order.prepaidVnd} VND\nKhoản khấu trừ đã duyệt: ${feeVnd} VND\nCần hoàn: ${refundVnd} VND\n${next}\nXem đơn: ${adminOrderUrl(order.id)}`,
        },
        transaction,
      );
    }
  }

  // Cancellations the system makes (src/shared/cancellation.ts): an unpaid order past its deadline, or a customer's
  // request staff did not answer in time. A waybill still waiting for pickup is cancelled with the carrier first.
  async systemCancel(orderId: number, reason: 'payment_timeout' | 'customer_request', note: string) {
    const current = await OrderModel.findByPk(orderId);
    if (!current || current.prepaidVnd > 0) return false;
    // Every parcel's waybill: none may have been picked up.
    const shipments = await OrderShipmentModel.findAll({
      where: { orderId, status: ACTIVE_SHIPMENT_STATUSES as unknown as string[] },
    });
    if (shipments.some((shipment) => PICKED_UP_STATUSES.includes(shipment.status))) return false;
    if (shipments.length) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
      const { default: FulfillmentService } = require('./FulfillmentService') as typeof import('./FulfillmentService');
      for (const shipment of shipments)
        await new FulfillmentService().cancelShipment(null, shipment.id, {
          reason: `Huỷ tự động: ${note}`,
        });
    }
    let cancelled = false;
    await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const order = await OrderModel.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!order || order.status !== 'PROCESSING') return;
      if (order.prepaidVnd > 0) return; // paid meanwhile
      await this.changeStatus(order, 'CANCELLED', transaction, order.createdByUserId ?? order.userId ?? undefined);
      await order.update(
        {
          cancelReason: reason,
          cancelNote: note,
          cancelledBy: 'system',
          cancelledAt: new Date(),
          ...(order.cancelRequest?.status === 'PENDING'
            ? {
                cancelRequest: {
                  ...order.cancelRequest,
                  status: 'APPROVED' as const,
                  decidedAt: new Date().toISOString(),
                  decidedByUserId: null,
                  decisionNote: note,
                },
              }
            : {}),
        },
        { transaction },
      );
      await this.notifyCancelled(order, transaction);
      cancelled = true;
    });
    new NotificationDispatchService().dispatchSoon();
    return cancelled;
  }

  async getForUser(userId: number, orderId: number) {
    const order = await OrderModel.findOne({ where: { id: orderId, userId }, include: [itemsInclude] });
    if (!order) throw HttpError.notFound('Không tìm thấy đơn hàng.');
    order.setDataValue('benefitSnapshot', publicBenefitSnapshot(order.benefitSnapshot));
    order.setDataValue('paymentPurpose', order.paymentPlan === 'deposit' ? 'PURCHASE_DEPOSIT' : 'PURCHASE_PAYMENT');
    order.setDataValue('transferInstructions', this.transferInstructions(order));
    order.setDataValue('shipments', await this.shipments(orderId));
    const { refunds, refundToSource } = await this.customerRefunds(order);
    order.setDataValue('refunds', refunds);
    order.setDataValue('refundToSource', refundToSource);
    // A cancelled order has no handover: its pickup code is not shown anywhere.
    if (order.status === 'CANCELLED') order.setDataValue('handoverCode', null);
    order.setDataValue(
      'prepayments',
      await OrderPrepaymentModel.findAll({
        where: { orderId },
        attributes: ['id', 'kind', 'amountVnd', 'createdAt'],
        order: [['id', 'ASC']],
      }),
    );
    return order;
  }

  // A cancelled order's refund records as its customer sees them: amount, status and, for a refund to the paying
  // account, that account masked. The receiving details a person typed and the review history stay staff-only.
  // `refundToSource`: payOS reported the single account that paid, so the shop refunds it there by itself and the
  // customer is not asked for an account.
  private async customerRefunds(order: OrderModel) {
    if (order.status !== 'CANCELLED') return { refunds: [], refundToSource: false };
    const rows = await MoneyOperationModel.findAll({
      where: { purpose: 'purchase_refund', entityId: order.id },
      order: [['id', 'DESC']],
    });
    const { default: MoneyOperationsService } =
      require('./MoneyOperationsService') as typeof import('./MoneyOperationsService');
    const refundToSource =
      !rows.length &&
      order.prepaidVnd > 0 &&
      !(order.cancellationFeeVnd || 0) &&
      (await new MoneyOperationsService().sourceFor('purchase_refund', order.id, order.prepaidVnd)).ok;
    const refunds = rows.map((row) => ({
      id: row.id,
      status: row.status,
      amountVnd: Number(row.amountVnd),
      createdAt: row.createdAt,
      completedAt: row.completedAt,
      details: {
        ...(row.details.source ? { source: row.details.source } : {}),
        // payOS refused the transfer: the shop still owes it (shown instead of "rejected").
        ...(row.status === 'rejected' && ['FAILED', 'CANCELLED'].includes(row.details.payout?.state || '')
          ? { payoutFailed: true }
          : {}),
      },
    }));
    return { refunds, refundToSource };
  }

  async shipments(orderId: number) {
    const rows = await OrderShipmentModel.findAll({
      where: { orderId },
      order: [['id', 'ASC']],
      attributes: { exclude: ['requestKey', 'createdByUserId'] },
    });
    const events = await OrderShipmentEventModel.findAll({
      where: { shipmentId: rows.map((row) => row.id) },
      attributes: ['id', 'shipmentId', 'status', 'applied', 'reason', 'carrierStatus', 'createdAt'],
      order: [['id', 'ASC']],
    });
    return rows.map((row) => {
      const atShop = ['CREATED', 'AWAITING_PICKUP'].includes(row.status);
      const shown: { id: number; status: string; applied: boolean; reason: string | null; createdAt: Date }[] = [];
      let lastApplied: string | undefined;
      for (const event of events.filter((item) => item.shipmentId === row.id)) {
        // Events are append-only: a SuperAI acceptance (23) recorded as IN_TRANSIT before it meant "awaiting pickup"
        // reads as awaiting pickup while the parcel is still at the shop, so admin and customer see the same state.
        const status =
          atShop && event.carrierStatus === SUPERAI_ACCEPTED_STATUS && event.status === 'IN_TRANSIT'
            ? 'AWAITING_PICKUP'
            : event.status;
        // The carrier repeating the state it already reported is one step, not two.
        if (event.applied && status === lastApplied) continue;
        if (event.applied) lastApplied = status;
        shown.push({ id: event.id, status, applied: event.applied, reason: event.reason, createdAt: event.createdAt });
      }
      return { ...row.get({ plain: true }), events: shown };
    });
  }

  // Where and how much to transfer while an order's upfront payment is outstanding; null otherwise. The receiving
  // account comes from SHOP_BANK_* (web only); without it the customer is told the shop will send the details. With
  // payOS the order page shows the payment QR instead (its account is the one payOS pays into).
  private transferInstructions(order: OrderModel) {
    if (paymentsEnabled()) return null;
    if (!order.paymentPlan || order.status !== 'PROCESSING' || order.prepaidVnd >= order.upfrontDueVnd) return null;
    return {
      amountVnd: order.upfrontDueVnd - order.prepaidVnd,
      memo: transferMemo(order.id),
      account: shopBankAccount(),
    };
  }

  // Records a verified upfront transfer (`receipt`) for a checkout payment plan, or its refund after a prepaid order
  // was cancelled. Append-only; one of each per order; the bank reference is unique across every money ledger.
  // A payment the provider verified (payOS webhook or a server-side status check) instead of staff, for the order's
  // own customer, inside the provider settlement's transaction.
  async recordProviderPrepayment(
    orderId: number,
    customerId: number,
    data: Record<string, unknown>,
    provider: string,
    transaction: Transaction,
    atPlacement = false,
  ) {
    await this.applyPrepayment(orderId, customerId, data, { provider, transaction, atPlacement });
  }

  async recordPrepayment(orderId: number, actorUserId: number, data: Record<string, unknown>) {
    if (data.kind === 'refund') {
      const { default: MoneyOperationsService } =
        require('./MoneyOperationsService') as typeof import('./MoneyOperationsService');
      await new MoneyOperationsService().request('purchase_refund', orderId, actorUserId, data);
      return this.getAdmin(orderId);
    }
    await this.applyPrepayment(orderId, actorUserId, data, {});
    new NotificationDispatchService().dispatchSoon();
    if (data.kind !== 'refund') OrderService.afterUpfrontPayment(orderId);
    return this.getAdmin(orderId);
  }

  private async applyPrepayment(
    orderId: number,
    actorUserId: number,
    data: Record<string, unknown>,
    options: { provider?: string; transaction?: Transaction; atPlacement?: boolean },
  ) {
    const kind = data.kind as OrderPrepaymentKind;
    const externalReference = asTrimmedString(data.externalReference).toUpperCase();
    const reason = asTrimmedString(data.reason),
      amountVnd = data.amountVnd;
    if (
      !['receipt', 'topup', 'refund'].includes(kind) ||
      !/^[A-Z0-9:_.-]{8,128}$/.test(externalReference) ||
      !reason ||
      reason.length > 1000 ||
      data.moneyVerified !== true ||
      typeof amountVnd !== 'number' ||
      !Number.isSafeInteger(amountVnd) ||
      amountVnd < 1
    )
      throw HttpError.badRequest('Verify the actual transfer amount, bank reference and reason.');
    const work = async (transaction: Transaction) => {
      if (!options.provider) {
        const actor = await UserModel.findByPk(actorUserId, { transaction });
        if (!actor?.isActive || actor.role !== 'ADMIN') throw HttpError.forbidden();
      }
      await MoneyReferenceService.lock(externalReference, 'order_prepayment', transaction);
      const order = await OrderModel.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!order) throw HttpError.notFound();
      if (options.provider && order.userId !== actorUserId) throw HttpError.forbidden();
      const existing = await OrderPrepaymentModel.findOne({ where: { externalReference }, transaction });
      if (existing) {
        if (existing.orderId !== orderId || existing.kind !== kind || existing.amountVnd !== amountVnd)
          throw HttpError.conflict('This bank reference belongs to another transfer.', 'PAYMENT_REFERENCE_REUSED');
        return;
      }
      if (!order.paymentPlan) throw HttpError.conflict('This order has no checkout payment plan.');
      if (kind !== 'topup' && (await OrderPrepaymentModel.findOne({ where: { orderId, kind }, transaction })))
        throw HttpError.conflict(
          kind === 'receipt' ? 'The upfront transfer is already recorded.' : 'The refund is already recorded.',
        );
      if (kind === 'topup') {
        // An additional verified transfer before the waybill exists; the COD is computed from it when the waybill is
        // created. After a waybill, the carrier's COD is fixed (open decision 8: no top-ups after a waybill).
        if (order.status !== 'PROCESSING' || order.prepaidVnd < order.upfrontDueVnd || order.prepaidVnd < 1)
          throw HttpError.conflict('Record the upfront transfer first; top-ups are possible only before shipping.');
        if (
          await OrderShipmentModel.findOne({
            where: { orderId, status: ACTIVE_SHIPMENT_STATUSES as unknown as string[] },
            transaction,
          })
        )
          throw HttpError.conflict(
            'The waybill already fixes the COD amount; collect the balance on delivery.',
            'WAYBILL_EXISTS',
          );
        if (order.prepaidVnd + amountVnd > order.total)
          throw HttpError.conflict(
            `The top-up can be at most ${order.total - order.prepaidVnd} VND.`,
            'PREPAYMENT_AMOUNT',
          );
        const prepaidVnd = order.prepaidVnd + amountVnd,
          settled = prepaidVnd === order.total;
        await order.update(
          {
            prepaidVnd,
            paymentSource: settled ? 'BANK_TRANSFER' : 'TRANSFER_PLUS_COD',
            ...(settled ? { paymentStatus: 'PAID', requiresCollectionConfirmation: false } : {}),
          },
          { transaction },
        );
      } else if (kind === 'receipt') {
        if (order.status !== 'PROCESSING')
          throw HttpError.conflict('Only an order awaiting shipment can receive its upfront transfer.');
        if (amountVnd < order.upfrontDueVnd || amountVnd > order.total)
          throw HttpError.conflict(
            `The verified transfer must be between ${order.upfrontDueVnd} and ${order.total} VND.`,
            'PREPAYMENT_AMOUNT',
          );
        const settled = amountVnd === order.total;
        await order.update(
          {
            prepaidVnd: amountVnd,
            paymentSource: settled ? 'BANK_TRANSFER' : 'TRANSFER_PLUS_COD',
            // A full transfer settles the order: no COD to collect on delivery.
            ...(settled ? { paymentStatus: 'PAID', requiresCollectionConfirmation: false } : {}),
          },
          { transaction },
        );
      } else {
        if (order.status !== 'CANCELLED' || order.prepaidVnd < 1)
          throw HttpError.conflict('Only a cancelled order with a verified transfer can be refunded.');
        if (amountVnd !== order.prepaidVnd)
          throw HttpError.conflict('The refund must equal the verified transfer.', 'PREPAYMENT_AMOUNT');
      }
      await OrderPrepaymentModel.create(
        { orderId, actorUserId, kind, amountVnd, externalReference, reason },
        { transaction },
      );
      // The order is confirmed once its deposit is verified: tell the shop (Telegram/admin alert) and the customer.
      // A paid checkout's payment is announced with its order (announcePaidCheckoutOrder), not a second time here.
      if (kind === 'receipt' && !options.atPlacement) await new FulfillmentNotices().depositConfirmed(order, transaction);
    };
    if (options.transaction) await work(options.transaction);
    else await DatabaseProvider.getInstance().transaction(work);
  }

  // Once the deposit or full payment is verified, the SuperAI order is created automatically (FulfillmentService decides
  // whether it applies). Runs after the commit; a failure only raises an admin alert.
  static afterUpfrontPayment(orderId: number) {
    // Required lazily: FulfillmentService itself depends on OrderService.
    // eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
    const { default: FulfillmentService } = require('./FulfillmentService') as typeof import('./FulfillmentService');
    void new FulfillmentService()
      .autoCreateShipment(orderId)
      .catch((error: unknown) => Logger.ERROR(`Automatic waybill for order ${orderId} failed:`, error));
  }

  // Puts the stock back and releases the coupon use of a cancelled order.
  private async restoreInventory(order: OrderModel, transaction: Transaction, keepReserved = false) {
    const items = await OrderItemModel.findAll({ where: { orderId: order.id }, transaction });
    for (const item of items) {
      const product = await ProductModel.findByPk(item.productId, { transaction, lock: transaction.LOCK.UPDATE });
      if (product) {
        await product.update(
          {
            stock: product.stock + (keepReserved ? 0 : item.quantity),
            sold: Math.max(0, product.sold - item.quantity),
          },
          { transaction },
        );
      }
    }
    await new PromotionService().release(order, transaction);
    if (order.couponCode) {
      await CouponModel.update(
        { reservedOrderId: null },
        { where: { code: order.couponCode, source: 'loyalty', reservedOrderId: order.id }, transaction },
      );
      await CouponModel.decrement('usageCount', {
        where: { code: order.couponCode, source: { [Op.ne]: 'loyalty' }, usageCount: { [Op.gt]: 0 } },
        transaction,
      });
      if (order.discount > 0)
        await CouponModel.decrement('budgetUsedVnd', {
          by: Math.max(
            0,
            order.discount -
              (Number((order.benefitSnapshot?.rank as { discountVnd?: number } | undefined)?.discountVnd || 0) || 0),
          ),
          where: {
            code: order.couponCode,
            budgetVnd: { [Op.ne]: null },
            budgetUsedVnd: {
              [Op.gte]: Math.max(
                0,
                order.discount -
                  (Number((order.benefitSnapshot?.rank as { discountVnd?: number } | undefined)?.discountVnd || 0) ||
                    0),
              ),
            },
          },
          transaction,
        });
    }
  }

  // Also used by FulfillmentService (carrier events, in-person handover) inside its own transaction.
  async changeStatus(order: OrderModel, nextStatus: OrderStatus, transaction: Transaction, actorUserId?: number) {
    if (!TRANSITIONS[order.status].includes(nextStatus)) {
      throw HttpError.badRequest(
        `Không thể chuyển đơn hàng từ "${STATUS_LABELS[order.status]}" sang "${STATUS_LABELS[nextStatus]}".`,
      );
    }
    // A checkout payment plan ships only after its deposit or full transfer is verified.
    if (nextStatus === 'SHIPPED' && order.paymentPlan && order.prepaidVnd < order.upfrontDueVnd)
      throw HttpError.conflict(
        'Verify the customer’s upfront transfer before shipping this order.',
        'PREPAYMENT_REQUIRED',
      );
    const reservation = await ReservationModel.findOne({
      where: { orderId: order.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (reservation && !actorUserId)
      throw HttpError.badRequest('An identified actor is required to change a reservation order.');
    if (nextStatus === 'CANCELLED') {
      await this.restoreInventory(order, transaction, false);
      if (reservation) {
        await reservation.update({ status: 'cancelled', inventoryAllocated: false }, { transaction });
        await ReservationEventModel.create(
          {
            reservationId: reservation.id,
            actorUserId,
            action: 'order_cancelled',
            reason:
              'Unshipped order cancelled; stock released once. Transferred deposit remains on the linked order for refund reconciliation, not a new hold.',
            details: { orderId: order.id },
          },
          { transaction },
        );
      }
    }
    if (
      nextStatus === 'DELIVERED' &&
      reservation &&
      (order.paymentStatus === 'PAID' || !order.requiresCollectionConfirmation)
    ) {
      await reservation.update({ status: 'completed' }, { transaction });
      await ReservationEventModel.create(
        {
          reservationId: reservation.id,
          actorUserId,
          action: 'completed',
          reason: 'The linked order was delivered and its COD balance was collected.',
          details: { orderId: order.id },
        },
        { transaction },
      );
    }
    // Delivery does not prove remittance. Preserve the old semantics only for retained orders.
    // A COD balance (requiresCollectionConfirmation) stays PENDING until recordCollection books the verified
    // remittance; that step then finalizes the voucher, promotions and loyalty points like the branch below.
    const delivered = nextStatus === 'DELIVERED';
    const settledOnDelivery = delivered && !order.requiresCollectionConfirmation;
    // Shipping or handing over an order the shop never confirmed confirms it.
    const confirming = (nextStatus === 'SHIPPED' || delivered) && !order.confirmedAt;
    await order.update(
      {
        status: nextStatus,
        ...(confirming ? { confirmedAt: new Date(), confirmedByUserId: actorUserId ?? null } : {}),
        ...(delivered
          ? {
              ...(settledOnDelivery ? { paymentStatus: 'PAID' } : {}),
              deliveredAt: order.deliveredAt || new Date(),
            }
          : {}),
      },
      { transaction },
    );
    order.status = nextStatus;
    if (delivered) order.deliveredAt = order.deliveredAt || new Date();
    if (settledOnDelivery) order.paymentStatus = 'PAID';
    if (delivered && order.paymentStatus === 'PAID') {
      if (order.couponCode)
        await CouponModel.update(
          { usedAt: new Date(), usageCount: 1, reservedOrderId: null },
          { where: { code: order.couponCode, source: 'loyalty', reservedOrderId: order.id }, transaction },
        );
      await new PromotionService().finalize(order, transaction);
      await new LoyaltyService().reconcileOrder(order, actorUserId || order.userId, transaction);
    }
    // Orders with a delivery workflow tell the customer through their waybill (delivered) or handover email; a second
    // "delivered" email here would repeat it (MU960 got both, 2026-12-13).
    if (delivered && !order.fulfillmentMethod) {
      try {
        const emailHtml = renderServiceNoticeEmail({
          badge: 'Giao hàng thành công',
          title: `Đơn hàng #${transferMemo(order.id)} đã được giao thành công`,
          message: `Đơn hàng #${transferMemo(order.id)} của bạn đã được giao hoàn tất. Bạn có thể kiểm tra sản phẩm và gửi đánh giá để nhận tới +40 điểm thưởng tích lũy (Model Universe Rewards).`,
          details: [
            { label: 'Mã đơn hàng', value: `#${transferMemo(order.id)}`, isHighlight: true },
            { label: 'Trạng thái', value: 'Đã giao hàng' },
            { label: 'Tổng thanh toán', value: `${(order.total || 0).toLocaleString('vi-VN')}&nbsp;₫` },
          ],
          actionButton: {
            text: 'Đánh giá sản phẩm nhận điểm thưởng',
            url: `${shopPublicUrl()}/vi/user-profile?section=orders`,
          },
          note: 'Cảm ơn bạn đã tin tưởng mua sắm tại Model Universe. Mọi thắc mắc hoặc cần hỗ trợ bảo hành / đổi trả xin vui lòng liên hệ hotline: 0373725104.',
        });
        if (order.userId) {
          await new NotificationDispatchService().notifyCustomer(
            {
              userId: order.userId,
              kind: 'order_delivered',
              entityId: order.id,
              dedupeKey: `email-delivered:${order.id}`,
              details: { orderId: order.id },
              email: {
                subject: `Đơn hàng #${transferMemo(order.id)} đã được giao thành công`,
                body: emailHtml,
              },
            },
            transaction,
          );
        }
      } catch (err) {
        Logger.WARN(`Failed to dispatch delivered email for order ${order.id}:`, err);
      }
    }

    // Orders with a delivery workflow tell the customer through their waybill events (no second "shipped" email).
    if (nextStatus === 'SHIPPED' && !order.fulfillmentMethod) {
      try {
        const shipments = await this.shipments(order.id);
        const trackingNumber = shipments?.[0]?.trackingNumber || shipments?.[0]?.carrierCode || `MU-SHIP-${order.id}`;
        const carrierName = shipments?.[0]?.carrierName || shipments?.[0]?.carrier || 'GHN Express (Giao Hàng Nhanh)';
        const emailHtml = renderShipmentEmail({
          orderCode: String(order.id),
          trackingNumber,
          carrierName,
          customerName: order.recipientName || 'Quý khách',
          trackingUrl: `${shopPublicUrl()}/vi/user-profile?section=orders`,
          orderUrl: `${shopPublicUrl()}/vi/user-profile?section=orders`,
          codAmountVnd: order.paymentStatus === 'PAID' ? 0 : order.total,
        });
        if (order.userId) {
          await new NotificationDispatchService().notifyCustomer(
            {
              userId: order.userId,
              kind: 'order_shipped',
              entityId: order.id,
              dedupeKey: `email-shipped:${order.id}`,
              details: { orderId: order.id, trackingNumber },
              email: {
                subject: `Đơn hàng #${order.id} đang trên đường giao đến bạn!`,
                body: emailHtml,
              },
            },
            transaction,
          );
        }
      } catch (err) {
        Logger.WARN(`Failed to dispatch shipment email for order ${order.id}:`, err);
      }
    }
  }

  // The customer's cancellation (src/shared/cancellation.ts): with a reason; at once when nothing was paid and no
  // waybill exists, otherwise as a request staff decide (refund, carrier cancellation); never once picked up.
  async cancelForUser(userId: number, orderId: number, data: Record<string, unknown> = {}) {
    const { reason, note } = cancelReasonOf(data, CUSTOMER_CANCEL_REASONS);
    const notices = new NotificationDispatchService();
    await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const order = await OrderModel.findOne({
        where: { id: orderId, userId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!order) throw HttpError.notFound('Không tìm thấy đơn hàng.');
      if (order.status === 'SHIPPED')
        throw HttpError.conflict(
          'Đơn đã được giao cho đơn vị vận chuyển. Bạn có thể từ chối nhận hàng hoặc yêu cầu trả hàng sau khi nhận.',
          'ORDER_IN_TRANSIT',
        );
      if (order.status !== 'PROCESSING')
        throw HttpError.conflict('Chỉ có thể huỷ đơn hàng đang xử lý.', 'ORDER_NOT_CANCELLABLE');
      if (order.cancelRequest?.status === 'PENDING')
        throw HttpError.conflict('Yêu cầu huỷ của bạn đang chờ cửa hàng xử lý.', 'CANCEL_REQUEST_PENDING');
      const shipments = await OrderShipmentModel.findAll({
        where: { orderId, status: ACTIVE_SHIPMENT_STATUSES as unknown as string[] },
        transaction,
      });
      const shipment = shipments[0];
      if (shipments.some((row) => PICKED_UP_STATUSES.includes(row.status)))
        throw HttpError.conflict(
          'Đơn vị vận chuyển đã lấy hàng. Bạn có thể từ chối nhận hàng hoặc yêu cầu trả hàng sau khi nhận.',
          'ORDER_IN_TRANSIT',
        );
      // A checkout prepayment must be refunded by staff; reservation money stays with its reservation.
      const refundDue = order.prepaidVnd > 0;
      if (!refundDue && !shipment) {
        await this.changeStatus(order, 'CANCELLED', transaction, userId);
        await order.update(
          { cancelReason: reason, cancelNote: note, cancelledBy: 'customer', cancelledAt: new Date() },
          { transaction },
        );
        return;
      }
      // Money to refund or a waybill to cancel with the carrier: staff decide.
      const request: CancelRequest = {
        reason: reason as CustomerCancelReason,
        note,
        requestedAt: new Date().toISOString(),
        status: 'PENDING',
      };
      await order.update({ cancelRequest: request }, { transaction });
      await notices.alertAdmins(
        {
          kind: 'cancel_requested',
          orderId,
          dedupeKey: `order:${orderId}:cancel-request:${request.requestedAt}`,
          title: 'Khách yêu cầu huỷ đơn',
          content: [
            `Mã đơn: ${transferMemo(orderId)}`,
            `Lý do: ${reason}${note ? ` – ${note}` : ''}`,
            `Đã thanh toán: ${order.prepaidVnd} VND`,
            shipment
              ? `Vận đơn: ${shipments.map((row) => `${row.carrierName || row.carrier} ${row.carrierCode || row.trackingNumber || ''}`).join(', ')}`
              : null,
            `Xem đơn: ${adminOrderUrl(orderId)}`,
          ]
            .filter(Boolean)
            .join('\n'),
        },
        transaction,
      );
    });
    notices.dispatchSoon();
    return this.getForUser(userId, orderId);
  }

  // The shop's alert for a new order: who, how much, how it is paid and delivered, and what staff do next.
  static async alertNewOrder(order: OrderModel) {
    const items = (order.getDataValue('items') || []) as OrderItemModel[];
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    const waitingTransfer = order.prepaidVnd < order.upfrontDueVnd;
    const payment = waitingTransfer
      ? `Chờ khách chuyển khoản ${formatVND(order.upfrontDueVnd)}`
      : order.prepaidVnd >= order.total
        ? 'Đã thanh toán đủ'
        : order.prepaidVnd > 0
          ? `Đã cọc ${formatVND(order.prepaidVnd)}, thu COD ${formatVND(order.total - order.prepaidVnd)}`
          : `COD ${formatVND(order.total)}`;
    const notices = new NotificationDispatchService();
    await notices.alertAdmins({
      kind: 'order_placed',
      orderId: order.id,
      dedupeKey: `order:${order.id}:placed-alert`,
      title: `Đơn mới #${transferMemo(order.id)} · ${formatVND(order.total)}`,
      content: [
        `Khách: ${order.recipientName || 'Khách hàng'}${order.phone ? ` · ${order.phone}` : ''}`,
        `${count} mô hình: ${items
          .slice(0, 3)
          .map((item) => item.productName)
          .filter(Boolean)
          .join(', ')}${items.length > 3 ? '…' : ''}`,
        `Thanh toán: ${payment}`,
        `Nhận hàng: ${order.fulfillmentMethod === 'DIRECT_MEETING' ? 'tại showroom' : 'giao tận nơi'}`,
        waitingTransfer ? 'Xác nhận đơn sau khi nhận đủ tiền.' : 'Việc tiếp theo: kiểm tra và xác nhận đơn.',
        `Xem đơn: ${adminOrderUrl(order.id)}`,
      ].join('\n'),
    });
    notices.dispatchSoon();
  }

  // Staff confirm orders (owner request 2026-12-02, as on TikTok Shop): a new order waits in "Chờ xác nhận" while the
  // customer already sees it being prepared and its stock is held; confirming is what lets the waybill be made
  // (automatically for a paid courier order, right after this). An order still waiting for its upfront transfer, with
  // a cancellation request open, or no longer in progress cannot be confirmed. Confirming twice changes nothing.
  async confirm(orderIds: number[], actorUserId: number) {
    const ids = [...new Set(orderIds.filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 100);
    if (!ids.length) throw HttpError.badRequest('Chọn ít nhất một đơn hàng để xác nhận.');
    const confirmed: number[] = [];
    const refused: { id: number; reason: string }[] = [];
    for (const id of ids) {
      try {
        await DatabaseProvider.getInstance().transaction(async (transaction) => {
          const order = await OrderModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
          if (!order) throw HttpError.notFound('Không tìm thấy đơn hàng.');
          if (order.confirmedAt) return;
          if (order.status !== 'PROCESSING') throw HttpError.conflict('Đơn không còn ở trạng thái đang xử lý.');
          if (order.cancelRequest?.status === 'PENDING')
            throw HttpError.conflict('Khách đang yêu cầu huỷ đơn: hãy xử lý yêu cầu huỷ trước.');
          if (order.prepaidVnd < order.upfrontDueVnd)
            throw HttpError.conflict('Đơn chưa nhận đủ tiền khách phải chuyển trước.');
          await order.update({ confirmedAt: new Date(), confirmedByUserId: actorUserId }, { transaction });
        });
        confirmed.push(id);
      } catch (error) {
        refused.push({ id, reason: (error as Error).message });
      }
    }
    for (const id of confirmed) OrderService.afterUpfrontPayment(id);
    return { confirmed, refused };
  }

  // Staff turn down a customer's cancellation request (the order goes on as planned; the customer is told why).
  async rejectCancelRequest(orderId: number, actorUserId: number, data: Record<string, unknown>) {
    const note = asTrimmedString(data.note);
    if (note.length < CANCEL_NOTE_MIN || note.length > CANCEL_NOTE_MAX)
      throw HttpError.badRequest(
        'Explain to the customer why the order cannot be cancelled.',
        undefined,
        'CANCEL_REASON_REQUIRED',
      );
    const notices = new NotificationDispatchService();
    await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const actor = await UserModel.findByPk(actorUserId, { transaction });
      if (!actor?.isActive || actor.role !== 'ADMIN') throw HttpError.forbidden();
      const order = await OrderModel.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!order) throw HttpError.notFound();
      if (order.cancelRequest?.status !== 'PENDING')
        throw HttpError.conflict('There is no pending cancellation request.');
      await order.update(
        {
          cancelRequest: {
            ...order.cancelRequest,
            status: 'REJECTED',
            decidedAt: new Date().toISOString(),
            decidedByUserId: actorUserId,
            decisionNote: note,
          },
        },
        { transaction },
      );
      await notices.notifyCustomer(
        {
          userId: order.userId,
          kind: 'order_cancel_rejected',
          entityId: orderId,
          dedupeKey: `order:${orderId}:cancel-rejected:${order.cancelRequest.requestedAt}`,
          details: { orderCode: transferMemo(orderId), note },
          email: {
            subject: `Yêu cầu huỷ đơn #${transferMemo(orderId)} chưa được chấp thuận`,
            body: renderServiceNoticeEmail({
              badge: 'Yêu cầu huỷ đơn',
              title: `Yêu cầu huỷ đơn #${transferMemo(orderId)} chưa được chấp thuận`,
              subtitle: 'Thông báo phản hồi từ bộ phận quản trị đơn hàng Model Universe.',
              message: `Cửa hàng chưa thể chấp thuận yêu cầu huỷ đơn #${transferMemo(orderId)} của bạn với lý do: <strong>${note}</strong>.`,
              details: [
                { label: 'Mã đơn hàng', value: `#${transferMemo(orderId)}`, isHighlight: true },
                { label: 'Lý do từ chối', value: note },
              ],
              actionButton: {
                text: 'Xem chi tiết đơn hàng',
                url: `${shopPublicUrl()}/vi/user-profile?section=orders`,
              },
              note: 'Nếu cần giải đáp thêm, vui lòng phản hồi email này hoặc liên hệ hotline Model Universe 0373725104.',
            }),
          },
        },
        transaction,
      );
    });
    notices.dispatchSoon();
    return this.getAdmin(orderId);
  }

  async listAdmin({ status, channel, attention, q, limit, offset, sortKey, sortDirection }: OrderListQuery) {
    const conditions: WhereOptions[] = [];
    const channels = (Array.isArray(channel) ? channel : channel ? [channel] : []).filter((value) =>
      ['WEBSITE', 'COUNTER', 'ASSISTED'].includes(value),
    );
    if (channels.length) conditions.push({ salesChannel: { [Op.in]: channels } });
    const statuses = (Array.isArray(status) ? status : status ? [status] : []).filter((value) =>
      STATUSES.includes(value as OrderStatus),
    );
    if (statuses.length) conditions.push({ status: { [Op.in]: statuses } });
    if (attention === 'unpaid') conditions.push(literal(`${orderOutstandingSql('OrderModel')} > 0`));
    if (attention === 'to_confirm') conditions.push(literal(TO_CONFIRM_SQL('"OrderModel"')));
    if (attention === 'cancellation')
      conditions.push(
        literal(`"OrderModel".status <> 'CANCELLED' AND "OrderModel"."cancelRequest"->>'status' = 'PENDING'`),
      );
    const search = asTrimmedString(q);
    if (search) {
      const id = toInteger(search.replace(/^#/, ''));
      conditions.push({
        [Op.or]: [
          ...(id ? [{ id }] : []),
          foldedContains(col('OrderModel.recipientName'), search),
          { phone: { [Op.iLike]: containsPattern(search.replace(/[\s.-]/g, '')) } },
          { '$user.email$': { [Op.iLike]: containsPattern(search) } },
        ],
      });
    }
    const column = sortKey && SORTABLE_COLUMNS.includes(sortKey) ? sortKey : 'createdAt';
    const result = await OrderModel.findAndCountAll({
      attributes: { include: [[literal(orderOutstandingSql('OrderModel')), 'outstandingVnd']] },
      where: { [Op.and]: conditions },
      include: [userInclude],
      order: [[column, sortDirection === 'asc' ? 'ASC' : 'DESC']],
      limit,
      offset,
      distinct: true,
      // The search condition on the joined user email must be in the main query.
      subQuery: false,
    });
    for (const row of result.rows) row.setDataValue('outstandingVnd', Number(row.getDataValue('outstandingVnd')));
    return result;
  }

  async getAdmin(orderId: number) {
    const order = await OrderModel.findByPk(orderId, { include: [itemsInclude, userInclude] });
    if (!order) throw HttpError.notFound('Không tìm thấy đơn hàng.');
    order.setDataValue('collectionReceipt', await OrderReceiptModel.findOne({ where: { orderId } }));
    order.setDataValue(
      'prepayments',
      await OrderPrepaymentModel.findAll({ where: { orderId }, order: [['id', 'ASC']] }),
    );
    order.setDataValue('paymentPurpose', order.paymentPlan === 'deposit' ? 'PURCHASE_DEPOSIT' : 'PURCHASE_PAYMENT');
    order.setDataValue('transferInstructions', this.transferInstructions(order));
    order.setDataValue('shipments', await this.shipments(orderId));
    order.setDataValue('notifications', await new NotificationDispatchService().listForOrder(orderId));
    return order;
  }

  async confirmCollection(orderId: number, actorUserId: number, data: Record<string, unknown>) {
    const externalReference = asTrimmedString(data.externalReference).toUpperCase();
    const reason = asTrimmedString(data.reason),
      amountVnd = data.amountVnd;
    if (
      !/^[A-Z0-9:_.-]{8,128}$/.test(externalReference) ||
      !reason ||
      reason.length > 1000 ||
      data.moneyVerified !== true ||
      typeof amountVnd !== 'number' ||
      !Number.isSafeInteger(amountVnd) ||
      amountVnd < 1
    )
      throw HttpError.badRequest('Verify the actual remittance amount, reference and reason.');
    await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const actor = await UserModel.findByPk(actorUserId, { transaction });
      if (!actor?.isActive || actor.role !== 'ADMIN') throw HttpError.forbidden();
      await MoneyReferenceService.lock(externalReference, 'order_receipt', transaction);
      await DatabaseProvider.getInstance().query('SELECT pg_advisory_xact_lock(836207, hashtext(:reference))', {
        transaction,
        replacements: { reference: externalReference },
      });
      const order = await OrderModel.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!order) throw HttpError.notFound();
      await this.recordCollection(order, actorUserId, { amountVnd, externalReference, reason }, transaction);
    });
    return this.getAdmin(orderId);
  }

  // The verified remaining balance of a delivered (or handed-over) order: one append-only receipt, then settlement.
  async recordCollection(
    order: OrderModel,
    actorUserId: number,
    { amountVnd, externalReference, reason }: { amountVnd: number; externalReference: string; reason: string },
    transaction: Transaction,
  ) {
    const orderId = order.id;
    {
      const existing = await OrderReceiptModel.findOne({ where: { externalReference }, transaction });
      if (existing) {
        if (existing.orderId !== orderId || existing.amountVnd !== amountVnd)
          throw HttpError.conflict('This remittance reference belongs to another collection.');
        return;
      }
      if (!order.requiresCollectionConfirmation || order.status !== 'DELIVERED' || order.paymentStatus === 'PAID')
        throw HttpError.conflict('Only an unpaid delivered order can receive a COD collection.');
      if (amountVnd !== order.total - order.prepaidVnd)
        throw HttpError.conflict(
          `Verify receipt of exactly the remaining ${(order.total - order.prepaidVnd).toLocaleString('vi-VN')} VND.`,
        );
      await OrderReceiptModel.create(
        { orderId, confirmedByUserId: actorUserId, amountVnd, externalReference, reason },
        { transaction },
      );
      await order.update({ paymentStatus: 'PAID' }, { transaction });
      const reservation = await ReservationModel.findOne({
        where: { orderId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (reservation && reservation.status !== 'completed') {
        await reservation.update({ status: 'completed' }, { transaction });
        await ReservationEventModel.create(
          {
            reservationId: reservation.id,
            actorUserId,
            action: 'completed',
            reason: 'Delivery and the remaining COD remittance were both verified.',
            details: { orderId, amountVnd, externalReference },
          },
          { transaction },
        );
      }
      if (order.couponCode)
        await CouponModel.update(
          { usedAt: new Date(), usageCount: 1, reservedOrderId: null },
          { where: { code: order.couponCode, source: 'loyalty', reservedOrderId: orderId }, transaction },
        );
      await new PromotionService().finalize(order, transaction);
      await new LoyaltyService().reconcileOrder(order, actorUserId, transaction);
    }
  }

  // Staff status changes. Cancelling needs a staff reason; a waybill still waiting for pickup is cancelled with the
  // carrier first, a picked-up one blocks it. Approving a customer's request is cancelling with `customer_request`.
  async updateStatus(orderId: number, rawStatus: unknown, actorUserId?: number, data: Record<string, unknown> = {}) {
    const nextStatus = asTrimmedString(rawStatus) as OrderStatus;
    if (!STATUSES.includes(nextStatus)) throw HttpError.badRequest('Trạng thái đơn hàng không hợp lệ.');
    const cancel = nextStatus === 'CANCELLED' ? cancelReasonOf(data, STAFF_CANCEL_REASONS) : null;
    if (cancel) {
      if (!actorUserId) throw HttpError.forbidden();
      const shipments = await OrderShipmentModel.findAll({
        where: { orderId, status: ACTIVE_SHIPMENT_STATUSES as unknown as string[] },
      });
      if (shipments.some((shipment) => PICKED_UP_STATUSES.includes(shipment.status)))
        throw HttpError.conflict(
          'The carrier already picked the parcel up: it cannot be cancelled now.',
          'ORDER_IN_TRANSIT',
        );
      // Required lazily: FulfillmentService itself depends on OrderService.
      // eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
      const { default: FulfillmentService } = require('./FulfillmentService') as typeof import('./FulfillmentService');
      for (const shipment of shipments)
        await new FulfillmentService().cancelShipment(actorUserId, shipment.id, {
          reason: `Shop huỷ đơn${cancel.note ? `: ${cancel.note}` : ''}`,
        });
    }
    await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const order = await OrderModel.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!order) throw HttpError.notFound('Không tìm thấy đơn hàng.');
      // A courier order moves with its carrier's events and a showroom order with its recorded handover
      // (FulfillmentService); nobody sets "shipped" or "delivered" on them by hand.
      if (order.fulfillmentMethod && (nextStatus === 'SHIPPED' || nextStatus === 'DELIVERED'))
        throw HttpError.conflict('This order moves on by itself with its waybill or handover.', 'STATUS_AUTOMATIC');
      // A customer's cancel request is answered first: accepting it cancels, refusing it lets the order go on.
      if (!cancel && order.cancelRequest?.status === 'PENDING' && order.status !== nextStatus)
        throw HttpError.conflict('Khách đang yêu cầu huỷ đơn: hãy xử lý yêu cầu huỷ trước.', 'CANCEL_REQUEST_PENDING');
      await this.changeStatus(order, nextStatus, transaction, actorUserId);
      if (cancel)
        await order.update(
          {
            cancelReason: cancel.reason,
            cancelNote: cancel.note,
            cancelledBy: 'staff',
            cancelledAt: new Date(),
            ...(order.cancelRequest?.status === 'PENDING'
              ? {
                  cancelRequest: {
                    ...order.cancelRequest,
                    status: 'APPROVED' as const,
                    decidedAt: new Date().toISOString(),
                    decidedByUserId: actorUserId ?? null,
                    decisionNote: cancel.note,
                  },
                }
              : {}),
          },
          { transaction },
        );
      if (cancel) await this.notifyCancelled(order, transaction);
    });
    if (cancel) new NotificationDispatchService().dispatchSoon();
    return this.getAdmin(orderId);
  }
}

// The in-person handover the customer asks for: place, Vietnam business date (today or later, within 60 days) and slot.
export const validateMeetingRequest = (
  raw: unknown,
  shipping: { address: string; city: string },
  leadHours = DEFAULT_MEETING_LEAD_HOURS,
) => {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const date = asTrimmedString(value.date),
    slot = asTrimmedString(value.slot),
    note = asTrimmedString(value.note) || null;
  const today = vnDate(),
    latest = vnDate(new Date(Date.now() + 60 * 86_400_000));
  const errors: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > latest)
    errors.push('Choose a handover date from today up to 60 days ahead.');
  if (!(MEETING_SLOTS as readonly string[]).includes(slot)) errors.push('Choose a handover time slot.');
  else if (!errors.length && !isMeetingSlotOpen(date, slot as (typeof MEETING_SLOTS)[number], leadHours))
    errors.push(`Choose a time at least ${leadHours} hours from now so the shop can prepare the model.`);
  if ((note?.length || 0) > 500) errors.push('The handover note may be at most 500 characters.');
  if (errors.length)
    throw HttpError.badRequest('Thông tin giao dịch trực tiếp chưa hợp lệ.', errors, 'MEETING_INVALID');
  return { address: shipping.address, city: shipping.city, date, slot: slot as (typeof MEETING_SLOTS)[number], note };
};
