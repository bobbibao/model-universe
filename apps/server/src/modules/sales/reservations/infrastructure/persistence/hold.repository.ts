import { Injectable } from '@nestjs/common';
import { col, fn, Op, QueryTypes, type Transaction, where } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { equivalentReferences } from '../../../payments/index.js';
import type { IHoldEvent, IHoldRepository, INewHoldEvent } from '../../application/ports/hold.repository.interface.js';
import { Hold, type IHold, type INewHold } from '../../domain/hold.entity.js';
import type { IHoldPayment, INewHoldPayment } from '../../domain/hold-ledger.js';
import { HoldEventModel } from './hold-event.model.js';
import { HoldPaymentModel } from './hold-payment.model.js';
import { HoldModel } from './hold.model.js';

/** Namespace of the advisory locks on request keys, the one of the old shop. */
const REQUEST_LOCK = 836_221;
/** The lists of the shop show at most a hundred holds, as today. */
const PAGE_SIZE = 100;

const inside = (transaction: ITransaction | undefined): { transaction: Transaction | null } => ({
  transaction: transaction ? toSequelizeTransaction(transaction) : null,
});

const toHold = (row: HoldModel): Hold =>
  Hold.restore({
    id: row.id as number,
    customerUserId: row.userId,
    productId: row.productId,
    productName: row.productName,
    imageUrl: row.imageUrl,
    quantity: row.quantity,
    unitPriceVnd: row.unitPriceVnd,
    // Holds of before the voucher rules have no such amount.
    originalMerchandiseVnd: row.originalMerchandiseVnd || row.totalVnd,
    discountVnd: row.discountVnd,
    totalVnd: row.totalVnd,
    requestKey: row.requestKey,
    policyVersion: row.policyVersion,
    ruleVersion: row.ruleVersion,
    acceptedTerms: row.acceptedTerms,
    benefitSnapshot: row.benefitSnapshot,
    couponBudgetVnd: row.couponBudgetVnd,
    isCouponReserved: row.couponReserved,
    snapshot: row.modelSnapshot,
    status: row.status,
    paidVnd: row.paidVnd,
    startedAt: row.startedAt,
    expiresAt: row.expiresAt,
    extensionDays: row.extensionDays,
    isStockHeld: row.inventoryAllocated,
    // Requests from before customers chose a time have none.
    recipient: row.shipping && { ...row.shipping, meeting: row.shipping.meeting ?? null },
    deliveryMethod: row.deliveryMethod,
    orderId: row.orderId,
    depositTransferredVnd: row.depositTransferredVnd,
    depositTransferredAt: row.depositTransferredAt,
    needsReconciliation: row.reconciliationRequired,
    isDisputed: row.disputed,
    isPaymentReversed: row.paymentReversed,
    createdAt: row.createdAt as Date,
  });

/** What changes after the customer asked for the hold. */
const toProgress = (hold: IHold) => ({
  status: hold.status,
  paidVnd: hold.paidVnd,
  startedAt: hold.startedAt,
  expiresAt: hold.expiresAt,
  extensionDays: hold.extensionDays,
  inventoryAllocated: hold.isStockHeld,
  shipping: hold.recipient,
  deliveryMethod: hold.deliveryMethod,
  orderId: hold.orderId,
  couponReserved: hold.isCouponReserved,
  depositTransferredVnd: hold.depositTransferredVnd,
  depositTransferredAt: hold.depositTransferredAt,
  reconciliationRequired: hold.needsReconciliation,
  disputed: hold.isDisputed,
  paymentReversed: hold.isPaymentReversed,
});

