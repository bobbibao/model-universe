import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import type { Sequelize } from 'sequelize-typescript';
import { seedTestDatabase } from './support/testDb';
import MoneyOperationModel from '../../src/core/server/database/client/models/MoneyOperation.Model';
import EvidenceModel from '../../src/core/server/database/client/models/Evidence.Model';
import OrderItemModel from '../../src/core/server/database/client/models/OrderItem.Model';
import ProductModel from '../../src/core/server/database/client/models/Product.Model';
import ReservationModel from '../../src/core/server/database/client/models/Reservation.Model';
import ReservationEventModel from '../../src/core/server/database/client/models/ReservationEvent.Model';
import ReservationPaymentModel from '../../src/core/server/database/client/models/ReservationPayment.Model';
import ReturnEventModel from '../../src/core/server/database/client/models/ReturnEvent.Model';
import ReturnItemModel from '../../src/core/server/database/client/models/ReturnItem.Model';
import ReturnRequestModel from '../../src/core/server/database/client/models/ReturnRequest.Model';
import UserModel from '../../src/core/server/database/internal/models/User.Model';
import { AuthenticationMiddleware } from '../../src/core/server/middleware/Authentication.Middleware';
import CatalogTreeService from '../../src/core/server/services/catalog/CatalogTreeService';
import ProductConditionService from '../../src/core/server/services/ProductConditionService';
import ReservationService from '../../src/core/server/services/ReservationService';
import ReturnService from '../../src/core/server/services/ReturnService';
import SupportResolutionService from '../../src/core/server/services/SupportResolutionService';
import { signSessionToken } from '../../src/shared/server/utils/JwtUtils';

const ACCOUNT_NUMBER = '99887766554433';
const PAYOUT_REFERENCE = 'FT-REFUND-PAYOUT-1';

