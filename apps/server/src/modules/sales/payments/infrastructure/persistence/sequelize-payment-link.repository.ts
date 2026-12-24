import { Injectable } from '@nestjs/common';
import { Op, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IPaymentLinkRepository } from '../../application/ports/payment-link.repository.interface.js';
import type { IPayableRef } from '../../domain/payable.js';
import { OPEN_LINK_STATUSES, PaymentLink, type PaymentLinkStatus } from '../../domain/payment-link.entity.js';
import { PaymentLinkModel } from './payment-link.model.js';

const toRow = ({ props, description }: PaymentLink) => {
  const { payable, details, ...columns } = props;
  return { ...columns, ...details, description, payableType: payable.type, payableId: payable.id };
};

const toLink = (row: PaymentLinkModel): PaymentLink => {
  const { providerLinkId, checkoutUrl, qrCode, bankBin, accountNumber, accountName } = row;
  return PaymentLink.restore({
    id: row.id as number,
    payable: { type: row.payableType, id: row.payableId },
    providerOrderCode: Number(row.providerOrderCode),
    orderId: row.orderId,
    amountVnd: row.amountVnd,
    // A link without a deadline cannot be paid any more.
    expiresAt: row.expiresAt ?? (row.createdAt as Date),
    status: row.status,
    details:
      providerLinkId && checkoutUrl
        ? { providerLinkId, checkoutUrl, qrCode, bankBin, accountNumber, accountName }
        : null,
    paidAt: row.paidAt,
    externalReference: row.externalReference,
  });
};

const ofPayable = ({ type, id }: IPayableRef) => ({ payableType: type, payableId: id });

@Injectable()
export class SequelizePaymentLinkRepository implements IPaymentLinkRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'payments.payment_link', transaction);
  }

  async add(link: PaymentLink, transaction: ITransaction): Promise<void> {
    await PaymentLinkModel.create(toRow(link), { transaction: toSequelizeTransaction(transaction) });
  }

  lockById(id: number, transaction: ITransaction): Promise<PaymentLink | null> {
    return this.lock({ id }, transaction);
  }

  lockByProviderOrderCode(providerOrderCode: number, transaction: ITransaction): Promise<PaymentLink | null> {
    return this.lock({ providerOrderCode }, transaction);
  }

  async save(link: PaymentLink, transaction: ITransaction): Promise<void> {
    await PaymentLinkModel.update(toRow(link), {
      where: { id: link.props.id },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  countAttempts(payable: IPayableRef, transaction: ITransaction): Promise<number> {
    return PaymentLinkModel.count({
      where: ofPayable(payable),
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async findPayable(
    payable: IPayableRef,
    amountVnd: number,
    payableAfter: Date,
    transaction?: ITransaction,
  ): Promise<PaymentLink | null> {
    const row = await PaymentLinkModel.findOne({
      where: {
        ...ofPayable(payable),
        amountVnd,
        status: 'PENDING',
        expiresAt: { [Op.gt]: payableAfter },
        checkoutUrl: { [Op.ne]: null },
      },
      order: [['id', 'DESC']],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toLink(row);
  }

  async listByStatus(
    payable: IPayableRef,
    statuses: readonly PaymentLinkStatus[],
    transaction?: ITransaction,
  ): Promise<PaymentLink[]> {
    const rows = await PaymentLinkModel.findAll({
      where: { ...ofPayable(payable), status: { [Op.in]: [...statuses] } },
      order: [['id', 'ASC']],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return rows.map(toLink);
  }

  async listUnchecked(filter: {
    readonly checkedBefore: Date;
    readonly expiresAfter: Date;
    readonly limit: number;
  }): Promise<PaymentLink[]> {
    const rows = await PaymentLinkModel.findAll({
      where: {
        status: { [Op.in]: [...OPEN_LINK_STATUSES] },
        expiresAt: { [Op.gt]: filter.expiresAfter },
        updatedAt: { [Op.lt]: filter.checkedBefore },
      },
      order: [['updatedAt', 'ASC']],
      limit: filter.limit,
    });
    return rows.map(toLink);
  }

  async markChecked(id: number): Promise<void> {
    // `Model.update()` does nothing when only the timestamp would change.
    await this.sequelize.query('UPDATE payments.payment_link SET updated_at = now() WHERE id = :id', {
      replacements: { id },
    });
  }

  private async lock(where: WhereOptions, transaction: ITransaction): Promise<PaymentLink | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await PaymentLinkModel.findOne({
      where,
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toLink(row);
  }
}
