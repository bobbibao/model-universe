/* eslint-disable @typescript-eslint/no-var-requires -- Resolve mutually dependent workflow services only when an operation runs. */
import ReservationModel from '../database/client/models/Reservation.Model';
import { HOLD_RULE_VERSION } from '../../../shared/reservation';
import { PayOS } from '@payos/node';
import { Op, QueryTypes, UniqueConstraintError } from 'sequelize';
import DatabaseProvider from '../database/Database.Provider';
import OrderModel from '../database/client/models/Order.Model';
import PaymentSourceModel from '../database/client/models/PaymentSource.Model';
import OrderPaymentLinkModel, { type PaymentLinkStatus } from '../database/client/models/OrderPaymentLink.Model';
import type CheckoutSessionModel from '../database/client/models/CheckoutSession.Model';
import UserModel from '../database/internal/models/User.Model';
import HttpError from '../../../shared/server/utils/HttpError';
import Logger from '../../../shared/server/utils/logger';
import { transferMemo } from '../../../shared/payment';
import { shopPublicUrl } from './marketing/platforms';
import NotificationDispatchService from './NotificationDispatchService';
import { adminOrderUrl } from './delivery/Messages';
import OrderService from './OrderService';
import { paymentLinkMinutes, paymentsEnabled } from './PaymentConfig';
import { formatVND } from '../../../shared/server/utils/utils';

export { paymentsEnabled };

// Online upfront payments with payOS (https://payos.vn/docs/api): a payment link (VietQR) for a deposit or full amount,
// of a checkout session (the order is created once the money arrives) or of an existing order. The money counts only
// when payOS confirms it, through its signed webhook or a server-side status check, never because the browser came back
// to the return URL. Credentials are web-only: PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY. Without them
// checkout keeps the verified manual bank transfer.

const env = (name: string) => process.env[name]?.trim() ?? '';

// payOS order codes: integer <= Number.MAX_SAFE_INTEGER (9_007_199_254_740_991).
// Starts with 10-digit Unix timestamp in seconds so orderCodes are monotonically increasing
// and never collide with past orders across database reseeds, dev environments, or test runs.
export const generateProviderOrderCode = (prefix: number, id: number, attempt = 0): number => {
  const ts = Math.floor(Date.now() / 1000);
  const salt = ((id * 31 + attempt * 7 + Math.floor(Math.random() * 100)) % 9000) + 1000;
  return Number(`${ts}${salt}`);
};
const SESSION_CODE_OFFSET = 1_000_000_000_000;

// Two payments in the same second can get the same code: saves with a new one when the code is already another link's.
const saveWithFreshCode = async <T>(
  prefix: number,
  id: number,
  attempt: number,
  save: (providerOrderCode: number) => Promise<T>,
): Promise<T> => {
  for (let retry = 0; ; retry++) {
    try {
      return await save(generateProviderOrderCode(prefix, id, attempt + retry));
    } catch (error) {
      const isTaken = error instanceof UniqueConstraintError && 'providerOrderCode' in error.fields;
      if (!isTaken || retry >= 4) throw error;
    }
  }
};

// Closes a link nobody paid. A webhook may have recorded its money since the link was read: that status stays.
const closeLink = (link: OrderPaymentLinkModel, status: PaymentLinkStatus) =>
  OrderPaymentLinkModel.update(
    { status },
    { where: { id: link.id, status: { [Op.in]: ['PENDING', 'PROCESSING', link.status] } } },
  );

// The subset of the SDK this service uses (replaced by a double in tests).
export interface PayOSLike {
  paymentRequests: {
    create(data: Record<string, unknown>): Promise<{
      checkoutUrl: string;
      paymentLinkId: string;
      status: string;
      qrCode?: string;
      bin?: string;
      accountNumber?: string;
      accountName?: string;
    }>;
    get(
      orderCode: number,
    ): Promise<{
      status: string;
      amountPaid: number;
      transactions: ({ reference: string; amount: number } & CounterAccount)[];
    }>;
    cancel?(orderCode: number, cancellationReason?: string): Promise<unknown>;
  };
  webhooks: {
    verify(
      body: unknown,
    ): Promise<{ orderCode: number; amount: number; reference: string; code: string } & CounterAccount>;
  };
}