// Staff read what src/shared/staff-access.ts lists (owner's rule of 2026-12-02) and never see refund operations or
// bank account numbers; every write stays the admin's, in the controller and in the service.
describe('what staff may read of holds, returns and conditions', () => {
  let db: Sequelize, app: express.Express, hold: ReservationModel, support: ReturnRequestModel, staffId: number;
  const tokens: Record<string, string> = {};
  const call = (method: 'get' | 'post' | 'put' | 'delete', path: string, role?: string) => {
    const sent = request(app)[method](`/api${path}`);
    return role ? sent.set('Cookie', `access_token=${tokens[role]}`) : sent;
  };

  beforeAll(async () => {
    process.env.JWT_SECRET ||= 'staff-read-access-fixture-secret-0123456789';
    db = await seedTestDatabase();
    const admin = (await UserModel.findOne({ where: { role: 'ADMIN' } }))!;
    const [customer, staff] = await UserModel.findAll({ where: { role: 'USER' }, order: [['id', 'ASC']], limit: 2 });
    await staff.update({ role: 'STAFF' });
    staffId = staff.id;
    for (const user of [admin, staff, customer]) tokens[user.role] = await signSessionToken(user.id, user.role);

    const product = (await ProductModel.findOne({ where: { partnerId: null } }))!;
    hold = await ReservationModel.create({
      userId: customer.id,
      productId: product.id,
      productName: product.name,
      imageUrl: product.imageUrl,
      quantity: 1,
      unitPriceVnd: 1_000_000,
      totalVnd: 1_000_000,
      paidVnd: 500_000,
      status: 'cancelled',
      requestKey: 'staff-read-hold',
      policyVersion: 1,
      modelSnapshot: {},
    });
    await ReservationPaymentModel.create({
      reservationId: hold.id,
      confirmedByUserId: admin.id,
      amountVnd: 500_000,
      externalReference: 'STAFF-READ-RECEIPT',
      reason: 'Fixture',
      metadata: { bankEvidenceReference: `From ${ACCOUNT_NUMBER}` },
    });
    await ReservationPaymentModel.create({
      reservationId: hold.id,
      confirmedByUserId: admin.id,
      amountVnd: 500_000,
      externalReference: PAYOUT_REFERENCE,
      reason: 'Fixture',
      kind: 'refund',
    });
    for (const [action, details] of [
      ['cancelled', { depositVnd: 500_000 }],
      ['payment_confirmed', { externalReference: 'STAFF-READ-RECEIPT' }],
      ['refund_provider_confirmed', { reference: PAYOUT_REFERENCE }],
    ] as const)
      await ReservationEventModel.create({
        reservationId: hold.id,
        actorUserId: admin.id,
        action,
        reason: action === 'cancelled' ? 'Customer changed their mind' : `Seen on account ${ACCOUNT_NUMBER}`,
        details,
      });
    await EvidenceModel.create({
      ownerUserId: customer.id,
      entityId: hold.id,
      purpose: 'reservation_payment',
      diskKey: 'staff-read-transfer.png',
      originalName: `transfer-${ACCOUNT_NUMBER}.png`,
      mimeType: 'image/png',
      sizeBytes: 3,
      sha256: '3'.repeat(64),
    });
    await MoneyOperationModel.create({
      purpose: 'hold_refund',
      entityId: hold.id,
      amountVnd: 500_000,
      requestedBy: customer.id,
      requestKey: 'staff-read-refund',
      requestDigest: 'x',
      details: { account: { bank: '970436', number: ACCOUNT_NUMBER, holder: 'FIXTURE' }, history: [] } as never,
    });

    const line = (await OrderItemModel.findOne())!;
    const terms = { outcome: 'partial_refund', details: 'Agreed', refundVnd: 100_000, replacement: null };
    support = await ReturnRequestModel.create({
      orderId: line.orderId,
      userId: customer.id,
      status: 'RECEIVED',
      resolutionVersion: 1,
      resolutionStatus: 'resolved',
      resolutionTerms: terms,
    });
    await ReturnItemModel.create({
      returnRequestId: support.id,
      orderItemId: line.id,
      quantity: 1,
      reason: 'missing_accessories',
      condition: 'new',
      refundAmount: 100_000,
    });
    await ReturnEventModel.create({
      returnRequestId: support.id,
      actorUserId: admin.id,
      action: 'resolved',
      details: {
        version: 1,
        terms,
        externalReference: PAYOUT_REFERENCE,
        details: `Paid to ${ACCOUNT_NUMBER}`,
        refundId: 7,
      },
    });

    const { router } = await import('../../src/shared/server/decorators/controller.decorator');
    for (const name of ['AdminReservation', 'AdminReturn', 'ProductCondition', 'ConditionTree'])
      await import(`../../src/app/api/${name}.Controller`);
    app = express().use(cookieParser(), express.json());
    app.use('/api', AuthenticationMiddleware, router);
  }, 600_000);
  afterAll(async () => {
    await db?.close();
  });

  const reads = () => [
    '/admin/reservations',
    '/admin/returns',
    '/admin/reservations/expired',
    `/admin/reservations/${hold.id}`,
    `/admin/returns/${support.id}`,
    `/admin/returns/${support.id}/resolution`,
    '/admin/product-conditions',
    '/admin/product-condition-tree',
    '/admin/product-condition-tree/review',
  ];
  it('lets the admin and staff read, and nobody else', async () => {
    for (const path of reads()) {
      const status = async (role?: string) => (await call('get', path, role)).status;
      expect({ path, admin: await status('ADMIN'), staff: await status('STAFF') }).toEqual({
        path,
        admin: 200,
        staff: 200,
      });
      expect({ path, customer: await status('USER'), guest: await status() }).toEqual({
        path,
        customer: 403,
        guest: 401,
      });
    }
  });

  it('leaves refunds and bank accounts out of what staff receive, and keeps them for the admin', async () => {
    for (const path of reads()) {
      const { text } = await call('get', path, 'STAFF');
      expect(text).not.toContain(ACCOUNT_NUMBER);
      expect(text).not.toContain(PAYOUT_REFERENCE);
    }
    const holdPath = `/admin/reservations/${hold.id}`;
    const { body: staffHold } = await call('get', holdPath, 'STAFF');
    expect(staffHold).toMatchObject({ id: hold.id, paidVnd: 500_000, customer: { id: hold.userId } });
    for (const field of ['operations', 'payments', 'evidence', 'refundedVnd', 'unresolvedDepositVnd'])
      expect(staffHold).not.toHaveProperty(field);
    expect(staffHold.events).toEqual([
      expect.objectContaining({ action: 'cancelled', reason: 'Customer changed their mind' }),
      expect.objectContaining({ action: 'payment_confirmed', reason: null }),
    ]);
    const { body: adminHold } = await call('get', holdPath, 'ADMIN');
    expect(adminHold.operations[0].details.account.number).toBe(ACCOUNT_NUMBER);
    expect([adminHold.payments.length, adminHold.events.length, adminHold.evidence.length]).toEqual([2, 3, 1]);

    const casePath = `/admin/returns/${support.id}/resolution`;
    const { body: staffCase } = await call('get', casePath, 'STAFF');
    expect(staffCase).toMatchObject({ resolutionStatus: 'resolved', resolutionTerms: { outcome: 'partial_refund' } });
    expect(staffCase).not.toHaveProperty('maxRefundVnd');
    expect(staffCase).not.toHaveProperty('proposedRefundVnd');
    expect(staffCase.events[0]).toMatchObject({ action: 'resolved', details: { version: 1 } });
    const { body: adminCase } = await call('get', casePath, 'ADMIN');
    expect(adminCase).toMatchObject({ proposedRefundVnd: 100_000 });
    expect(adminCase.events[0].details).toMatchObject({ externalReference: PAYOUT_REFERENCE, refundId: 7 });
  });

  it('refuses every write by staff at the door', async () => {
    const writes = [
      ...['review', 'payment', 'refund', 'forfeit', 'extend', 'cancel', 'confirm-delivery'].map(
        (action) => ['post', `/admin/reservations/${hold.id}/${action}`] as const,
      ),
      ['put', `/admin/returns/${support.id}/intake`],
      ['put', `/admin/returns/${support.id}/items/1/restock`],
      ['post', `/admin/returns/${support.id}/resolution`],
      ['post', `/admin/returns/${support.id}/resolution/fulfill`],
      ['post', '/admin/product-conditions'],
      ['put', '/admin/product-conditions/new'],
      ['delete', '/admin/product-conditions/new'],
      ['post', '/admin/product-condition-tree'],
      ['put', '/admin/product-condition-tree/1'],
      ['delete', '/admin/product-condition-tree/1'],
    ] as const;
    for (const [method, path] of writes)
      expect({ method, path, status: (await call(method, path, 'STAFF')).status }).toEqual({
        method,
        path,
        status: 403,
      });
  });

  it('refuses the same writes inside the services', async () => {
    const reservations = new ReservationService(),
      cases = new SupportResolutionService(),
      returns = new ReturnService(),
      conditions = new ProductConditionService(),
      tree = new CatalogTreeService();
    const item = (await ReturnItemModel.findOne({ where: { returnRequestId: support.id } }))!;
    const waiting = await ReturnRequestModel.create({ orderId: support.orderId, userId: support.userId });
    const node = (await tree.nodes())[0];
    const paid = { amountVnd: 1, externalReference: 'STAFF-WRITE-1', reason: 'x', moneyVerified: true };
    const writes: Record<string, () => Promise<unknown>> = {
      payment: () => reservations.confirmPayment(hold.id, staffId, { ...paid, bankEvidenceReference: 'STAFF-WRITE-1' }),
      refund: () =>
        reservations.confirmRefund(hold.id, staffId, {
          amountVnd: 1,
          requestKey: 'staff-write',
          reason: 'x',
          bankName: '970436',
          accountNumber: '12345678',
          accountHolder: 'X',
        }),
      review: () => reservations.review(hold.id, staffId, { action: 'dispute', reason: 'x' }),
      extend: () => reservations.extend(hold.id, staffId, { days: 1, reason: 'x' }),
      cancel: () => reservations.cancel(hold.id, staffId, { reason: 'x' }),
      confirmDelivery: () => reservations.confirmDelivery(hold.id, staffId),
      offer: () => cases.offer(support.id, staffId, { outcome: 'repair', details: 'x', expectedVersion: 1 }),
      // A resolved case answers a repeated request early: the check comes before that.
      fulfill: () =>
        cases.fulfill(support.id, staffId, {
          externalReference: PAYOUT_REFERENCE,
          details: 'x',
          expectedVersion: 1,
          moneyVerified: true,
        }),
      intake: () => returns.intake(staffId, waiting.id, { decision: 'REJECTED', adminNote: 'x' }),
      restock: () => returns.restockItem(support.id, item.id, staffId),
      createCondition: () => conditions.create(staffId, { nameVi: 'x', nameEn: 'staff made' }),
      updateCondition: () => conditions.update(staffId, 'new', { nameVi: 'x' }),
      removeCondition: () => conditions.remove(staffId, 'new'),
      saveNode: () => tree.save(staffId, { nameVi: 'x' }),
      removeNode: () => tree.remove(staffId, node.id, node.version),
    };
    for (const [name, write] of Object.entries(writes)) {
      const outcome = await write().then(
        () => 'done',
        (error: { statusCode?: number }) => error.statusCode,
      );
      expect({ name, outcome }).toEqual({ name, outcome: 403 });
    }
  });
});
