import { Op } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase } from './support/testDb';
import OrderService from '../../src/core/server/services/OrderService';
import ReturnService from '../../src/core/server/services/ReturnService';
import SupportResolutionService from '../../src/core/server/services/SupportResolutionService';
import ConversionService from '../../src/core/server/services/marketing/ConversionService';
import ProductModel from '../../src/core/server/database/client/models/Product.Model';
import ProductDiscountModel from '../../src/core/server/database/client/models/ProductDiscount.Model';
import UserModel from '../../src/core/server/database/internal/models/User.Model';
import OrderModel from '../../src/core/server/database/client/models/Order.Model';
import EvidenceModel from '../../src/core/server/database/client/models/Evidence.Model';
import ReturnEventModel from '../../src/core/server/database/client/models/ReturnEvent.Model';
import AdminAlertModel from '../../src/core/server/database/client/models/AdminAlert.Model';
import CommerceNotificationModel from '../../src/core/server/database/client/models/CommerceNotification.Model';
import { DEPOSIT, prepay } from './support/checkout';

// Return intake: the refund an admin proposes is capped at what the customer paid for the returned quantity
// (the line value less its share of the order discount), and the customer hears about the decision.
describe('return intake on disposable PostgreSQL', () => {
  let db: Sequelize, product: ProductModel, adminId: number, userId: number, key = 0;
  const orders = new OrderService(),
    returns = new ReturnService(),
    support = new SupportResolutionService();
  const shipping = { recipientName: 'Fixture Collector', phone: '0901234567', address: '12 Fixture Road', city: 'Fixture City' };
  const delivered = async (quantity: number) => {
    const order = await orders.placeOrder(userId, {
      items: [{ productId: product.id, quantity }],
      shipping,
      requestKey: `return-intake-${++key}`,
      ...DEPOSIT,
    });
    await prepay(order, adminId);
    await orders.updateStatus(order.id, 'SHIPPED', adminId);
    await orders.updateStatus(order.id, 'DELIVERED', adminId);
    return order;
  };
  const open = async (order: OrderModel, quantity: number) => {
    const line = ((await orders.getForUser(userId, order.id)).get('items') as { id: number }[])[0];
    const video = await EvidenceModel.create({
      ownerUserId: userId,
      purpose: 'return',
      diskKey: `fixture-return-${++key}.mp4`,
      originalName: 'unboxing.mp4',
      mimeType: 'video/mp4',
      sizeBytes: 3,
      sha256: '3'.repeat(64),
    });
    return (await returns.create(userId, {
      orderId: order.id,
      items: [{ orderItemId: line.id, quantity, reason: 'defective' }],
      evidenceIds: [video.id],
    }))!;
  };
  const lines = async (id: number) =>
    (await returns.getAdmin(id)).get('items') as { id: number; dataValues: { maxRefund?: number } }[];

  beforeAll(async () => {
    jest.spyOn(ConversionService.prototype, 'recordPurchase').mockResolvedValue(undefined as never);
    db = await seedTestDatabase();
    product = (await ProductModel.findOne({ where: { stock: { [Op.gt]: 2 } }, order: [['id', 'ASC']] }))!;
    await product.update({ price: 1_000_000, stock: 40 });
    await ProductDiscountModel.destroy({ where: { productId: product.id } });
    userId = (await UserModel.findOne({ where: { role: 'USER' }, order: [['id', 'ASC']] }))!.id;
    adminId = (await UserModel.findOne({ where: { role: 'ADMIN', isActive: true } }))!.id;
  }, 600000);
  afterAll(async () => {
    jest.restoreAllMocks();
    await db?.close();
  });

  it('caps the refund at the paid share of the returned quantity and notifies the customer once', async () => {
    const order = await delivered(3);
    // An order discount (voucher or points) of 300,001 VND: the three models cost 2,699,999 VND in all.
    await OrderModel.update({ discount: 300_001 }, { where: { id: order.id } });
    const request = await open(order, 2);
    const [line] = await lines(request.id);
    // Two of three units: floor(2,699,999 × 2 / 3), not the 2,000,000 list value.
    expect(line.dataValues.maxRefund).toBe(1_799_999);
    await expect(
      returns.intake(adminId, request.id, {
        decision: 'RECEIVED',
        items: [{ id: line.id, condition: 'open_box', refundAmount: 2_000_000 }],
      }),
    ).rejects.toThrow(/receipt details are invalid/);
    await returns.intake(adminId, request.id, {
      decision: 'RECEIVED',
      items: [{ id: line.id, condition: 'open_box', refundAmount: 1_799_999 }],
      adminNote: 'Fixture box opened',
    });
    const notices = await CommerceNotificationModel.findAll({ where: { dedupeKey: `return:${request.id}:received` } });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ userId, kind: 'order_return_received', entityId: order.id });
    expect(notices[0].details).toMatchObject({ proposedRefundVnd: 1_799_999, reason: 'Fixture box opened' });
    // A repeated review is refused and adds no second notice.
    await expect(returns.intake(adminId, request.id, { decision: 'REJECTED', adminNote: 'again' })).rejects.toThrow(
      /already reviewed/,
    );
    expect(await CommerceNotificationModel.count({ where: { entityId: order.id, kind: { [Op.like]: 'order_return_%' } } })).toBe(1);
  });

  it('keeps the list value as the cap without a discount and tells the customer why a return was rejected', async () => {
    const order = await delivered(1);
    const request = await open(order, 1);
    expect((await lines(request.id))[0].dataValues.maxRefund).toBe(1_000_000);
    await returns.intake(adminId, request.id, { decision: 'REJECTED', adminNote: 'Fixture seal intact, no defect' });
    const notice = await CommerceNotificationModel.findOne({ where: { dedupeKey: `return:${request.id}:rejected` } });
    expect(notice).toMatchObject({ userId, kind: 'order_return_rejected' });
    expect(notice?.details).toMatchObject({ reason: 'Fixture seal intact, no defect' });
    expect(notice?.details).not.toHaveProperty('proposedRefundVnd');
  });

  it('tells the customer about each support offer that waits for them and when it is done', async () => {
    const order = await delivered(1);
    const request = await open(order, 1);
    const admin = await support.detail(request.id, adminId, true);
    expect(admin).toMatchObject({ maxRefundVnd: 1_000_000, proposedRefundVnd: null });
    await support.offer(request.id, adminId, { expectedVersion: 0, outcome: 'repair', details: 'Fixture repair of the arm joint' });
    await support.decide(request.id, userId, {
      expectedVersion: 1,
      decision: 'rejected',
      note: 'Please also replace the cracked shield https://example.invalid',
    });
    // The customer's words are kept with the decision, not copied into the staff alert (whose links become buttons).
    const revision = await ReturnEventModel.findOne({ where: { returnRequestId: request.id, action: 'rejected' } });
    expect(revision?.details).toMatchObject({ note: 'Please also replace the cracked shield https://example.invalid' });
    const alert = await AdminAlertModel.findOne({ where: { dedupeKey: `return:${request.id}:rejected:1` } });
    expect(alert?.content).not.toContain('example.invalid');
    await support.offer(request.id, adminId, { expectedVersion: 1, outcome: 'repair', details: 'Fixture repair and new decals' });
    const offers = await CommerceNotificationModel.findAll({
      where: { userId, kind: 'order_support_offered', entityId: order.id },
      order: [['id', 'ASC']],
    });
    expect(offers.map((row) => row.dedupeKey)).toEqual([`return:${request.id}:offered:1`, `return:${request.id}:offered:2`]);
    expect(offers[1].details).toMatchObject({ outcome: 'repair', returnId: request.id });
    expect(offers[1].details).not.toHaveProperty('amountVnd');
    await support.decide(request.id, userId, { expectedVersion: 2, decision: 'accepted' });
    await support.fulfill(request.id, adminId, {
      expectedVersion: 2,
      externalReference: 'REPAIR-FIXTURE-002',
      details: 'Fixture repaired and handed back',
      handoverVerified: true,
    });
    const done = await CommerceNotificationModel.findOne({ where: { dedupeKey: `return:${request.id}:resolved:2` } });
    expect(done).toMatchObject({ userId, kind: 'order_support_resolved' });
  });
});