// The paying account payOS reports with a confirmed transaction (any field may be empty, depending on the bank).
export interface CounterAccount {
  counterAccountBankId?: string | null;
  counterAccountBankName?: string | null;
  counterAccountName?: string | null;
  counterAccountNumber?: string | null;
}

// Keeps the paying account of one confirmed payment (refund to source). Idempotent per provider reference; a failure
// here never blocks recording the payment itself.
export const recordPaymentSource = async (
  linkId: number,
  payment: { reference: string; amount: number } & CounterAccount,
  verifiedBy: 'payos_webhook' | 'payos_api',
) => {
  if (!payment.reference || !Number.isSafeInteger(payment.amount) || payment.amount < 1) return;
  const clean = (value?: string | null) => (value?.trim() ? value.trim().slice(0, 255) : null);
  try {
    await PaymentSourceModel.findOrCreate({
      where: { provider: 'payos', reference: payment.reference.slice(0, 255) },
      defaults: {
        provider: 'payos',
        linkId,
        reference: payment.reference.slice(0, 255),
        amountVnd: payment.amount,
        bankBin: clean(payment.counterAccountBankId),
        bankName: clean(payment.counterAccountBankName),
        accountNumber: clean(payment.counterAccountNumber),
        accountName: clean(payment.counterAccountName),
        verifiedBy,
      },
    });
  } catch (error) {
    Logger.WARN(`payOS payment source ${payment.reference} not recorded: ${(error as Error).message}`);
  }
};

// When an unpaid order stops being payable (orders from before the deadline existed: 24 hours after placing).
export const paymentDeadline = (order: OrderModel) =>
  order.paymentDueAt ?? new Date(order.createdAt.getTime() + 24 * 3_600_000);

// Required lazily: CheckoutService itself depends on this service.
const checkoutService = () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { default: CheckoutService } = require('./CheckoutService') as typeof import('./CheckoutService');
  return new CheckoutService();
};

let client: PayOSLike | null = null;
export const setPayOSClient = (value: PayOSLike | null) => {
  client = value;
};
const payos = (): PayOSLike => {
  if (client) return client;
  if (!paymentsEnabled())
    throw HttpError.serviceUnavailable('Online payment is not configured.', 'PAYMENT_UNAVAILABLE');
  client = new PayOS({
    clientId: env('PAYOS_CLIENT_ID'),
    apiKey: env('PAYOS_API_KEY'),
    checksumKey: env('PAYOS_CHECKSUM_KEY'),
    maxRetries: 1,
    timeout: 20_000,
  }) as unknown as PayOSLike;
  return client;
};

export default class PaymentGatewayService {
  private notices = new NotificationDispatchService();

