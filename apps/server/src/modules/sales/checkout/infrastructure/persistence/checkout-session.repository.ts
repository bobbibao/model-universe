import { Injectable } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ICheckoutSessionRepository,
  NewCheckoutSession,
} from '../../application/ports/checkout-session.repository.interface.js';
import { CheckoutSession } from '../../domain/checkout-session.entity.js';
import { CheckoutSessionModel } from './checkout-session.model.js';

/** The first key of the advisory lock on a customer. */
const PERSON_LOCK = 20_261_224;

const inside = (transaction: ITransaction | undefined) => ({
  transaction: transaction ? toSequelizeTransaction(transaction) : null,
});

const toSession = (row: CheckoutSessionModel): CheckoutSession => {
  const { plan, ...request } = row.payload;
  return CheckoutSession.restore({
    id: row.id as number,
    customerUserId: row.userId,
    requestKey: row.requestKey,
    request,
    plan,
    shippingQuote: row.shippingQuote,
    attribution: row.attribution,
    hasMarketingConsent: row.consent?.marketing === true,
    subtotalVnd: row.breakdown?.subtotalVnd ?? row.totalVnd,
    discountVnd: row.breakdown?.discountVnd ?? 0,
    shippingFeeVnd: row.breakdown?.shippingFeeVnd ?? 0,
    shippingDiscountVnd: row.breakdown?.shippingDiscountVnd ?? 0,
    totalVnd: row.totalVnd,
    upfrontDueVnd: row.upfrontDueVnd,
    depositDueVnd: row.depositAmountVnd,
    status: row.status,
    expiresAt: row.expiresAt,
    heldItems: row.stockHolds ?? [],
    heldGifts: row.gifts,
    heldCodes: row.breakdown?.codes ?? null,
    openedAt: row.createdAt as Date,
    holdReleasedAt: row.holdReleasedAt,
    paidVnd: row.paidVnd,
    paymentReference: row.paymentReference,
    orderId: row.orderId,
    failureReason: row.failureReason,
  });
};

@Injectable()
export class CheckoutSessionRepository implements ICheckoutSessionRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async nextId(transaction: ITransaction): Promise<number> {
    const [row] = await this.sequelize.query<{ id: number }>(
      `SELECT nextval(pg_get_serial_sequence('checkout.checkout_session', 'id'))::int AS id`,
      { type: QueryTypes.SELECT, ...inside(transaction) },
    );
    if (!row) throw new Error('The database gave no id for the checkout.');
    return row.id;
  }

  async add(id: number, session: NewCheckoutSession, transaction: ITransaction): Promise<void> {
    const { subtotalVnd, discountVnd, shippingFeeVnd, shippingDiscountVnd, request } = session;
    await CheckoutSessionModel.create(
      {
        id,
        userId: session.customerUserId,
        requestKey: session.requestKey,
        payload: { ...request, plan: session.plan },
        shippingQuote: session.shippingQuote,
        attribution: session.attribution,
        consent: { marketing: session.hasMarketingConsent },
        paymentPlan: request.paymentPlan,
        depositVnd: request.paymentPlan === 'deposit' ? session.upfrontDueVnd : null,
        totalVnd: session.totalVnd,
        upfrontDueVnd: session.upfrontDueVnd,
        depositAmountVnd: session.depositDueVnd,
        breakdown: { subtotalVnd, discountVnd, shippingFeeVnd, shippingDiscountVnd, codes: session.heldCodes },
        status: 'OPEN',
        expiresAt: session.expiresAt,
        stockHolds: session.heldItems,
        gifts: session.heldGifts,
        paidVnd: 0,
      },
      inside(transaction),
    );
  }

  async lockPerson(userId: number, transaction: ITransaction): Promise<void> {
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:lock, :userId)', {
      replacements: { lock: PERSON_LOCK, userId },
      ...inside(transaction),
    });
  }

  async find(id: number): Promise<CheckoutSession | null> {
    const row = await CheckoutSessionModel.findByPk(id);
    return row && toSession(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<CheckoutSession | null> {
    const { LOCK } = toSequelizeTransaction(transaction);
    const row = await CheckoutSessionModel.findByPk(id, { lock: LOCK.UPDATE, ...inside(transaction) });
    return row && toSession(row);
  }

  async findByRequestKey(
    customerUserId: number,
    requestKey: string,
    transaction?: ITransaction,
  ): Promise<CheckoutSession | null> {
    const row = await CheckoutSessionModel.findOne({
      where: { userId: customerUserId, requestKey },
      ...inside(transaction),
    });
    return row && toSession(row);
  }

  async findByOrder(orderId: number): Promise<CheckoutSession | null> {
    const row = await CheckoutSessionModel.findOne({ where: { orderId }, order: [['id', 'ASC']] });
    return row && toSession(row);
  }

  async listOpen(customerUserId: number, transaction?: ITransaction): Promise<CheckoutSession[]> {
    const rows = await CheckoutSessionModel.findAll({
      where: { userId: customerUserId, status: 'OPEN' },
      order: [['id', 'DESC']],
      ...inside(transaction),
    });
    return rows.map(toSession);
  }

  async listOverdue(now: Date, limit: number): Promise<number[]> {
    const rows = await CheckoutSessionModel.findAll({
      attributes: ['id'],
      where: { status: 'OPEN', expiresAt: { [Op.lte]: now } },
      order: [
        ['expiresAt', 'ASC'],
        ['id', 'ASC'],
      ],
      limit,
    });
    return rows.map(({ id }) => id as number);
  }

  async claimCheck(id: number, checkedBefore: Date): Promise<boolean> {
    const [claimed] = await CheckoutSessionModel.update(
      { lastCheckedAt: new Date() },
      { where: { id, lastCheckedAt: { [Op.or]: [{ [Op.is]: null }, { [Op.lte]: checkedBefore }] } } },
    );
    return claimed > 0;
  }

  async save({ props }: CheckoutSession, transaction: ITransaction): Promise<void> {
    const { status, orderId, paidVnd, paymentReference, failureReason, holdReleasedAt } = props;
    await CheckoutSessionModel.update(
      { status, orderId, paidVnd, paymentReference, failureReason, holdReleasedAt },
      { where: { id: props.id }, ...inside(transaction) },
    );
  }
}