const toPayment = (row: HoldPaymentModel): IHoldPayment => ({
  id: row.id as number,
  holdId: row.reservationId,
  kind: row.kind,
  amountVnd: row.amountVnd,
  externalReference: row.externalReference,
  actorUserId: row.confirmedByUserId,
  reason: row.reason,
  metadata: row.metadata,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class HoldRepository implements IHoldRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async lockRequestKey(customerUserId: number, requestKey: string, transaction: ITransaction): Promise<void> {
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:namespace, hashtext(:key))', {
      replacements: { namespace: REQUEST_LOCK, key: `${customerUserId}:${requestKey}` },
      ...inside(transaction),
    });
  }

  async findByRequestKey(userId: number, requestKey: string, transaction: ITransaction): Promise<Hold | null> {
    const row = await HoldModel.findOne({ where: { userId, requestKey }, ...inside(transaction) });
    return row && toHold(row);
  }

  async add(hold: INewHold, transaction: ITransaction): Promise<Hold> {
    const { customerUserId: userId, snapshot: modelSnapshot, isCouponReserved, ...facts } = hold;
    const row = await HoldModel.create(
      {
        ...facts,
        userId,
        modelSnapshot,
        couponReserved: isCouponReserved,
        status: 'awaiting_payment',
        paidVnd: 0,
        extensionDays: 0,
        inventoryAllocated: false,
        depositTransferredVnd: 0,
        reconciliationRequired: false,
        disputed: false,
        paymentReversed: false,
      },
      { ...inside(transaction), returning: true },
    );
    await row.reload(inside(transaction));
    return toHold(row);
  }

  async find(id: number): Promise<Hold | null> {
    const row = await HoldModel.findByPk(id);
    return row && toHold(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<Hold | null> {
    const { LOCK } = toSequelizeTransaction(transaction);
    const row = await HoldModel.findByPk(id, { lock: LOCK.UPDATE, ...inside(transaction) });
    return row && toHold(row);
  }

  async save({ props }: Hold, transaction: ITransaction): Promise<void> {
    await HoldModel.update(toProgress(props), { where: { id: props.id }, ...inside(transaction) });
  }

  async findIdByOrder(orderId: number): Promise<number | null> {
    const row = await HoldModel.findOne({ attributes: ['id'], where: { orderId } });
    return row && (row.id as number);
  }

  async list(customerUserId?: number): Promise<Hold[]> {
    const rows = await HoldModel.findAll({
      where: customerUserId === undefined ? {} : { userId: customerUserId },
      order: [['id', 'DESC']],
      limit: PAGE_SIZE,
    });
    return rows.map(toHold);
  }

  async listExpired(now: Date): Promise<Hold[]> {
    const rows = await HoldModel.findAll({
      where: {
        status: { [Op.in]: ['holding', 'delivery_requested', 'expired'] },
        expiresAt: { [Op.lt]: now },
        paidVnd: { [Op.lt]: col('total_vnd') },
      },
      order: [
        ['expiresAt', 'ASC'],
        ['id', 'ASC'],
      ],
      limit: PAGE_SIZE,
    });
    return rows.map(toHold);
  }

  async listDue(before: Date): Promise<number[]> {
    const rows = await HoldModel.findAll({
      attributes: ['id'],
      where: {
        orderId: null,
        inventoryAllocated: true,
        status: { [Op.in]: ['holding', 'delivery_requested', 'cancel_requested', 'expired'] },
        expiresAt: { [Op.lte]: before },
      },
      order: [
        ['expiresAt', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return rows.map(({ id }) => id as number);
  }

  async listRefundable(endedSince: Date): Promise<number[]> {
    const rows = await this.sequelize.query<{ id: number }>(
      `SELECT r.id FROM reservations.reservation r
        WHERE r.status IN ('cancelled', 'expired') AND NOT r.disputed AND r.updated_at > :endedSince
          AND r.deposit_transferred_vnd < (
            SELECT sum(CASE WHEN p.kind IN ('receipt', 'unallocated_receipt') THEN p.amount_vnd
                            WHEN p.kind IN ('refund', 'reversal', 'forfeit') THEN -p.amount_vnd ELSE 0 END)
              FROM reservations.reservation_payment p WHERE p.reservation_id = r.id)
        ORDER BY r.id`,
      { replacements: { endedSince }, type: QueryTypes.SELECT },
    );
    return rows.map(({ id }) => id);
  }

  async addEvent({ holdId: reservationId, ...event }: INewHoldEvent, transaction: ITransaction): Promise<number> {
    const row = await HoldEventModel.create({ ...event, reservationId }, inside(transaction));
    return row.id as number;
  }

  async listEvents(holdId: number, transaction?: ITransaction): Promise<IHoldEvent[]> {
    const rows = await HoldEventModel.findAll({
      where: { reservationId: holdId },
      order: [['id', 'ASC']],
      ...inside(transaction),
    });
    return rows.map(({ id, actorUserId, action, reason, details, createdAt }) => ({
      id: id as number,
      holdId,
      actorUserId,
      action,
      reason,
      details,
      createdAt: createdAt as Date,
    }));
  }

  async addPayment(payment: INewHoldPayment, transaction: ITransaction): Promise<void> {
    const { holdId: reservationId, actorUserId: confirmedByUserId, ...entry } = payment;
    await HoldPaymentModel.create({ ...entry, reservationId, confirmedByUserId }, inside(transaction));
  }

  async listPayments(holdId: number, transaction?: ITransaction): Promise<IHoldPayment[]> {
    const rows = await HoldPaymentModel.findAll({
      where: { reservationId: holdId },
      order: [['id', 'ASC']],
      ...inside(transaction),
    });
    return rows.map(toPayment);
  }

  async findPayment(externalReference: string, transaction: ITransaction): Promise<IHoldPayment | null> {
    const row = await HoldPaymentModel.findOne({
      where: where(fn('upper', col('external_reference')), { [Op.in]: [...equivalentReferences(externalReference)] }),
      order: [['id', 'ASC']],
      ...inside(transaction),
    });
    return row && toPayment(row);
  }
}