  async createHoldLink(userId: number, reservationId: number, amountVnd: number, locale = 'vi') {
    if (!Number.isSafeInteger(amountVnd) || amountVnd < 1) throw HttpError.badRequest('Provide positive whole VND.');
    const result = await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const row = await ReservationModel.findOne({
        where: { id: reservationId, userId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!row) throw HttpError.notFound();
      if (
        row.ruleVersion !== HOLD_RULE_VERSION ||
        row.disputed ||
        row.paymentReversed ||
        row.reconciliationRequired ||
        !['awaiting_payment', 'holding', 'delivery_requested'].includes(row.status) ||
        (row.expiresAt && row.expiresAt <= new Date()) ||
        amountVnd > row.totalVnd - row.paidVnd
      )
        throw HttpError.conflict('The hold cannot accept this payment.');
      const open = await OrderPaymentLinkModel.findOne({
        where: { reservationId, status: ['PENDING', 'PROCESSING'], expiresAt: { [Op.gt]: new Date() } },
        transaction,
        order: [['id', 'DESC']],
      });
      if (open) {
        if (open.amountVnd !== amountVnd)
          throw HttpError.conflict(
            'An existing QR fixes the payment amount. Reconcile or cancel it before changing the amount.',
          );
        return { link: open, create: false };
      }
      const ids = await DatabaseProvider.getInstance().query<{ id: string }>(
        `SELECT nextval(pg_get_serial_sequence('order_payment_link','id')) AS id`,
        { type: QueryTypes.SELECT, transaction },
      );
      const id = Number(ids[0].id);
      const expiresAt = new Date(
        Math.min(Date.now() + paymentLinkMinutes() * 60000, row.expiresAt?.getTime() || Infinity),
      );
      const link = await saveWithFreshCode(3, reservationId, 0, (providerOrderCode) =>
        // A savepoint: a refused code must not end the transaction that holds the reservation.
        DatabaseProvider.getInstance().transaction({ transaction }, (savepoint) =>
          OrderPaymentLinkModel.create(
            { id, reservationId, providerOrderCode, amountVnd, expiresAt, status: 'PROCESSING' },
            { transaction: savepoint },
          ),
        ),
      );
      return { link, create: true };
    });
    if (!result.create) {
      if (!result.link.checkoutUrl)
        throw HttpError.conflict('Payment provider request is processing. Retry after reconciliation.');
      return { ...this.linkView(result.link), paymentPurpose: 'HOLD_DEPOSIT' };
    }
    const link = result.link;
    try {
      const back = `${shopPublicUrl()}/${locale === 'en' ? 'en' : 'vi'}/reservations?hold=${reservationId}`;
      let created;
      for (let retry = 0; retry < 3; retry++) {
        try {
          created = await payos().paymentRequests.create({
            orderCode: link.providerOrderCode,
            amount: amountVnd,
            description: `H${reservationId}`.slice(0, 9),
            returnUrl: back,
            cancelUrl: back,
            expiredAt: Math.floor(link.expiresAt!.getTime() / 1000),
            items: [{ name: `HOLD_DEPOSIT ${reservationId}`, quantity: 1, price: amountVnd }],
          });
          break;
        } catch (error: any) {
          const isCollision = error?.code === '231' || error?.code === 231 || String(error?.message).includes('231');
          if (isCollision && retry < 2) {
            await saveWithFreshCode(3, reservationId, retry + 1, (providerOrderCode) =>
              link.update({ providerOrderCode }),
            );
            Logger.WARN(
              `payOS orderCode collision detected for hold ${reservationId}. Retrying with code ${link.providerOrderCode}...`,
            );
            continue;
          }
          throw error;
        }
      }
      await link.update(this.linkDetails(created!, `H${reservationId}`.slice(0, 9)));
      return { ...this.linkView(link), paymentPurpose: 'HOLD_DEPOSIT' };
    } catch (error) {
      await link.update({ status: 'FAILED' });
      Logger.ERROR(`payOS link for hold ${reservationId} failed:`, (error as Error)?.message || error);
      throw HttpError.serviceUnavailable(
        'Payment provider unavailable; no money or stock is confirmed from the browser.',
      );
    }
  }
  async syncHold(userId: number, reservationId: number) {
    const row = await ReservationModel.findOne({ where: { id: reservationId, userId } });
    if (!row) throw HttpError.notFound();
    const links = await OrderPaymentLinkModel.findAll({
      where: { reservationId, status: ['PENDING', 'PROCESSING'] },
      order: [['id', 'ASC']],
    });
    for (const link of links) {
      const remote = await payos().paymentRequests.get(link.providerOrderCode);
      if (remote.status === 'PAID') {
        const { default: ReservationService } =
          require('./ReservationService') as typeof import('./ReservationService');
        for (const payment of remote.transactions) {
          if (!payment.reference || !Number.isSafeInteger(payment.amount) || payment.amount < 1) continue;
          await recordPaymentSource(link.id, payment, 'payos_api');
          await new ReservationService().confirmProviderPayment(reservationId, {
            linkId: link.id,
            amountVnd: payment.amount,
            externalReference: payment.reference,
          });
        }
      }
    }
    const { default: ReservationService } = require('./ReservationService') as typeof import('./ReservationService');
    return new ReservationService().detail(reservationId, userId);
  }
  // The payment link for what the order must pay upfront; an open link for the same amount is reused.
  async createLink(userId: number, orderId: number, locale = 'vi') {
    const order = await OrderModel.findOne({ where: { id: orderId, userId } });
    if (!order) throw HttpError.notFound();
    if (!order.paymentPlan || order.status !== 'PROCESSING')
      throw HttpError.conflict('This order has no payment to make online.');
    if (order.prepaidVnd >= order.upfrontDueVnd && order.prepaidVnd > 0)
      throw HttpError.conflict('The upfront payment is already received.', 'ALREADY_PAID');
    // Past its payment deadline an order is no longer payable (it is cancelled and its stock released).
    const dueAt = paymentDeadline(order);
    if (dueAt.getTime() <= Date.now())
      throw HttpError.conflict('This order passed its payment deadline. Order again from the bag.', 'PAYMENT_EXPIRED');
    const amountVnd = order.upfrontDueVnd;
    const open = await OrderPaymentLinkModel.findOne({
      where: { orderId, status: 'PENDING', amountVnd, expiresAt: { [Op.gt]: new Date(Date.now() + 2 * 60_000) } },
      order: [['id', 'DESC']],
    });
    if (open?.checkoutUrl) return this.linkView(open);
    const attempts = await OrderPaymentLinkModel.count({ where: { orderId } });
    if (attempts >= 50) throw HttpError.conflict('Too many payment attempts for this order. Contact the shop.');
    const expiresAt = new Date(Math.min(Date.now() + paymentLinkMinutes() * 60_000, dueAt.getTime()));
    const user = await UserModel.findByPk(userId, { attributes: ['email', 'firstName', 'lastName'] });
    const back = (outcome: string) =>
      `${shopPublicUrl()}/${locale === 'en' ? 'en' : 'vi'}/thank-you?orderId=${orderId}&payment=${outcome}`;
    const link = await saveWithFreshCode(2, orderId, attempts, (providerOrderCode) =>
      OrderPaymentLinkModel.create({
        orderId,
        provider: 'payos',
        providerOrderCode,
        amountVnd,
        expiresAt,
        status: 'PENDING',
      }),
    );
    try {
      let created;
      for (let retry = 0; retry < 3; retry++) {
        try {
          created = await payos().paymentRequests.create({
            orderCode: link.providerOrderCode,
            amount: amountVnd,
            // At most 9 characters without a payOS-linked account: the same memo staff use for manual transfers.
            description: transferMemo(orderId).slice(0, 9),
            returnUrl: back('return'),
            cancelUrl: back('cancel'),
            expiredAt: Math.floor(expiresAt.getTime() / 1000),
            buyerName: order.recipientName,
            buyerPhone: order.phone,
            buyerEmail: user?.email || undefined,
            items: [{ name: `Đơn hàng ${transferMemo(orderId)}`, quantity: 1, price: amountVnd }],
          });
          break;
        } catch (error: any) {
          const isCollision = error?.code === '231' || error?.code === 231 || String(error?.message).includes('231');
          if (isCollision && retry < 2) {
            await saveWithFreshCode(2, orderId, attempts + retry + 1, (providerOrderCode) =>
              link.update({ providerOrderCode }),
            );
            Logger.WARN(
              `payOS orderCode collision detected for order ${orderId}. Retrying with code ${link.providerOrderCode}...`,
            );
            continue;
          }
          throw error;
        }
      }
      await link.update(this.linkDetails(created!, transferMemo(orderId).slice(0, 9)));
      return this.linkView(link);
    } catch (error) {
      await link.update({ status: 'FAILED' });
      Logger.ERROR(`payOS link for order ${orderId} failed:`, (error as Error)?.message || error);
      throw HttpError.serviceUnavailable(
        'The payment page could not be opened. Please try again.',
        'PAYMENT_UNAVAILABLE',
      );
    }
  }

