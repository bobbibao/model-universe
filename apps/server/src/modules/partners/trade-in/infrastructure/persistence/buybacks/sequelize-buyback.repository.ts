import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { omit } from '#common/domain/omit.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IBuybackRepository,
  INewPayout,
  IPayout,
} from '../../../application/buybacks/ports/buyback.repository.interface.js';
import type { INewRequestEvent, IRequestEvent } from '../../../application/shared/ports/request-event.interface.js';
import { Buyback, type IBuybackProps } from '../../../domain/buybacks/buyback.entity.js';
import { BuybackEventModel } from './buyback-event.model.js';
import { BuybackPayoutModel } from './buyback-payout.model.js';
import { BuybackRequestModel } from './buyback-request.model.js';
import { lockRequestKey, NEWEST_FIRST, optionally, PAGE_SIZE } from '../shared/request-queries.js';

/** Namespace of the advisory locks on request keys; today's shop uses the same one. */
const REQUEST_KEY_LOCK = 836_208;

const toBuyback = (row: BuybackRequestModel): Buyback =>
  Buyback.restore(omit(row.get({ plain: true }) as IBuybackProps & { readonly updatedAt: Date }, 'updatedAt'));

const toPayout = (row: BuybackPayoutModel): IPayout => ({
  id: row.id as number,
  buybackRequestId: row.buybackRequestId,
  actorUserId: row.actorUserId,
  amountVnd: row.amountVnd,
  direction: row.direction,
  externalReference: row.externalReference,
  reason: row.reason,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizeBuybackRepository implements IBuybackRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'trade_in.buyback_request', transaction);
  }

  async findByKey(userId: number, requestKey: string, transaction: ITransaction): Promise<Buyback | null> {
    await lockRequestKey(this.sequelize, REQUEST_KEY_LOCK, { userId, requestKey }, transaction);
    const row = await BuybackRequestModel.findOne({ where: { userId, requestKey }, ...optionally(transaction) });
    return row && toBuyback(row);
  }

  async add(buyback: Buyback, transaction: ITransaction): Promise<void> {
    await BuybackRequestModel.create({ ...buyback.props }, optionally(transaction));
  }

  async find(id: number): Promise<Buyback | null> {
    const row = await BuybackRequestModel.findByPk(id);
    return row && toBuyback(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<Buyback | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await BuybackRequestModel.findByPk(id, {
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toBuyback(row);
  }

  async save(buyback: Buyback, transaction: ITransaction): Promise<void> {
    await BuybackRequestModel.update(omit(buyback.props, 'id', 'createdAt'), {
      where: { id: buyback.props.id },
      ...optionally(transaction),
    });
  }

  async list(userId?: number): Promise<Buyback[]> {
    const rows = await BuybackRequestModel.findAll({
      where: userId === undefined ? {} : { userId },
      order: NEWEST_FIRST,
      limit: PAGE_SIZE,
    });
    return rows.map(toBuyback);
  }

  async addEvent({ requestId, ...event }: INewRequestEvent, transaction: ITransaction): Promise<void> {
    await BuybackEventModel.create({ ...event, buybackRequestId: requestId }, optionally(transaction));
  }

  async listEvents(buybackRequestId: number, transaction?: ITransaction): Promise<IRequestEvent[]> {
    const rows = await BuybackEventModel.findAll({
      where: { buybackRequestId },
      order: [['id', 'ASC']],
      ...optionally(transaction),
    });
    return rows.map(({ id, actorUserId, action, details, createdAt }) => ({
      id: id as number,
      requestId: buybackRequestId,
      actorUserId,
      action,
      details,
      createdAt: createdAt as Date,
    }));
  }

  async addPayout(payout: INewPayout, transaction: ITransaction): Promise<void> {
    await BuybackPayoutModel.create({ ...payout }, optionally(transaction));
  }

  async findPayout(
    where: Pick<IPayout, 'buybackRequestId'> | Pick<IPayout, 'externalReference'>,
    transaction?: ITransaction,
  ): Promise<IPayout | null> {
    const row = await BuybackPayoutModel.findOne({ where, ...optionally(transaction) });
    return row && toPayout(row);
  }
}
