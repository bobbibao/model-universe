import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#platform/database/sequelize-transaction.js';
import type { IProviderPayment, IProviderTransaction } from '../../application/ports/payment-gateway.interface.js';
import type { INewLedgerEntry, IPaymentLedger } from '../../application/ports/payment-ledger.interface.js';
import { equivalentReferences } from '../../domain/external-reference.js';
import type { IRecordedTransfer } from '../../domain/ledger-entry.js';
import type { SourceRefundPurpose } from '../../domain/refund.js';
import type { IPaymentSource } from '../../domain/source-account.js';
import { OrderPrepaymentModel } from './order-prepayment.model.js';
import { OrderReceiptModel } from './order-receipt.model.js';
import { PaymentLinkModel } from './payment-link.model.js';
import { PaymentSourceModel } from './payment-source.model.js';

/** Namespace of the advisory locks on bank references, the same as in today's shop. */
const REFERENCE_LOCK = 836_210;

@Injectable()
export class SequelizePaymentLedger implements IPaymentLedger {
  constructor(private readonly sequelize: Sequelize) {}

  async lockReference(externalReference: string, transaction: ITransaction): Promise<void> {
    const [bareReference] = equivalentReferences(externalReference);
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:namespace, hashtext(:bareReference))', {
      replacements: { namespace: REFERENCE_LOCK, bareReference },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async findByReference(externalReference: string, transaction: ITransaction): Promise<IRecordedTransfer | null> {
    const [entry] = await this.sequelize.query<IRecordedTransfer>(
      `SELECT order_id AS "orderId", kind, amount_vnd::float8 AS "amountVnd"
         FROM payments.recorded_transfer WHERE upper(external_reference) IN (:references)
        ORDER BY order_id NULLS LAST LIMIT 1`,
      {
        replacements: { references: equivalentReferences(externalReference) },
        type: QueryTypes.SELECT,
        transaction: toSequelizeTransaction(transaction),
      },
    );
    return entry ?? null;
  }

  async refundedVnd(orderId: number, transaction: ITransaction): Promise<number> {
    const sum = OrderPrepaymentModel.sum('amountVnd', {
      where: { orderId, kind: 'refund' },
      transaction: toSequelizeTransaction(transaction),
    });
    // Without rows it is null, whatever its type says.
    return (await sum) || 0;
  }

  async add({ kind, ...entry }: INewLedgerEntry, transaction: ITransaction): Promise<void> {
    const options = { transaction: toSequelizeTransaction(transaction) };
    if (kind === 'collection') await OrderReceiptModel.create(entry, options);
    else await OrderPrepaymentModel.create({ ...entry, kind }, options);
  }

  async addSources(
    linkId: number,
    { transactions, verifiedBy }: Pick<IProviderPayment, 'transactions' | 'verifiedBy'>,
    transaction: ITransaction,
  ): Promise<IProviderTransaction[]> {
    const added: IProviderTransaction[] = [];
    for (const source of transactions) {
      const [, isNew] = await PaymentSourceModel.findOrCreate({
        where: { provider: 'payos', reference: source.reference },
        defaults: { ...source, linkId, verifiedBy },
        transaction: toSequelizeTransaction(transaction),
      });
      if (isNew) added.push(source);
    }
    return added;
  }

  async listSources(
    purpose: SourceRefundPurpose,
    entityId: number,
    transaction: ITransaction,
  ): Promise<IPaymentSource[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const links = await PaymentLinkModel.findAll({
      where:
        purpose === 'purchase_refund' ? { orderId: entityId } : { payableType: 'reservation', payableId: entityId },
      attributes: ['id'],
      transaction: inTransaction,
    });
    const rows = await PaymentSourceModel.findAll({
      where: { linkId: links.map(({ id }) => id as number) },
      order: [['id', 'ASC']],
      transaction: inTransaction,
    });
    return rows.map(({ id, amountVnd, bankBin, bankName, accountNumber, accountName }) => ({
      id: id as number,
      amountVnd,
      bankBin,
      bankName,
      accountNumber,
      accountName,
    }));
  }
}
