import { Injectable } from '@nestjs/common';
import { Op, QueryTypes, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '../../../../../common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '../../../../../platform/database/sequelize-transaction.js';
import type { IPaymentLinkRepository } from '../../application/ports/payment-link.repository.interface.js';
import type { IPayableRef } from '../../domain/payable.js';
import { OPEN_LINK_STATUSES, PaymentLink, type PaymentLinkStatus } from '../../domain/payment-link.js';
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
    // Rows of today's shop may have no deadline: nobody can pay them any more.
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

  async nextId(transaction: ITransaction): Promise<number> {
    const [row] = await this.sequelize.query<{ id: number }>(
      `SELECT nextval(pg_get_serial_sequence('payments.payment_link', 'id'))::integer AS id`,
      { type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
    );
    if (!row) throw new Error('The sequence of payments.payment_link gave no id.');
    return row.id;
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

  async listByStatus(payable: IPayableRef, statuses: readonly PaymentLinkStatus[]): Promise<PaymentLink[]> {
    const rows = await PaymentLinkModel.findAll({
      where: { ...ofPayable(payable), status: { [Op.in]: [...statuses] } },
      order: [['id', 'ASC']],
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
