import CustomerProfileService from '../../src/core/server/services/CustomerProfileService';
import crypto from 'crypto';
import { Op } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase, withVerifiedListPrices } from './support/testDb';
import OrderService from '../../src/core/server/services/OrderService';
import FulfillmentService from '../../src/core/server/services/FulfillmentService';
import VoucherService from '../../src/core/server/services/VoucherService';
import CouponService from '../../src/core/server/services/CouponService';
import NotificationDispatchService from '../../src/core/server/services/NotificationDispatchService';
import ConversionService from '../../src/core/server/services/marketing/ConversionService';
import ProductModel from '../../src/core/server/database/client/models/Product.Model';
import ProductDiscountModel from '../../src/core/server/database/client/models/ProductDiscount.Model';
import CouponModel from '../../src/core/server/database/client/models/Coupon.Model';
import UserModel from '../../src/core/server/database/internal/models/User.Model';
import AdminAlertModel from '../../src/core/server/database/client/models/AdminAlert.Model';
import CommerceNotificationModel from '../../src/core/server/database/client/models/CommerceNotification.Model';
import OrderShipmentModel from '../../src/core/server/database/client/models/OrderShipment.Model';
import OrderShipmentEventModel from '../../src/core/server/database/client/models/OrderShipmentEvent.Model';
import { vnDate } from '../../src/shared/fulfillment';
import PaymentGatewayService, { generateProviderOrderCode, setPayOSClient } from '../../src/core/server/services/PaymentGatewayService';
import OrderModel from '../../src/core/server/database/client/models/Order.Model';
import OrderPrepaymentModel from '../../src/core/server/database/client/models/OrderPrepayment.Model';
import CheckoutSessionModel from '../../src/core/server/database/client/models/CheckoutSession.Model';
import CustomerAddressModel from '../../src/core/server/database/client/models/CustomerAddress.Model';
import NotificationDeliveryModel from '../../src/core/server/database/client/models/NotificationDelivery.Model';
import CheckoutService from '../../src/core/server/services/CheckoutService';
import ShipmentPrintService from '../../src/core/server/services/ShipmentPrintService';
import OrderSyncService from '../../src/core/server/services/OrderSyncService';
import ShippingService from '../../src/core/server/services/ShippingService';
import OrderPaymentLinkModel from '../../src/core/server/database/client/models/OrderPaymentLink.Model';
import type { PayOSLike } from '../../src/core/server/services/PaymentGatewayService';

// Without SuperAI credentials (tests disable them) addresses carry their names and waybills are simulated.
const address = {
  provinceCode: '79',
  provinceName: 'Thành phố Hồ Chí Minh',
  districtCode: '760',
  districtName: 'Quận 1',
  communeCode: '26734',
  communeName: 'Phường Bến Thành',
  street: '12 Lê Lợi',
  latitude: 10.7731,
  longitude: 106.7004,
};

// A payOS double: links are recorded, `remote` is what a status check returns, the signature 'valid' verifies.
const fakePayOS = () => {
  const created: Record<string, unknown>[] = [];
  const cancelled: number[] = [];
  const state = {
    remote: { status: 'PENDING', amountPaid: 0, transactions: [] as { reference: string; amount: number }[] },
  };
  const client: PayOSLike = {
    paymentRequests: {
      create: async (data) => {
        created.push(data);
        return {
          checkoutUrl: `https://pay.payos.vn/web/${data.orderCode}`,
          paymentLinkId: `link-${data.orderCode}`,
          status: 'PENDING',
          qrCode: `000201-fixture-${data.orderCode}`,
          bin: '970422',
          accountNumber: 'VQRFIXTURE1',
          accountName: 'MODEL UNIVERSE',
        };
      },
      get: async () => state.remote,
      cancel: async (orderCode: number) => {
        cancelled.push(orderCode);
        return {};
      },
    },
    webhooks: {
      verify: async (body: unknown) => {
        const value = body as { signature: string; data: { orderCode: number; amount: number; reference: string } };
        if (value.signature !== 'valid') throw new Error('bad signature');
        return { ...value.data, code: '00' };
      },
    },
  };
  return { client, created, cancelled, state };
};
const realAutoCreate = FulfillmentService.prototype.autoCreateShipment;

