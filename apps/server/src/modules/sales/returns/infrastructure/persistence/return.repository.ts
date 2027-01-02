import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  INewReturn,
  INewReturnEvent,
  IReturnEvent,
  IReturnRepository,
  IReturnSearch,
} from '../../application/ports/return.repository.interface.js';
import { ReturnRequest } from '../../domain/return.entity.js';
import { ReturnEventModel } from './return-event.model.js';
import { ReturnItemModel } from './return-item.model.js';
import { ReturnRequestModel } from './return-request.model.js';
import { BY_TURN, returnsWhere } from './return.search.js';

const optionally = (transaction?: ITransaction) =>
  transaction ? { transaction: toSequelizeTransaction(transaction) } : {};

/** A query of its own, so that a lock is on the return only. */
const LINES = { model: ReturnItemModel, separate: true, order: [['id', 'ASC']] as [string, string][] };

const toReturn = (row: ReturnRequestModel): ReturnRequest =>
  ReturnRequest.restore({
    id: row.id as number,
    orderId: row.orderId,
    customerUserId: row.userId,
    status: row.status,
    customerNote: row.customerNote,
    adminNote: row.adminNote,
    receivedAt: row.receivedAt,
    processedAt: row.processedAt,
    processedByUserId: row.processedByUserId,
    resolutionVersion: row.resolutionVersion,
    resolutionStatus: row.resolutionStatus,
    resolutionTerms: row.resolutionTerms,
    isReplacementReserved: row.resolutionInventoryAllocated,
    confirmedAt: row.confirmedAt,
    confirmedByUserId: row.confirmedByUserId,
    isOpenedByShop: row.isOpenedByShop,
    evidenceRequest:
      row.evidenceNote === null || row.evidenceDueAt === null
        ? null
        : { note: row.evidenceNote, dueAt: row.evidenceDueAt },
    createdAt: row.createdAt as Date,
    lines: row.items.map((item) => ({
      id: item.id as number,
      orderItemId: item.orderItemId,
      quantity: item.quantity,
      reason: item.reason,
      condition: item.condition,
      refundAmountVnd: item.refundAmountVnd,
      restockedAt: item.restockedAt,
    })),
  });

const toEvent = ({ id, returnRequestId, action, details, createdAt }: ReturnEventModel): IReturnEvent => {
  const { version, terms, note, externalReference } = details;
  return {
    id: id as number,
    returnId: returnRequestId,
    action,
    version,
    terms,
    note,
    ...(externalReference !== undefined && {
      fulfillment: { externalReference, details: details.details ?? '', refundId: details.refundId ?? null },
    }),
    createdAt: createdAt as Date,
  };
};

@Injectable()
export class ReturnRepository implements IReturnRepository {
  async add(
    { orderId, customerUserId, customerNote, lines, isOpenedByShop = false }: INewReturn,
    transaction: ITransaction,
  ): Promise<number> {
    const row = await ReturnRequestModel.create(
      { orderId, userId: customerUserId, customerNote, resolutionStatus: 'pending', isOpenedByShop },
      optionally(transaction),
    );
    const id = row.id as number;
    await ReturnItemModel.bulkCreate(
      lines.map((line) => ({ ...line, returnRequestId: id })),
      optionally(transaction),
    );
    return id;
  }

  async find(id: number, transaction?: ITransaction): Promise<ReturnRequest | null> {
    const row = await ReturnRequestModel.findByPk(id, { include: [LINES], ...optionally(transaction) });
    return row && toReturn(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<ReturnRequest | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await ReturnRequestModel.findByPk(id, {
      include: [LINES],
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toReturn(row);
  }

  async save({ props }: ReturnRequest, transaction: ITransaction): Promise<void> {
    const { id, lines, isReplacementReserved, evidenceRequest, ...columns } = props;
    const { status, adminNote, receivedAt, processedAt, processedByUserId } = columns;
    const { resolutionVersion, resolutionStatus, resolutionTerms, confirmedAt, confirmedByUserId } = columns;
    await ReturnRequestModel.update(
      {
        status,
        adminNote,
        receivedAt,
        processedAt,
        processedByUserId,
        resolutionVersion,
        resolutionStatus,
        resolutionTerms,
        resolutionInventoryAllocated: isReplacementReserved,
        confirmedAt,
        confirmedByUserId,
        evidenceNote: evidenceRequest?.note ?? null,
        evidenceDueAt: evidenceRequest?.dueAt ?? null,
      },
      { where: { id }, ...optionally(transaction) },
    );
    for (const { id: lineId, condition, refundAmountVnd, restockedAt } of lines)
      await ReturnItemModel.update(
        { condition, refundAmountVnd, restockedAt },
        { where: { id: lineId }, ...optionally(transaction) },
      );
  }

  async listOfOrder(orderId: number, transaction?: ITransaction): Promise<ReturnRequest[]> {
    const rows = await ReturnRequestModel.findAll({
      where: { orderId },
      include: [LINES],
      order: [['id', 'DESC']],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return rows.map(toReturn);
  }

  async search({ page, perPage, ...search }: IReturnSearch): Promise<IPage<ReturnRequest>> {
    const { rows, count: total } = await ReturnRequestModel.findAndCountAll({
      where: returnsWhere(search),
      include: [LINES],
      order: [BY_TURN, ['createdAt', 'DESC'], ['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
      distinct: true,
    });
    return { items: rows.map(toReturn), total, page, perPage };
  }

  async requestedQuantities(orderId: number, transaction?: ITransaction): Promise<ReadonlyMap<number, number>> {
    const rows = await ReturnRequestModel.findAll({
      where: { orderId, status: { [Op.ne]: 'REJECTED' } },
      include: [LINES],
      ...optionally(transaction),
    });
    const quantities = new Map<number, number>();
    for (const { orderItemId, quantity } of rows.flatMap(({ items }) => items))
      quantities.set(orderItemId, (quantities.get(orderItemId) ?? 0) + quantity);
    return quantities;
  }

  async listOrdersOf(customerUserId: number): Promise<{ orderId: number; isWaiting: boolean }[]> {
    const rows = await ReturnRequestModel.findAll({
      where: { userId: customerUserId },
      attributes: ['orderId', 'status'],
      order: [['id', 'ASC']],
    });
    return rows.map(({ orderId, status }) => ({ orderId, isWaiting: status === 'REQUESTED' }));
  }

  async addEvent(event: INewReturnEvent, transaction: ITransaction): Promise<void> {
    const { returnId, actorUserId, action, version, terms, note, fulfillment } = event;
    await ReturnEventModel.create(
      {
        returnRequestId: returnId,
        actorUserId,
        action,
        productId: terms?.replacement?.productId ?? null,
        details: { version, terms: terms ?? null, ...(note && { note }), ...fulfillment },
      },
      optionally(transaction),
    );
  }

  async listEvents(returnIds: readonly number[], transaction?: ITransaction): Promise<IReturnEvent[]> {
    const rows = await ReturnEventModel.findAll({
      where: { returnRequestId: [...returnIds] },
      order: [['id', 'ASC']],
      ...optionally(transaction),
    });
    return rows.map(toEvent);
  }

  async hasSettledReturn(refundId: number, transaction: ITransaction): Promise<boolean> {
    const settled = await ReturnEventModel.count({
      where: { action: 'resolved', details: { refundId } },
      ...optionally(transaction),
    });
    return settled > 0;
  }
}