  // What the order page shows for a payment link: the VietQR, the receiving account and the countdown.
  private linkView(link: OrderPaymentLinkModel) {
    return {
      checkoutUrl: link.checkoutUrl!,
      amountVnd: link.amountVnd,
      expiresAt: link.expiresAt,
      serverTime: new Date(),
      qrCode: link.qrCode,
      bankBin: link.bankBin,
      accountNumber: link.accountNumber,
      accountName: link.accountName,
      description: link.description,
    };
  }

  // The order's payment link that is still open, without creating one (viewing an order never starts a payment).
  async openLink(userId: number, orderId: number) {
    const order = await OrderModel.findOne({ where: { id: orderId, userId } });
    if (!order) throw HttpError.notFound();
    const link = await OrderPaymentLinkModel.findOne({
      where: {
        orderId,
        checkoutSessionId: null,
        status: 'PENDING',
        amountVnd: order.upfrontDueVnd - order.prepaidVnd > 0 ? order.upfrontDueVnd : -1,
        expiresAt: { [Op.gt]: new Date() },
      },
      order: [['id', 'DESC']],
    });
    return {
      onlinePayment: paymentsEnabled(),
      paymentDueAt: paymentDeadline(order),
      link: link?.checkoutUrl ? this.linkView(link) : null,
    };
  }

