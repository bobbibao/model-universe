import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IGuaranteeRepository } from '../../../application/guarantees/ports/guarantee.repository.interface.js';
import {
  Guarantee,
  GUARANTEE_CANCELLED,
  type IGuaranteeTransfer,
  type INewGuarantee,
  type IRecordedGuaranteeTransfer,
} from '../../../domain/guarantees/guarantee.entity.js';
import { PartnerGuaranteePaymentModel } from './partner-guarantee-payment.model.js';
import { PartnerGuaranteeModel } from './partner-guarantee.model.js';
import { PartnerListingEventModel } from '../listings/partner-listing-event.model.js';

const toTransfer = (row: PartnerGuaranteePaymentModel): IRecordedGuaranteeTransfer => ({
  id: row.id as number,
  guaranteeId: row.guaranteeId,
  kind: row.kind,
  amountVnd: row.amountVnd,
  externalReference: row.externalReference,
  reason: row.reason,
  actorUserId: row.actorUserId,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizeGuaranteeRepository implements IGuaranteeRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'marketplace.partner_guarantee', transaction);
  }

  async add(guarantee: INewGuarantee, transaction: ITransaction): Promise<void> {
    const { listingId, acceptedByUserId, terms, ...columns } = guarantee;
    const { productValueVnd, requiredVnd, ...kept } = terms;
    await PartnerGuaranteeModel.create(
      {
        ...columns,
        productId: listingId,
        actorUserId: acceptedByUserId,
        productValueVnd,
        requiredVnd,
        terms: kept,
      },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  async list(listingIds: readonly number[], transaction?: ITransaction): Promise<Guarantee[]> {
    const options = { transaction: transaction ? toSequelizeTransaction(transaction) : null };
    const rows = await PartnerGuaranteeModel.findAll({
      where: { productId: [...listingIds] },
      order: [['id', 'DESC']],
      ...options,
    });
    const guaranteeId = rows.map(({ id }) => id as number);
    const transfers = await PartnerGuaranteePaymentModel.findAll({
      where: { guaranteeId },
      order: [['id', 'ASC']],
      ...options,
    });
    const cancellations = await PartnerListingEventModel.findAll({
      where: { productId: [...listingIds], action: GUARANTEE_CANCELLED },
      ...options,
    });
    const cancelled = new Set(cancellations.map(({ details }) => details.guaranteeId));
    return rows.map((row) =>
      Guarantee.restore({
        id: row.id as number,
        listingId: row.productId,
        partnerId: row.partnerId,
        listingVersion: row.listingVersion,
        acceptedByUserId: row.actorUserId,
        terms: { ...row.terms, productValueVnd: row.productValueVnd, requiredVnd: row.requiredVnd },
        createdAt: row.createdAt as Date,
        isCancelled: cancelled.has(row.id),
        transfers: transfers.filter((transfer) => transfer.guaranteeId === row.id).map(toTransfer),
      }),
    );
  }

  async findTransfer(externalReference: string, transaction: ITransaction): Promise<IRecordedGuaranteeTransfer | null> {
    const row = await PartnerGuaranteePaymentModel.findOne({
      where: { externalReference },
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toTransfer(row);
  }

  async addTransfer({ props }: Guarantee, transfer: IGuaranteeTransfer, transaction: ITransaction): Promise<void> {
    await PartnerGuaranteePaymentModel.create(
      { ...transfer, guaranteeId: props.id, bankSnapshot: props.terms.bank },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }
}