// Deposit orders with SuperAI courier COD or an in-person handover, payOS online payment (QR checkout sessions), and
// voucher rules 4.0 at checkout
// (docs/business/deposit-delivery-specification.md, docs/business/pricing-voucher-specification.md).
describe('deposit delivery and smart vouchers on disposable PostgreSQL', () => {
  let db: Sequelize, product: ProductModel, adminId: number, userId: number, otherId: number;
  let sequence = 0;
  const orders = new OrderService(),
    fulfillment = new FulfillmentService();
  const shipping = {
    recipientName: 'Fixture Collector',
    phone: '0901234567',
    address: '12 Fixture Road',
    city: 'Fixture City',
  };
  const place = (extra: Record<string, unknown>, quantity = 1) =>
    orders.placeOrder(userId, {
      items: [{ productId: product.id, quantity }],
      shipping,
      paymentPlan: 'deposit',
      requestKey: `delivery-${++sequence}-${Date.now()}`,
      ...extra,
    });
  const deposit = (order: { id: number; upfrontDueVnd: number }, amountVnd = order.upfrontDueVnd) =>
    orders.recordPrepayment(order.id, adminId, {
      kind: 'receipt',
      amountVnd,
      externalReference: `DELIVERY-DEP-${order.id}-${++sequence}`,
      reason: 'Fixture verified deposit',
      moneyVerified: true,
    });
  const box = { weightGram: 1200, lengthCm: 40, widthCm: 30, heightCm: 15 };

  beforeAll(async () => {
    jest.spyOn(ConversionService.prototype, 'recordPurchase').mockResolvedValue(undefined as never);
    jest.spyOn(NotificationDispatchService.prototype, 'dispatchSoon').mockReturnValue(undefined);
    // The background waybill after each verified payment is exercised explicitly in the payOS test.
    jest.spyOn(FulfillmentService.prototype, 'autoCreateShipment').mockResolvedValue(null);
    db = await seedTestDatabase();
    await withVerifiedListPrices(db);
    product = (await ProductModel.findOne({
      where: { condition: 'new', isArchived: false, partnerId: null },
      order: [['id', 'ASC']],
    }))!;
    await product.update({ price: 2_000_000, importPrice: 1_500_000, stock: 50, inventoryStatus: 'available' });
    await ProductDiscountModel.destroy({ where: { productId: product.id } });
    [userId, otherId] = (
      await UserModel.findAll({ where: { role: 'USER', isActive: true }, order: [['id', 'ASC']], limit: 2 })
    ).map((user) => user.id);
    adminId = (await UserModel.findOne({ where: { role: 'ADMIN', isActive: true } }))!.id;
  }, 600_000);
  afterAll(() => db.close());

  it('courier COD: fee in the total, deposit on merchandise, waybill only after the deposit, one active waybill, events drive the order', async () => {
    await expect(
      place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: { ...address, districtCode: undefined } }),
    ).rejects.toMatchObject({ code: 'ADDRESS_INCOMPLETE' });
    const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    expect(order.fulfillmentMethod).toBe('COURIER_COD');
    expect(order).toMatchObject({
      provinceCode: '79',
      districtCode: '760',
      communeCode: '26734',
      ward: address.communeName,
      district: address.districtName,
      city: address.provinceName,
      address: address.street,
    });
    expect(order.shippingQuote).toMatchObject({ source: 'estimate', feeVnd: order.shippingFee });
    // The carrier fee is part of the total; the 10% minimum deposit is on the merchandise only.
    expect(order.shippingFee).toBeGreaterThan(0);
    expect(order.total).toBe(2_000_000 + order.shippingFee);
    expect(order.upfrontDueVnd).toBe(200_000);
    const requestKey = crypto.randomUUID();
    await expect(fulfillment.createShipment(adminId, order.id, { requestKey, package: box })).rejects.toMatchObject({
      code: 'PREPAYMENT_REQUIRED',
    });
    await deposit(order);
    expect(await AdminAlertModel.count({ where: { orderId: order.id, kind: 'cod_order_deposited' } })).toBe(1);
    // TC10: missing package dimensions block the waybill.
    await expect(
      fulfillment.createShipment(adminId, order.id, { requestKey, package: { weightGram: 1200 } }),
    ).rejects.toMatchObject({ statusCode: 400 });
    // TC16: an additional verified transfer before the waybill lowers the COD.
    await orders.recordPrepayment(order.id, adminId, {
      kind: 'topup',
      amountVnd: 300_000,
      externalReference: `DELIVERY-TOP-${order.id}`,
      reason: 'Fixture top-up',
      moneyVerified: true,
    });
    const created = await fulfillment.createShipment(adminId, order.id, { requestKey, package: box });
    await fulfillment.createShipment(adminId, order.id, { requestKey, package: box }); // retried click
    const shipment = await OrderShipmentModel.findAll({ where: { orderId: order.id } });
    expect(shipment).toHaveLength(1);
    expect(shipment[0]).toMatchObject({
      carrier: 'SUPERAI',
      mode: 'simulate',
      feePayer: 'shop',
      carrierOrderId: `MU${order.id}`,
    });
    expect(shipment[0].codAmountVnd).toBe(order.total - 500_000);
    expect(shipment[0].trackingNumber).toMatch(/^SIM[0-9A-F]{9}$/);
    expect(created.status).toBe('PROCESSING');
    // The order moves with its carrier's events only: staff cannot set "shipped" or "delivered" by hand.
    for (const status of ['SHIPPED', 'DELIVERED'])
      await expect(orders.updateStatus(order.id, status, adminId)).rejects.toMatchObject({ code: 'STATUS_AUTOMATIC' });
    await expect(
      fulfillment.createShipment(adminId, order.id, { requestKey: crypto.randomUUID(), package: box }),
    ).rejects.toMatchObject({ code: 'WAYBILL_EXISTS' });
    await expect(
      orders.recordPrepayment(order.id, adminId, {
        kind: 'topup',
        amountVnd: 1_000,
        externalReference: `DELIVERY-LATE-${order.id}`,
        reason: 'Too late',
        moneyVerified: true,
      }),
    ).rejects.toMatchObject({ code: 'WAYBILL_EXISTS' });
    expect(
      await CommerceNotificationModel.count({ where: { entityId: order.id, kind: 'order_shipment_created' } }),
    ).toBe(1);
    const id = shipment[0].id;
    expect((await fulfillment.staffEvent(adminId, id, { status: 'PICKED_UP' })).status).toBe('SHIPPED');
    // TC18: a failed delivery alerts the shop and leaves the order open.
    expect(
      (await fulfillment.staffEvent(adminId, id, { status: 'DELIVERY_FAILED', reason: 'Customer unreachable' })).status,
    ).toBe('SHIPPED');
    expect(await AdminAlertModel.count({ where: { orderId: order.id, kind: 'delivery_failed' } })).toBe(1);
    const delivered = await fulfillment.staffEvent(adminId, id, { status: 'DELIVERED' });
    // TC19: delivered, COD awaiting reconciliation.
    expect(delivered).toMatchObject({ status: 'DELIVERED', paymentStatus: 'PENDING' });
    await expect(fulfillment.staffEvent(adminId, id, { status: 'IN_TRANSIT' })).rejects.toMatchObject({
      code: 'SHIPMENT_TRANSITION',
    });
  });

  it('courier COD with a two-level address (ward and province, no district) gets its waybill', async () => {
    const order = await place({
      fulfillmentMethod: 'COURIER_COD',
      deliveryAddress: {
        provinceCode: 'P79',
        provinceName: 'Thành phố Hồ Chí Minh',
        communeCode: 'P79C26734',
        communeName: 'Phường Sài Gòn',
        street: '12 Lê Lợi',
        latitude: 10.7731,
        longitude: 106.7004,
      },
    });
    expect(order).toMatchObject({ communeCode: 'P79C26734', ward: 'Phường Sài Gòn', city: 'Thành phố Hồ Chí Minh' });
    expect(order.district || null).toBeNull();
    await deposit(order);
    await fulfillment.createShipment(adminId, order.id, { requestKey: crypto.randomUUID(), package: box });
    expect(await OrderShipmentModel.count({ where: { orderId: order.id } })).toBe(1);
  });

  it('TC17: the SuperAI callback needs its token, maps statuses and notifies once per event', async () => {
    process.env.SUPERAI_WEBHOOK_TOKEN = 'fixture-superai-webhook-token';
    const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    await deposit(order);
    await fulfillment.createShipment(adminId, order.id, { requestKey: crypto.randomUUID(), package: box });
    const shipment = (await OrderShipmentModel.findOne({ where: { orderId: order.id } }))!;
    const body = {
      type: 'update_status',
      code: shipment.trackingNumber,
      soc: `MU${order.id}`,
      status: '4',
      status_name: 'Đã Lấy Hàng',
      updated_at: '2026-10-18T10:00:00+07:00',
    };
    const token = 'fixture-superai-webhook-token';
    await expect(fulfillment.superAiWebhook('wrong-token', body)).rejects.toMatchObject({ statusCode: 401 });
    // SuperAI's registration checks (a GET, or a POST without an order code) succeed with the right token only.
    expect(fulfillment.superAiWebhookCheck(token)).toEqual({ ok: true });
    expect(() => fulfillment.superAiWebhookCheck('wrong-token')).toThrow();
    expect(await fulfillment.superAiWebhook(token, {})).toMatchObject({ recorded: false });
    // 23 comes as soon as the carrier accepts the waybill: still at the shop, order not shipped, label printable.
    await fulfillment.superAiWebhook(token, { ...body, status: '23', updated_at: '2026-10-18T09:00:00+07:00' });
    expect(await shipment.reload()).toMatchObject({ status: 'AWAITING_PICKUP', carrierStatus: '23' });
    expect((await OrderModel.findByPk(order.id))!.status).toBe('PROCESSING');
    // An acceptance recorded as IN_TRANSIT before that rule (the ledger is append-only) reads as awaiting pickup, and
    // the repeated state is shown once, so the admin and the customer page agree.
    await OrderShipmentEventModel.create({
      shipmentId: shipment.id,
      providerEventId: `legacy-23:${shipment.id}`,
      status: 'IN_TRANSIT',
      applied: true,
      reason: null,
      actorUserId: null,
      carrierStatus: '23',
      details: {},
    });
    const [shown] = await new OrderService().shipments(order.id);
    const events = shown.events as { applied: boolean; status: string }[];
    expect(events.filter((event) => event.applied).map((event) => event.status)).toEqual(['AWAITING_PICKUP']);
    await fulfillment.superAiWebhook(token, body);
    await fulfillment.superAiWebhook(token, body);
    expect(
      await OrderShipmentEventModel.count({
        where: { providerEventId: `superai:${shipment.trackingNumber}:4:${body.updated_at}` },
      }),
    ).toBe(1);
    expect(
      await CommerceNotificationModel.count({ where: { entityId: order.id, kind: 'order_shipment_picked_up' } }),
    ).toBe(1);
    // In transit is emailed to the customer (owner request 2026-12-13) and posted to the shop's shipping topic.
    await fulfillment.superAiWebhook(token, { ...body, status: '7', updated_at: '2026-10-18T12:00:00+07:00' });
    const transit = await CommerceNotificationModel.findOne({
      where: { entityId: order.id, kind: 'order_shipment_in_transit' },
    });
    const transitEmail = await NotificationDeliveryModel.findOne({
      where: { sourceType: 'customer_notification', sourceId: transit!.id, channel: 'email' },
    });
    expect(transitEmail?.status).not.toBe('skipped');
    expect(transitEmail?.subject).toContain('Đang vận chuyển');
    expect(
      await AdminAlertModel.count({ where: { orderId: order.id, kind: 'shipment_progress' } }),
    ).toBeGreaterThanOrEqual(2);
    // Carriers may skip states: delivered straight from picked up; a final waybill ignores late events.
    await fulfillment.superAiWebhook(token, { ...body, status: '12', updated_at: '2026-10-19T10:00:00+07:00' });
    expect((await shipment.reload()).status).toBe('DELIVERED');
    await fulfillment.superAiWebhook(token, { ...body, status: '11', updated_at: '2026-10-20T10:00:00+07:00' });
    expect((await shipment.reload()).status).toBe('DELIVERED');
    expect(await fulfillment.superAiWebhook(token, { ...body, code: 'UNKNOWN1' })).toMatchObject({ recorded: false });
    expect(await fulfillment.superAiWebhook(token, { ...body, type: 'update_weight' })).toMatchObject({
      recorded: false,
    });
  });

  it('TC17b: SPX may skip pickup (4); a later 23 well after the booking moves the waybill to in transit', async () => {
    process.env.SUPERAI_WEBHOOK_TOKEN = 'fixture-superai-webhook-token';
    const token = 'fixture-superai-webhook-token';
    const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    await deposit(order);
    await fulfillment.createShipment(adminId, order.id, { requestKey: crypto.randomUUID(), package: box });
    const shipment = (await OrderShipmentModel.findOne({ where: { orderId: order.id } }))!;
    const at = (minutes: number) => new Date(shipment.createdAt.getTime() + minutes * 60_000).toISOString();
    const body = { type: 'update_status', code: shipment.trackingNumber, soc: `MU${order.id}`, status: '23' };
    await fulfillment.superAiWebhook(token, { ...body, updated_at: at(0.5) });
    // The acceptance sent again (same or a near time) still waits for the courier.
    await fulfillment.superAiWebhook(token, { ...body, updated_at: at(2) });
    expect(await shipment.reload()).toMatchObject({ status: 'AWAITING_PICKUP', carrierStatus: '23' });
    expect((await OrderModel.findByPk(order.id))!.status).toBe('PROCESSING');
    await fulfillment.superAiWebhook(token, { ...body, updated_at: at(180) });
    expect(await shipment.reload()).toMatchObject({ status: 'IN_TRANSIT', carrierStatus: '23' });
    expect((await OrderModel.findByPk(order.id))!.status).toBe('SHIPPED');
  });

  it('cancellation: a waybill waiting for pickup makes it a request; staff cancel it with the carrier; picked up blocks it', async () => {
    const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    await deposit(order);
    await fulfillment.createShipment(adminId, order.id, { requestKey: crypto.randomUUID(), package: box });
    const requested = await orders.cancelForUser(userId, order.id, { reason: 'wrong_address' });
    expect(requested.cancelRequest).toMatchObject({ status: 'PENDING', reason: 'wrong_address' });
    expect(await AdminAlertModel.count({ where: { orderId: order.id, kind: 'cancel_requested' } })).toBe(1);
    // Rejected with a note the customer reads; the customer may ask again.
    await expect(orders.rejectCancelRequest(order.id, adminId, { note: 'no' })).rejects.toMatchObject({
      code: 'CANCEL_REASON_REQUIRED',
    });
    const rejected = await orders.rejectCancelRequest(order.id, adminId, { note: 'Đơn đã đóng gói, sắp giao.' });
    expect(rejected.cancelRequest).toMatchObject({ status: 'REJECTED' });
    await orders.cancelForUser(userId, order.id, { reason: 'other', note: 'Tôi cần đổi sang địa chỉ công ty' });
    const cancelled = await orders.updateStatus(order.id, 'CANCELLED', adminId, { reason: 'customer_request' });
    expect(cancelled).toMatchObject({ status: 'CANCELLED', cancelRequest: { status: 'APPROVED' } });
    expect((await OrderShipmentModel.findOne({ where: { orderId: order.id } }))!.status).toBe('CANCELLED');
    // Once the carrier picked the parcel up, neither the customer nor staff can cancel.
    const shipped = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    await deposit(shipped);
    await fulfillment.createShipment(adminId, shipped.id, { requestKey: crypto.randomUUID(), package: box });
    const waybill = (await OrderShipmentModel.findOne({ where: { orderId: shipped.id } }))!;
    await fulfillment.staffEvent(adminId, waybill.id, { status: 'PICKED_UP' });
    await expect(orders.cancelForUser(userId, shipped.id, { reason: 'changed_mind' })).rejects.toMatchObject({
      code: 'ORDER_IN_TRANSIT',
    });
  });

  it('end-of-day printing: paid orders without a waybill are listed, a print run records the labels and makes one PDF and a CSV', async () => {
    const printing = new ShipmentPrintService();
    const waiting = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    await deposit(waiting);
    let queue = await printing.queue(adminId, {});
    expect(queue.needsWaybill.map((row) => row.orderId)).toContain(waiting.id);
    await fulfillment.createShipment(adminId, waiting.id, { requestKey: crypto.randomUUID(), package: box });
    queue = await printing.queue(adminId, {});
    expect(queue.needsWaybill.map((row) => row.orderId)).not.toContain(waiting.id);
    const label = queue.labels.find((row) => row.orderId === waiting.id)!;
    expect(label).toMatchObject({ carrierCode: expect.stringMatching(/^SIM/), labelPrintedAt: null });
    await expect(printing.queue(userId, {})).rejects.toMatchObject({ statusCode: 403 });
    const batch = await printing.createBatch(adminId, { shipmentIds: [label.shipmentId], size: '100x150' });
    expect(batch).toMatchObject({ labelCount: 1, reprintCount: 0, size: '100x150' });
    expect((await printing.queue(adminId, {})).labels.map((row) => row.shipmentId)).not.toContain(label.shipmentId);
    const pdf = await printing.pdf(adminId, batch.id);
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    const csv = await printing.csv(adminId, batch.id);
    expect(csv).toContain(`MU${waiting.id}`);
    expect(csv).toContain(address.communeName);
    const again = await printing.createBatch(adminId, { shipmentIds: [label.shipmentId], size: 'A4' });
    expect(again.reprintCount).toBe(1);
    expect((await OrderShipmentModel.findByPk(label.shipmentId))!.printCount).toBe(2);
    // A parcel the carrier already picked up is no longer at the shop.
    await fulfillment.staffEvent(adminId, label.shipmentId, { status: 'PICKED_UP' });
    await expect(printing.createBatch(adminId, { shipmentIds: [label.shipmentId] })).rejects.toMatchObject({
      code: 'LABEL_NOT_PRINTABLE',
    });
  });

  it('QR checkout: no order until payOS confirms; plan is locked after the QR opens; the paid session becomes one order and its address is saved', async () => {
    const payos = fakePayOS();
    setPayOSClient(payos.client);
    const previous = { ...process.env };
    process.env.PAYOS_CLIENT_ID = 'fixture-client';
    process.env.PAYOS_API_KEY = 'fixture-key';
    process.env.PAYOS_CHECKSUM_KEY = 'fixture-checksum';
    try {
      const checkout = new CheckoutService();
      const before = await OrderModel.count({ where: { userId } });
      const request = {
        items: [{ productId: product.id, quantity: 1 }],
        shipping: { ...shipping, recipientName: 'QR Collector', phone: '0907654321' },
        paymentPlan: 'deposit',
        depositVnd: 200_000,
        fulfillmentMethod: 'COURIER_COD',
        deliveryAddress: address,
        requestKey: `qr-${Date.now()}`,
      };
      const opened = await checkout.create(userId, request);
      expect(opened).toMatchObject({ status: 'OPEN', orderId: null, upfrontDueVnd: 200_000 });
      expect(opened.payment).toMatchObject({
        amountVnd: 200_000,
        accountNumber: 'VQRFIXTURE1',
        description: `MUC${opened.id}`,
      });
      expect(await OrderModel.count({ where: { userId } })).toBe(before);
      // The same request key returns the same open session (no second QR).
      expect((await checkout.create(userId, request)).id).toBe(opened.id);
      expect(payos.created).toHaveLength(1);
      // Another customer cannot see it.
      await expect(checkout.get(otherId, opened.id)).rejects.toMatchObject({ statusCode: 404 });
      // Once opened, neither a stale client nor a fresh request key can change the payment plan.
      await expect(checkout.changePlan(userId, opened.id)).rejects.toMatchObject({
        statusCode: 409,
        code: 'PAYMENT_PLAN_LOCKED',
      });
      await expect(checkout.changePlan(otherId, opened.id)).rejects.toMatchObject({ statusCode: 404 });
      await expect(
        checkout.create(userId, { ...request, paymentPlan: 'full', requestKey: 'different-qr-' + Date.now() }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'CHECKOUT_PENDING' });
      expect(payos.cancelled).toHaveLength(0);
      expect(payos.created).toHaveLength(1);
      // A forged confirmation changes nothing; the real one creates exactly one order with the payment recorded.
      const payments = new PaymentGatewayService();
      const orderCode = Number(payos.created[0].orderCode);
      await expect(
        payments.webhook({
          signature: 'forged',
          data: { orderCode, amount: opened.upfrontDueVnd, reference: 'FTQR1' },
        }),
      ).rejects.toMatchObject({ statusCode: 401 });
      await payments.webhook({
        signature: 'valid',
        data: { orderCode, amount: opened.upfrontDueVnd, reference: 'FTQR26101800001' },
      });
      await payments.webhook({
        signature: 'valid',
        data: { orderCode, amount: opened.upfrontDueVnd, reference: 'FTQR26101800001' },
      });
      const session = (await CheckoutSessionModel.findByPk(opened.id))!;
      expect(session).toMatchObject({ status: 'COMPLETED', paidVnd: opened.upfrontDueVnd });
      expect(await OrderModel.count({ where: { userId } })).toBe(before + 1);
      const order = (await OrderModel.findByPk(session.orderId!))!;
      expect(order).toMatchObject({
        paymentPlan: 'deposit',
        prepaidVnd: opened.upfrontDueVnd,
        paymentStatus: 'PENDING',
        communeCode: '26734',
      });
      expect(await OrderPrepaymentModel.count({ where: { orderId: order.id } })).toBe(1);
      // One confirmation for the customer and one new-order alert for the shop, both after the payment was recorded.
      const notices = await CommerceNotificationModel.findAll({ where: { entityId: order.id } });
      expect(notices.map((row) => row.kind).sort()).toEqual(['order_confirmed']);
      const alerts = await AdminAlertModel.findAll({ where: { orderId: order.id } });
      expect(alerts.map((row) => row.kind)).toEqual(['order_placed']);
      expect(alerts[0].content).toContain('Đã cọc');
      expect((await checkout.get(userId, opened.id)).orderId).toBe(order.id);
      // The delivery address joined the address book, once.
      const saved = await CustomerAddressModel.findAll({ where: { userId, requestKey: { [Op.like]: 'checkout-%' } } });
      expect(
        saved.filter((row) => row.delivery?.communeCode === '26734' && row.shipping.phone === '0907654321'),
      ).toHaveLength(1);
      // A session that is not paid in time expires without an order; cancelling closes it too.
      const late = await checkout.create(userId, { ...request, requestKey: `qr-late-${Date.now()}` });
      await CheckoutSessionModel.update(
        { expiresAt: new Date(Date.now() - 1000), lastCheckedAt: new Date() },
        { where: { id: late.id } },
      );
      expect((await checkout.get(userId, late.id)).status).toBe('EXPIRED');
      const dropped = await checkout.create(userId, { ...request, requestKey: `qr-cancel-${Date.now()}` });
      expect((await checkout.cancel(userId, dropped.id)).status).toBe('CANCELLED');
      expect(await OrderModel.count({ where: { userId } })).toBe(before + 1);
    } finally {
      setPayOSClient(null);
      for (const key of ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']) process.env[key] = previous[key];
    }
  });

  it('QR checkout serializes competing plans and allows a new plan only after explicit cancellation', async () => {
    const payos = fakePayOS();
    setPayOSClient(payos.client);
    const previous = { ...process.env };
    Object.assign(process.env, {
      PAYOS_CLIENT_ID: 'fixture-client',
      PAYOS_API_KEY: 'fixture-key',
      PAYOS_CHECKSUM_KEY: 'fixture-checksum',
    });
    try {
      const checkout = new CheckoutService(),
        stock = (await product.reload()).stock;
      const request = {
        items: [{ productId: product.id, quantity: 1 }],
        shipping,
        fulfillmentMethod: 'COURIER_COD',
        deliveryAddress: address,
      };
      const results = await Promise.allSettled(
        ['deposit', 'full'].map((paymentPlan) =>
          checkout.create(userId, { ...request, paymentPlan, requestKey: 'race-' + paymentPlan + '-' + Date.now() }),
        ),
      );
      const successes = results.filter(
        (result): result is PromiseFulfilledResult<Awaited<ReturnType<CheckoutService['create']>>> =>
          result.status === 'fulfilled',
      );
      expect(successes).toHaveLength(1);
      const rejected = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;
      expect(rejected.reason).toMatchObject({ statusCode: 409, code: 'CHECKOUT_PENDING' });
      expect(payos.created).toHaveLength(1);
      expect((await product.reload()).stock).toBe(stock - 1);
      await checkout.cancel(userId, successes[0].value.id);
      const next = await checkout.create(userId, {
        ...request,
        paymentPlan: 'full',
        requestKey: 'after-cancel-' + Date.now(),
      });
      expect(next.paymentPlan).toBe('full');
      expect(payos.created).toHaveLength(2);
      await checkout.cancel(userId, next.id);
      expect((await product.reload()).stock).toBe(stock);
    } finally {
      setPayOSClient(null);
      process.env = previous;
    }
  });

  it('QR checkout holds the stock while the QR is open and gives it back on expiry; a late payment for a sold-out model is refunded', async () => {
    const payos = fakePayOS();
    setPayOSClient(payos.client);
    const previous = { ...process.env };
    process.env.PAYOS_CLIENT_ID = 'fixture-client';
    process.env.PAYOS_API_KEY = 'fixture-key';
    process.env.PAYOS_CHECKSUM_KEY = 'fixture-checksum';
    try {
      const checkout = new CheckoutService();
      const stock = (await product.reload()).stock;
      const request = {
        items: [{ productId: product.id, quantity: 2 }],
        shipping,
        paymentPlan: 'full',
        fulfillmentMethod: 'COURIER_COD',
        deliveryAddress: address,
      };
      const first = await checkout.create(userId, { ...request, requestKey: `qr-hold-1-${Date.now()}` });
      expect((await product.reload()).stock).toBe(stock - 2);
      // A second tab cannot replace the first session, even with the same plan.
      await expect(
        checkout.create(userId, { ...request, requestKey: 'qr-hold-2-' + Date.now() }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'CHECKOUT_PENDING' });
      const opened = first;
      await expect(checkout.changePlan(userId, opened.id)).rejects.toMatchObject({
        statusCode: 409,
        code: 'PAYMENT_PLAN_LOCKED',
      });
      expect((await product.reload()).stock).toBe(stock - 2);
      // Not paid in time: the QR expires and the stock comes back.
      await CheckoutSessionModel.update(
        { expiresAt: new Date(Date.now() - 1000), lastCheckedAt: new Date() },
        { where: { id: opened.id } },
      );
      expect((await checkout.get(userId, opened.id)).status).toBe('EXPIRED');
      expect((await product.reload()).stock).toBe(stock);
      // Someone else bought the last units; the money that arrives now cannot become the order: refund.
      await ProductModel.update({ stock: 0 }, { where: { id: product.id } });
      payos.state.remote = {
        status: 'PAID',
        amountPaid: opened.totalVnd,
        transactions: [{ reference: 'FTQRSOLDOUT1', amount: opened.totalVnd }],
      };
      const link = (await OrderPaymentLinkModel.findOne({
        where: { checkoutSessionId: opened.id },
        order: [['id', 'DESC']],
      }))!;
      await new PaymentGatewayService().webhook({
        signature: 'valid',
        data: { orderCode: link.providerOrderCode, amount: link.amountVnd, reference: 'FTQRSOLDOUT1' },
      });
      expect((await checkout.get(userId, opened.id)).status).toBe('FAILED');
      expect(
        await AdminAlertModel.count({
          where: { kind: 'payment_problem', dedupeKey: { [Op.like]: `checkout:${opened.id}:%` } },
        }),
      ).toBe(1);
      await ProductModel.update({ stock }, { where: { id: product.id } });
    } finally {
      setPayOSClient(null);
      for (const key of ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']) process.env[key] = previous[key];
    }
  });

  it('an unpaid order past its payment deadline is cancelled with its stock back; a paid cancellation request still requires staff review after 24 hours', async () => {
    const stock = (await product.reload()).stock;
    const unpaid = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    expect(unpaid.paymentDueAt).toBeTruthy();
    expect((await product.reload()).stock).toBe(stock - 1);
    await OrderModel.update({ paymentDueAt: new Date(Date.now() - 1000) }, { where: { id: unpaid.id } });
    await expect(new PaymentGatewayService().createLink(userId, unpaid.id)).rejects.toMatchObject({
      code: 'PAYMENT_EXPIRED',
    });
    await new OrderSyncService().run();
    const expired = (await OrderModel.findByPk(unpaid.id))!;
    expect(expired).toMatchObject({ status: 'CANCELLED', cancelReason: 'payment_timeout', cancelledBy: 'system' });
    expect((await product.reload()).stock).toBe(stock);
    expect(await CommerceNotificationModel.count({ where: { entityId: unpaid.id, kind: 'order_cancelled' } })).toBe(1);

    const paid = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    await deposit(paid);
    await orders.cancelForUser(userId, paid.id, { reason: 'changed_mind' });
    const order = (await OrderModel.findByPk(paid.id))!;
    await order.update({
      cancelRequest: { ...order.cancelRequest!, requestedAt: new Date(Date.now() - 25 * 3_600_000).toISOString() },
    });
    await new OrderSyncService().run();
    expect(await order.reload()).toMatchObject({
      status: 'PROCESSING',
      cancelRequest: { status: 'PENDING' },
    });
    expect(await AdminAlertModel.count({ where: { orderId: paid.id, kind: 'refund_due' } })).toBe(0);
  });

  it('payOS for an existing order: only a verified payment counts, exactly once, and it creates the waybill automatically', async () => {
    const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address, paymentPlan: 'full' });
    const created: Record<string, unknown>[] = [];
    let remote = { status: 'PENDING', amountPaid: 0, transactions: [] as { reference: string; amount: number }[] };
    setPayOSClient({
      paymentRequests: {
        create: async (data) => {
          created.push(data);
          return {
            checkoutUrl: `https://pay.payos.vn/web/${data.orderCode}`,
            paymentLinkId: `link-${data.orderCode}`,
            status: 'PENDING',
          };
        },
        get: async () => remote,
      },
      webhooks: {
        verify: async (body: unknown) => {
          const value = body as { signature: string; data: { orderCode: number; amount: number; reference: string } };
          if (value.signature !== 'valid') throw new Error('bad signature');
          return { ...value.data, code: '00' };
        },
      },
    });
    const payments = new PaymentGatewayService();
    await expect(payments.createLink(otherId, order.id)).rejects.toMatchObject({ statusCode: 404 });
    const link = await payments.createLink(userId, order.id);
    expect(link.amountVnd).toBe(order.total);
    expect(created[0]).toMatchObject({ amount: order.total, description: `MU${order.id}` });
    expect((await payments.createLink(userId, order.id)).checkoutUrl).toBe(link.checkoutUrl); // reused, not a second link
    // Returning from payOS proves nothing until payOS says PAID.
    expect((await payments.sync(order.id, userId)).paid).toBe(false);
    const orderCode = Number(created[0].orderCode);
    await expect(
      payments.webhook({ signature: 'forged', data: { orderCode, amount: order.total, reference: 'FT1' } }),
    ).rejects.toMatchObject({ statusCode: 401 });
    await payments.webhook({
      signature: 'valid',
      data: { orderCode, amount: order.total, reference: 'FT26101700001' },
    });
    await payments.webhook({
      signature: 'valid',
      data: { orderCode, amount: order.total, reference: 'FT26101700001' },
    });
    remote = {
      status: 'PAID',
      amountPaid: order.total,
      transactions: [{ reference: 'FT26101700001', amount: order.total }],
    };
    expect((await payments.sync(order.id, userId)).paid).toBe(true);
    expect(await OrderPrepaymentModel.count({ where: { orderId: order.id } })).toBe(1);
    expect((await OrderModel.findByPk(order.id))!).toMatchObject({ prepaidVnd: order.total, paymentStatus: 'PAID' });
    // Paid is not enough: the waybill waits for the shop's confirmation (as on TikTok Shop).
    await realAutoCreate.call(fulfillment, order.id);
    expect(await OrderShipmentModel.count({ where: { orderId: order.id } })).toBe(0);
    expect(await orders.confirm([order.id], adminId)).toEqual({ confirmed: [order.id], refused: [] });
    await realAutoCreate.call(fulfillment, order.id);
    const shipment = (await OrderShipmentModel.findOne({ where: { orderId: order.id } }))!;
    expect(shipment).toMatchObject({ createdByUserId: null, codAmountVnd: 0 });
    setPayOSClient(null);
  });

  describe('payment links under concurrent requests', () => {
    const payments = new PaymentGatewayService();
    let payos: ReturnType<typeof fakePayOS>;
    const previous = { ...process.env };
    beforeEach(() => {
      payos = fakePayOS();
      setPayOSClient(payos.client);
      Object.assign(process.env, {
        PAYOS_CLIENT_ID: 'fixture-client',
        PAYOS_API_KEY: 'fixture-key',
        PAYOS_CHECKSUM_KEY: 'fixture-checksum',
      });
    });
    afterEach(() => {
      jest.restoreAllMocks();
      jest.spyOn(ConversionService.prototype, 'recordPurchase').mockResolvedValue(undefined as never);
      jest.spyOn(NotificationDispatchService.prototype, 'dispatchSoon').mockReturnValue(undefined);
      jest.spyOn(FulfillmentService.prototype, 'autoCreateShipment').mockResolvedValue(null);
      setPayOSClient(null);
      for (const key of ['PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']) process.env[key] = previous[key];
    });
    const openOrder = async () => {
      const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
      await payments.createLink(userId, order.id);
      return { id: order.id, link: (await OrderPaymentLinkModel.findOne({ where: { orderId: order.id } }))! };
    };
    const openSession = async () => {
      const opened = await new CheckoutService().create(userId, {
        items: [{ productId: product.id, quantity: 1 }],
        shipping,
        paymentPlan: 'deposit',
        fulfillmentMethod: 'COURIER_COD',
        deliveryAddress: address,
        requestKey: `links-${++sequence}-${Date.now()}`,
      });
      return {
        id: opened.id,
        link: (await OrderPaymentLinkModel.findOne({ where: { checkoutSessionId: opened.id } }))!,
      };
    };

    // The webhook arrives while the shop waits for payOS's answer about the same link.
    const payDuring = (method: 'get' | 'cancel', link: OrderPaymentLinkModel, amountVnd: number, status: string) => {
      payos.client.paymentRequests[method] = async () => {
        await payments.webhook({
          signature: 'valid',
          data: { orderCode: link.providerOrderCode, amount: amountVnd, reference: `FTRACE${link.id}` },
        });
        return { status, amountPaid: 0, transactions: [] };
      };
    };
    const closeOrder = {
      sync: (id: number) => payments.sync(id, userId),
      cancelOrderLinks: (id: number) => payments.cancelOrderLinks(id, 'Fixture'),
    };
    const closeSession = {
      syncSession: (id: number) => payments.syncSession(id),
      cancelSessionLinks: (id: number) => payments.cancelSessionLinks(id, 'Fixture'),
    };
    it.each([
      ['sync', 'get', 'CANCELLED'],
      ['sync', 'get', 'EXPIRED'],
      ['sync', 'get', 'FAILED'],
      ['cancelOrderLinks', 'cancel', 'CANCELLED'],
    ] as const)('%s keeps an order link that is paid meanwhile (%s answers %s)', async (action, method, status) => {
      const { id, link } = await openOrder();
      payDuring(method, link, link.amountVnd, status);
      await closeOrder[action](id);
      expect((await link.reload()).status).toBe('PAID');
    });
    it.each([
      ['syncSession', 'get', 'EXPIRED'],
      ['cancelSessionLinks', 'cancel', 'CANCELLED'],
    ] as const)('%s keeps a checkout link that is paid meanwhile (%s answers %s)', async (action, method, status) => {
      const { id, link } = await openSession();
      payDuring(method, link, link.amountVnd, status);
      await closeSession[action](id);
      expect((await link.reload()).status).toBe('PAID');
    });
    it('keeps an underpayment that arrives meanwhile', async () => {
      const { id, link } = await openOrder();
      payDuring('cancel', link, link.amountVnd - 1, 'CANCELLED');
      await payments.cancelOrderLinks(id, 'Fixture');
      expect((await link.reload()).status).toBe('UNDERPAID');
    });
    it('still closes what nobody paid', async () => {
      const order = await openOrder();
      payos.state.remote.status = 'EXPIRED';
      await payments.sync(order.id, userId);
      expect((await order.link.reload()).status).toBe('EXPIRED');
      const session = await openSession();
      await payments.cancelSessionLinks(session.id, 'Fixture');
      expect((await session.link.reload()).status).toBe('CANCELLED');
      await new CheckoutService().cancel(userId, session.id);
      const underpaid = await openOrder();
      await underpaid.link.update({ status: 'UNDERPAID' });
      await payments.sync(underpaid.id, userId);
      expect((await underpaid.link.reload()).status).toBe('EXPIRED');
    });

    // Another customer's payment took the code this one would get in any of the next seconds.
    const takeCodes = async (id: number, attempt = 0) => {
      jest.spyOn(Math, 'random').mockReturnValue(0);
      const now = Date.now();
      const clock = jest.spyOn(Date, 'now');
      const codes = Array.from({ length: 20 }, (_, second) => {
        clock.mockReturnValue(now + second * 1000);
        return generateProviderOrderCode(2, id, attempt);
      });
      clock.mockRestore();
      await OrderPaymentLinkModel.bulkCreate(
        codes.map((providerOrderCode) => ({ providerOrderCode, amountVnd: 1, status: 'EXPIRED' })),
      );
      return codes;
    };
    it('gives an order another code when its code is taken', async () => {
      const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
      const taken = await takeCodes(order.id);
      const link = await payments.createLink(userId, order.id);
      expect(link.checkoutUrl).toMatch(/\/\d{14}$/);
      expect(taken).not.toContain(Number(link.checkoutUrl.split('/').at(-1)));
      expect(await OrderPaymentLinkModel.count({ where: { orderId: order.id } })).toBe(1);
    });
    it('gives a checkout another code when its code is taken', async () => {
      const { id } = await openSession();
      const session = (await CheckoutSessionModel.findByPk(id))!;
      const taken = await takeCodes(id, 1);
      const link = await payments.createSessionLink(session, { name: 'Fixture', phone: '0901234567', email: null });
      expect(link.status).toBe('PENDING');
      expect(taken).not.toContain(link.providerOrderCode);
      await new CheckoutService().cancel(userId, id);
    });
    it('also when payOS refused the first code and the second one is taken here', async () => {
      const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
      const taken = await takeCodes(order.id, 1);
      const create = payos.client.paymentRequests.create;
      payos.client.paymentRequests.create = async (data) => {
        payos.client.paymentRequests.create = create;
        throw Object.assign(new Error(`Order ${String(data.orderCode)} exists`), { code: '231' });
      };
      const link = await payments.createLink(userId, order.id);
      expect(taken).not.toContain(Number(link.checkoutUrl.split('/').at(-1)));
      expect((await OrderPaymentLinkModel.findOne({ where: { orderId: order.id } }))!.status).toBe('PENDING');
    });
  });

  it('in-person handover: confirmed appointment, right code, verified balance; arrival alone completes nothing', async () => {
    const date = vnDate(new Date(Date.now() + 2 * 86_400_000));
    // Customers call the shop's number, so a phone that is not digits is refused.
    await expect(
      new ShippingService().saveShowroom(adminId, {
        name: 'MODEL universe',
        address: '99 Fixture Showroom Street, Quận 3',
        city: 'Thành phố Hồ Chí Minh',
        phone: 'abc',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    // The customer comes to the shop: the order's address is the shop's, whatever the client sent.
    await new ShippingService().saveShowroom(adminId, {
      name: 'MODEL universe',
      address: '99 Fixture Showroom Street, Quận 3',
      city: 'Thành phố Hồ Chí Minh',
      phone: '0900000000',
      openingHours: '9h – 21h',
    });
    await expect(
      place({ fulfillmentMethod: 'DIRECT_MEETING', meeting: { date: '2000-01-01', slot: '09-12' } }),
    ).rejects.toMatchObject({ code: 'MEETING_INVALID' });
    const order = await place({ fulfillmentMethod: 'DIRECT_MEETING', meeting: { date, slot: '15-18' } });
    expect(order.meeting?.status).toBe('WAITING_FOR_APPOINTMENT');
    expect(order).toMatchObject({ address: '99 Fixture Showroom Street, Quận 3', city: 'Thành phố Hồ Chí Minh' });
    expect(order.shippingFee).toBe(0);
    expect(order.handoverCode).toMatch(/^\d{6}$/);
    const at = new Date(Date.now() + 2 * 86_400_000).toISOString();
    await expect(
      fulfillment.confirmMeeting(adminId, order.id, { address: 'Shop counter, District 1', at }),
    ).rejects.toMatchObject({ code: 'PREPAYMENT_REQUIRED' });
    await deposit(order);
    expect(await AdminAlertModel.count({ where: { orderId: order.id, kind: 'meeting_order_deposited' } })).toBe(1);
    // A customer change request applies only after the shop confirms it; another customer cannot touch the order.
    await expect(
      fulfillment.requestMeetingChange(otherId, order.id, { address: 'Elsewhere 1', city: 'HCM', date, slot: '18-21' }),
    ).rejects.toMatchObject({ statusCode: 404 });
    const changed = await fulfillment.requestMeetingChange(userId, order.id, {
      address: 'Coffee shop 9',
      city: 'HCM',
      date,
      slot: '18-21',
    });
    expect(changed.meeting?.status).toBe('CHANGE_REQUESTED');
    // Only the day and time change: the place stays the shop.
    expect(changed.meeting?.changeRequest).toMatchObject({
      address: '99 Fixture Showroom Street, Quận 3',
      slot: '18-21',
    });
    const confirmed = await fulfillment.confirmMeeting(adminId, order.id, { address: 'Coffee shop 9, HCM', at });
    expect(confirmed.meeting).toMatchObject({ status: 'APPOINTMENT_CONFIRMED', changeRequest: null });
    expect(
      await CommerceNotificationModel.count({ where: { entityId: order.id, kind: 'order_meeting_confirmed' } }),
    ).toBe(1);
    // A showroom order is delivered by its recorded handover, never by a status button.
    await expect(orders.updateStatus(order.id, 'DELIVERED', adminId)).rejects.toMatchObject({
      code: 'STATUS_AUTOMATIC',
    });
    const handover = {
      itemsChecked: true,
      moneyVerified: true,
      amountVnd: order.total - order.upfrontDueVnd,
      paymentMethod: 'cash',
    };
    await expect(
      fulfillment.completeHandover(adminId, order.id, {
        ...handover,
        handoverCode: '000000' === order.handoverCode ? '111111' : '000000',
      }),
    ).rejects.toMatchObject({ code: 'HANDOVER_CODE' });
    await expect(
      fulfillment.completeHandover(adminId, order.id, {
        ...handover,
        handoverCode: order.handoverCode,
        moneyVerified: false,
      }),
    ).rejects.toMatchObject({ code: 'BALANCE_REQUIRED' });
    const done = await fulfillment.completeHandover(adminId, order.id, {
      ...handover,
      handoverCode: order.handoverCode,
    });
    expect(done).toMatchObject({ status: 'DELIVERED', paymentStatus: 'PAID' });
    expect(done.meeting?.status).toBe('COMPLETED');
  });

  it('a cancelled showroom order has no appointment, handover or pickup code', async () => {
    const date = vnDate(new Date(Date.now() + 2 * 86_400_000));
    const order = await place({ fulfillmentMethod: 'DIRECT_MEETING', meeting: { date, slot: '15-18' } });
    await deposit(order);
    await orders.updateStatus(order.id, 'CANCELLED', adminId, { reason: 'out_of_stock' });
    const at = new Date(Date.now() + 2 * 86_400_000).toISOString();
    await expect(
      fulfillment.confirmMeeting(adminId, order.id, { address: 'Shop counter, District 1', at }),
    ).rejects.toMatchObject({ code: 'ORDER_NOT_IN_PROGRESS' });
    await expect(
      fulfillment.markMeetingNotHeld(adminId, order.id, { reason: 'Customer did not come' }),
    ).rejects.toMatchObject({
      code: 'ORDER_NOT_IN_PROGRESS',
    });
    const raw = (await OrderModel.findByPk(order.id))!;
    await expect(
      fulfillment.completeHandover(adminId, order.id, {
        itemsChecked: true,
        moneyVerified: true,
        amountVnd: order.total - order.upfrontDueVnd,
        paymentMethod: 'cash',
        handoverCode: raw.handoverCode,
      }),
    ).rejects.toThrow();
    expect((await orders.getForUser(userId, order.id)).handoverCode).toBeNull();
    expect(
      (await orders.listForUser(userId, 50, 0)).rows.find((row) => row.id === order.id)?.handoverCode ?? null,
    ).toBeNull();
  });

  it('profit-guarded vouchers: refused over the floor, capped, budgeted and one per order', async () => {
    const coupons = new CouponService();
    const start = new Date(Date.now() - 86_400_000).toISOString(),
      end = new Date(Date.now() + 30 * 86_400_000).toISOString();
    // R 2,000,000 / C 1,500,000: S 1,800,000, L10 300,000, floor 240,000 → at most 13% off.
    await coupons.create({
      code: 'GUARD25',
      title: 'Guarded 25%',
      discountPercent: 25,
      usageLimit: null,
      startDate: start,
      expirationDate: end,
      profitGuard: true,
    });
    await expect(
      place({ couponCode: 'GUARD25', fulfillmentMethod: 'COURIER_COD', deliveryAddress: address }),
    ).rejects.toMatchObject({ code: 'VOUCHER_NOT_ELIGIBLE' });
    await coupons.create({
      code: 'GUARD25CAP',
      title: 'Guarded 25% capped',
      discountPercent: 25,
      maxDiscountVnd: 250_000,
      budgetVnd: 300_000,
      usageLimit: null,
      startDate: start,
      expirationDate: end,
      profitGuard: true,
      isPublic: true,
    });
    const order = await place({ couponCode: 'GUARD25CAP', fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    expect(order.discount).toBe(250_000);
    // Deposit after the voucher (TC18 of the voucher specification).
    expect(order.upfrontDueVnd).toBe(175_000);
    expect((await CouponModel.findOne({ where: { code: 'GUARD25CAP' } }))!.budgetUsedVnd).toBe(250_000);
    await expect(
      place({ couponCode: 'GUARD25CAP', fulfillmentMethod: 'COURIER_COD', deliveryAddress: address }),
    ).rejects.toMatchObject({ code: 'VOUCHER_BUDGET' });
    await expect(
      place({
        couponCode: 'GUARD25CAP',
        useMemberDiscount: true,
        fulfillmentMethod: 'COURIER_COD',
        deliveryAddress: address,
      }),
    ).rejects.toMatchObject({ code: 'BENEFIT_RETIRED' });
    await orders.cancelForUser(userId, order.id, { reason: 'changed_mind' });
    expect((await CouponModel.findOne({ where: { code: 'GUARD25CAP' } }))!.budgetUsedVnd).toBe(0);
    // The wallet shows the public voucher; best voucher picks the largest saving.
    const evaluation = await new VoucherService().evaluateCart(userId, [{ productId: product.id, quantity: 1 }]);
    expect(evaluation.best?.code).toBe('GUARD25CAP');
  });

  it('member code: every member always holds one, usable on every order, following the member template', async () => {
    const coupons = new CouponService(),
      vouchers = new VoucherService();
    const start = new Date(Date.now() - 86_400_000).toISOString(),
      end = new Date(Date.now() + 365 * 86_400_000).toISOString();
    await coupons.create({
      code: 'MEMBER10TPL',
      title: 'Member 10%',
      discountPercent: 10,
      minOrderVnd: 500_000,
      kind: 'member_template',
      usageLimit: null,
      startDate: start,
      expirationDate: end,
    });
    await expect(
      place({ couponCode: 'MEMBER10TPL', fulfillmentMethod: 'COURIER_COD', deliveryAddress: address }),
    ).rejects.toMatchObject({ statusCode: 400 });
    // Issued without a claim, once, even when the wallet and the cart ask at the same time.
    const [first, again] = await Promise.all([vouchers.wallet(userId), vouchers.wallet(userId)]);
    expect(first.monthly).toMatchObject({ available: false, code: `MEMBER-${userId}`, discountPercent: 10 });
    expect(again.monthly?.code).toBe(first.monthly?.code);
    expect((await vouchers.claimMonthly(userId)).monthly?.code).toBe(first.monthly?.code);
    expect(await CouponModel.count({ where: { ownerUserId: userId, kind: 'member', isActive: true } })).toBe(1);
    const code = (await CouponModel.findOne({ where: { code: `MEMBER-${userId}` } }))!;
    expect(code).toMatchObject({ discountPercent: 10, profitGuard: true, usageLimit: null });
    expect(new Date(code.expirationDate).getTime()).toBe(new Date(end).getTime());
    await expect(coupons.update(code.id, { title: 'changed' })).rejects.toMatchObject({ statusCode: 409 });
    // Never used up: the same code on two orders in a row, and it is still offered afterwards.
    const one = await place({ couponCode: code.code, fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    const two = await place({ couponCode: code.code, fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    expect(one.discount).toBeGreaterThan(0);
    expect(two.discount).toBe(one.discount);
    expect((await vouchers.wallet(userId)).vouchers.some((voucher) => voucher.code === code.code)).toBe(true);
    await orders.cancelForUser(userId, one.id, { reason: 'changed_mind' });
    await orders.cancelForUser(userId, two.id, { reason: 'changed_mind' });
    // An edit of the member offer reaches every member's code.
    await CouponModel.update({ minOrderVnd: 300_000 }, { where: { code: 'MEMBER10TPL' } });
    await vouchers.wallet(userId);
    expect((await CouponModel.findByPk(code.id))!.minOrderVnd).toBe(300_000);
    await code.update({ expirationDate: new Date(Date.now() + 20 * 3600_000) });
    expect(await vouchers.runExpiryReminders()).toBeGreaterThanOrEqual(1);
    expect(await vouchers.runExpiryReminders()).toBe(0);
    expect(
      await CommerceNotificationModel.count({ where: { userId, kind: 'voucher_expiring', entityId: code.id } }),
    ).toBe(1);
    expect(await CouponModel.count({ where: { kind: 'member', ownerUserId: { [Op.ne]: userId } } })).toBe(0);
  });

  it('collects the customer’s phone and delivery address from orders and shows everything on the admin profile', async () => {
    const customer = (await UserModel.findByPk(otherId))!;
    await customer.update({ phone: null, address: null });
    // Typed at checkout, before any order: saved at once (empty fields only; never overwritten later).
    const typed = new CustomerProfileService();
    expect(await typed.learnFromCheckout(otherId, { phone: '+84 933 000 111' })).toEqual({ saved: ['phone'] });
    expect(
      await typed.learnFromCheckout(otherId, { phone: '0944000222', street: '5 Nguyễn Huệ', city: 'TP HCM' }),
    ).toEqual({ saved: ['address'] });
    await customer.reload();
    expect(customer).toMatchObject({ phone: '0933000111', address: '5 Nguyễn Huệ, TP HCM' });
    expect(await typed.learnFromCheckout(adminId, { phone: '0955000333' })).toEqual({ saved: [] });
    await customer.update({ phone: null, address: null });
    const buy =(extra: Record<string, unknown>, phone: string) =>
      orders.placeOrder(otherId, {
        items: [{ productId: product.id, quantity: 1 }],
        shipping: { ...shipping, phone },
        paymentPlan: 'deposit',
        requestKey: `profile-${++sequence}-${Date.now()}`,
        ...extra,
      });
    // A showroom meeting gives a phone but its address is the shop's, never learned as the customer's.
    const meeting = await buy(
      {
        fulfillmentMethod: 'DIRECT_MEETING',
        meeting: { date: vnDate(new Date(Date.now() + 2 * 86_400_000)), slot: '15-18' },
      },
      '+84 912 345 678',
    );
    await customer.reload();
    expect(customer.phone).toBe('0912345678');
    expect(customer.address ?? null).toBeNull();
    const courier = await buy({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address }, '0987654321');
    await customer.reload();
    // The first phone stays; the courier address fills the empty address.
    expect(customer.phone).toBe('0912345678');
    expect(customer.address).toBe('12 Lê Lợi, Phường Bến Thành, Quận 1, Thành phố Hồ Chí Minh');

    const profile = await new CustomerProfileService().detail(otherId);
    // The seeded customer has older orders too: the two new ones come first.
    expect(profile.stats.orders).toBe(await OrderModel.count({ where: { userId: otherId } }));
    expect(profile.orders.slice(0, 2).map((order) => order.id)).toEqual([courier.id, meeting.id]);
    const phones = profile.phones.map((phone) => phone.value);
    expect(phones).toEqual(expect.arrayContaining(['0912345678', '0987654321']));
    expect(profile.phones.find((phone) => phone.value === '0987654321')?.names).toContain('Fixture Collector');
    expect(profile.phones.find((phone) => phone.value === '0912345678')?.sources).toEqual(
      expect.arrayContaining(['profile', 'order']),
    );
    expect(profile.addresses.map((row) => row.value)).toContain(customer.address);
    expect(profile.addresses.some((row) => row.value.includes('Fixture Showroom'))).toBe(false);
    await expect(new CustomerProfileService().detail(9_999_999)).rejects.toMatchObject({ statusCode: 404 });
    for (const order of [meeting, courier]) await orders.cancelForUser(otherId, order.id, { reason: 'changed_mind' });
  });

  it('never automatically forfeits customer deposits, including shop-fault cancellations', async () => {
    const order = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    await deposit(order);
    await orders.cancelForUser(userId, order.id, { reason: 'changed_mind' });
    const cancelled = await orders.updateStatus(order.id, 'CANCELLED', adminId, { reason: 'customer_request' });
    const fee = 0;
    expect((await OrderModel.findByPk(order.id))!.cancellationFeeVnd).toBe(fee);
    expect(cancelled).toBeTruthy();
    const notice = await CommerceNotificationModel.findOne({ where: { entityId: order.id, kind: 'order_cancelled' } });
    expect(notice?.details).toMatchObject({ feeVnd: fee, refundVnd: order.upfrontDueVnd - fee });
    // The shop's own reason: no fee.
    const second = await place({ fulfillmentMethod: 'COURIER_COD', deliveryAddress: address });
    await deposit(second);
    await orders.updateStatus(second.id, 'CANCELLED', adminId, { reason: 'out_of_stock' });
    expect((await OrderModel.findByPk(second.id))!.cancellationFeeVnd).toBe(0);
  });
});