  private linkDetails(created: Awaited<ReturnType<PayOSLike['paymentRequests']['create']>>, description: string) {
    return {
      paymentLinkId: created.paymentLinkId,
      checkoutUrl: created.checkoutUrl,
      qrCode: created.qrCode || null,
      bankBin: created.bin || null,
      accountNumber: created.accountNumber || null,
      accountName: created.accountName || null,
      description,
    };
  }

  // A payment link for the checkout session's upfront amount, valid until the session expires.
  async createSessionLink(
    session: CheckoutSessionModel,
    buyer: { name: string; phone: string; email: string | null },
    locale = 'vi',
  ) {
    const attempts = await OrderPaymentLinkModel.count({ where: { checkoutSessionId: session.id } });
    if (attempts >= 99) throw HttpError.conflict('Too many payment attempts for this checkout. Start again.');
    // At most 9 characters without a payOS-linked account.
    const description = `MUC${session.id}`.slice(0, 9);
    const back = (outcome: string) =>
      `${shopPublicUrl()}/${locale === 'en' ? 'en' : 'vi'}/thank-you?session=${session.id}&payment=${outcome}`;
    const link = await saveWithFreshCode(1, session.id, attempts, (providerOrderCode) =>
      OrderPaymentLinkModel.create({
        orderId: null,
        checkoutSessionId: session.id,
        provider: 'payos',
        providerOrderCode,
        amountVnd: session.upfrontDueVnd,
        expiresAt: session.expiresAt,
        status: 'PENDING',
      }),
    );
    try {
      let created;
      for (let retry = 0; retry < 3; retry++) {
        try {
          created = await payos().paymentRequests.create({
            orderCode: link.providerOrderCode,
            amount: session.upfrontDueVnd,
            description,
            returnUrl: back('return'),
            cancelUrl: back('cancel'),
            expiredAt: Math.floor(session.expiresAt.getTime() / 1000),
            buyerName: buyer.name,
            buyerPhone: buyer.phone,
            buyerEmail: buyer.email || undefined,
            items: [{ name: `Thanh toán ${description}`, quantity: 1, price: session.upfrontDueVnd }],
          });
          break;
        } catch (error: any) {
          const isCollision = error?.code === '231' || error?.code === 231 || String(error?.message).includes('231');
          if (isCollision && retry < 2) {
            await saveWithFreshCode(1, session.id, attempts + retry + 1, (providerOrderCode) =>
              link.update({ providerOrderCode }),
            );
            Logger.WARN(
              `payOS orderCode collision detected for session ${session.id}. Retrying with code ${link.providerOrderCode}...`,
            );
            continue;
          }
          throw error;
        }
      }
      await link.update(this.linkDetails(created!, description));
      return link;
    } catch (error) {
      await link.update({ status: 'FAILED' });
      Logger.ERROR(`payOS link for checkout ${session.id} failed:`, (error as Error)?.message || error);
      throw HttpError.serviceUnavailable(
        'The payment QR could not be created. Please try again.',
        'PAYMENT_UNAVAILABLE',
      );
    }
  }

  // Asks payOS about the session's open links; a confirmed payment is settled (and the order created).
  async syncSession(sessionId: number) {
    const links = await OrderPaymentLinkModel.findAll({
      where: { checkoutSessionId: sessionId, status: { [Op.in]: ['PENDING', 'PROCESSING'] } },
      order: [['id', 'ASC']],
    });
    for (const link of links) {
      try {
        const remote = await payos().paymentRequests.get(link.providerOrderCode);
        for (const payment of remote.transactions) await recordPaymentSource(link.id, payment, 'payos_api');
        if (remote.status === 'PAID') {
          const reference = remote.transactions[0]?.reference || `LINK${link.providerOrderCode}`;
          await checkoutService().settlePayment(link.id, remote.amountPaid, reference);
        } else if (['CANCELLED', 'EXPIRED', 'FAILED'].includes(remote.status))
          await closeLink(link, remote.status as 'CANCELLED');
      } catch (error) {
        Logger.WARN(`payOS status for link ${link.providerOrderCode} unavailable: ${(error as Error).message}`);
      }
    }
  }

  // Cancels an order's open payment QRs at payOS (the order was cancelled: nothing more may be paid into it).
  async cancelOrderLinks(orderId: number, reason: string) {
    const links = await OrderPaymentLinkModel.findAll({
      where: { orderId, checkoutSessionId: null, status: { [Op.in]: ['PENDING', 'PROCESSING'] } },
    });
    for (const link of links) {
      try {
        await payos().paymentRequests.cancel?.(link.providerOrderCode, reason.slice(0, 100));
      } catch (error) {
        Logger.WARN(`payOS cancel of link ${link.providerOrderCode} failed: ${(error as Error).message}`);
      }
      await closeLink(link, 'CANCELLED');
    }
  }

  // Cancels the session's open links at payOS (best effort: an expired link cannot be paid anyway).
  async cancelSessionLinks(sessionId: number, reason: string) {
    const links = await OrderPaymentLinkModel.findAll({
      where: { checkoutSessionId: sessionId, status: { [Op.in]: ['PENDING', 'PROCESSING'] } },
    });
    for (const link of links) {
      try {
        await payos().paymentRequests.cancel?.(link.providerOrderCode, reason.slice(0, 100));
      } catch (error) {
        Logger.WARN(`payOS cancel of link ${link.providerOrderCode} failed: ${(error as Error).message}`);
      }
      await closeLink(link, 'CANCELLED');
    }
  }

  // payOS webhook: signature verified by the SDK; unknown order codes (payOS's own test call) are acknowledged.
  async webhook(body: unknown) {
    let data;
    try {
      data = await payos().webhooks.verify(body);
    } catch {
      throw HttpError.unauthorized('Invalid payment signature.');
    }
    if (data.code !== '00') return { recorded: false };
    const link = await OrderPaymentLinkModel.findOne({ where: { providerOrderCode: data.orderCode } });
    if (!link) return { recorded: false };
    await recordPaymentSource(link.id, data, 'payos_webhook');
    if (link.reservationId) {
      const { default: ReservationService } = require('./ReservationService') as typeof import('./ReservationService');
      await new ReservationService().confirmProviderPayment(link.reservationId, {
        linkId: link.id,
        amountVnd: data.amount,
        externalReference: data.reference,
      });
    } else if (link.checkoutSessionId) await checkoutService().settlePayment(link.id, data.amount, data.reference);
    else await this.settle(link.id, data.amount, data.reference);
    return { recorded: true };
  }

  // Asks payOS for the status of the order's open links (the return page, and staff). Settles a confirmed payment.
  async sync(orderId: number, userId: number, admin = false) {
    const order = await OrderModel.findOne({ where: { id: orderId, ...(admin ? {} : { userId }) } });
    if (!order) throw HttpError.notFound();
    const links = await OrderPaymentLinkModel.findAll({
      where: { orderId, checkoutSessionId: null, status: { [Op.in]: ['PENDING', 'PROCESSING', 'UNDERPAID'] } },
      order: [['id', 'ASC']],
    });
    for (const link of links) {
      try {
        const remote = await payos().paymentRequests.get(link.providerOrderCode);
        for (const payment of remote.transactions) await recordPaymentSource(link.id, payment, 'payos_api');
        if (remote.status === 'PAID') {
          const reference = remote.transactions[0]?.reference || `LINK${link.providerOrderCode}`;
          await this.settle(link.id, remote.amountPaid, reference);
        } else if (['CANCELLED', 'EXPIRED', 'FAILED'].includes(remote.status))
          await closeLink(link, remote.status as 'CANCELLED');
      } catch (error) {
        Logger.WARN(`payOS status for link ${link.providerOrderCode} unavailable: ${(error as Error).message}`);
      }
    }
    const fresh = await OrderModel.findByPk(orderId);
    return {
      orderId,
      paid: !!fresh && fresh.prepaidVnd >= fresh.upfrontDueVnd && fresh.prepaidVnd > 0,
      prepaidVnd: fresh?.prepaidVnd ?? 0,
      upfrontDueVnd: fresh?.upfrontDueVnd ?? 0,
      onlinePayment: paymentsEnabled(),
    };
  }

  // Records a provider-confirmed payment exactly once: as the order's upfront receipt, or as a top-up when a receipt
  // already exists. Money that cannot be applied (cancelled order, wrong amount) alerts staff for a refund.
  private async settle(linkId: number, amountVnd: number, reference: string) {
    const externalReference = `PAYOS-${reference}`
      .toUpperCase()
      .replace(/[^A-Z0-9:_.-]/g, '')
      .slice(0, 128);
    let orderId = 0,
      applied = false,
      problem: string | null = null;
    await DatabaseProvider.getInstance().transaction(async (transaction) => {
      const link = await OrderPaymentLinkModel.findByPk(linkId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!link || link.status === 'PAID' || !link.orderId) return;
      orderId = link.orderId;
      const order = await OrderModel.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!order) return;
      await link.update(
        {
          status: amountVnd >= link.amountVnd ? 'PAID' : 'UNDERPAID',
          paidAt: new Date(),
          reference: externalReference,
        },
        { transaction },
      );
      if (amountVnd < link.amountVnd) {
        problem = `Khách chuyển ${amountVnd} VND, thiếu so với ${link.amountVnd} VND.`;
        return;
      }
      const hasReceipt = order.prepaidVnd > 0;
      // What the order can take; anything above it is the customer's money to give back.
      const excessVnd = Math.max(0, amountVnd - (order.total - order.prepaidVnd));
      try {
        if (!order.userId) throw HttpError.conflict('Guest direct sales do not use website payment links.');
        await new OrderService().recordProviderPrepayment(
          orderId,
          order.userId,
          {
            kind: hasReceipt ? 'topup' : 'receipt',
            amountVnd: Math.min(amountVnd, order.total - order.prepaidVnd),
            externalReference,
            reason: `payOS verified payment, link ${link.providerOrderCode}`,
            moneyVerified: true,
          },
          'payos',
          transaction,
        );
        applied = true;
        if (excessVnd > 0)
          problem = `Khách chuyển dư ${formatVND(excessVnd, 'vi')} so với số còn phải trả của đơn (đã ghi nhận ${formatVND(amountVnd - excessVnd, 'vi')}). Cần hoàn phần dư cho khách.`;
      } catch (error) {
        problem = `Không ghi nhận được khoản payOS ${externalReference}: ${(error as Error).message}`;
      }
    });
    if (problem && orderId) {
      await this.notices.alertAdmins({
        kind: 'payment_problem',
        orderId,
        dedupeKey: `order:${orderId}:payos-problem:${externalReference}`,
        title: 'Thanh toán online cần kiểm tra',
        content: `Mã đơn: ${transferMemo(orderId)}\n${problem}\nKiểm tra và hoàn tiền nếu cần.\nXem đơn: ${adminOrderUrl(orderId)}`,
      });
    }
    this.notices.dispatchSoon();
    if (applied) OrderService.afterUpfrontPayment(orderId);
  }
}
