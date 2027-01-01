import { Inject, Injectable } from '@nestjs/common';
import { QueryTypes, type Transaction, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { z } from 'zod';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { productRestockedEvent } from '#events/engagement.events.js';
import { type ISaleItem, ProductsFacade } from '../../../catalog/products/index.js';
import { IdentityFacade } from '../../identity/index.js';
import type { RestockDto, RestocksDto } from '../dto/restock.dto.js';
import { RestockSubscriptionModel } from '../models/restock-subscription.model.js';

const MAX_SUBSCRIPTIONS = 100;
const BATCH_SIZE = 500;

const TAKE_RESTOCKED = `
  WITH due AS (
    SELECT id FROM engagement.restock_subscription
     WHERE active AND product_id IN (:productIds) AND user_id IN (:userIds)
     ORDER BY id LIMIT :limit FOR UPDATE SKIP LOCKED)
  UPDATE engagement.restock_subscription s SET active = false, notified_at = now(), updated_at = now()
    FROM due WHERE s.id = due.id
  RETURNING s.id AS "subscriptionId", s.cycle, s.user_id AS "userId", s.product_id AS "productId"`;

type RestockedEvent = z.infer<typeof productRestockedEvent.schema>;
type TakenRow = Pick<RestockedEvent, 'subscriptionId' | 'cycle' | 'userId' | 'productId'>;

/** Customers who want to hear when sold-out goods are back. */
@Injectable()
export class RestocksService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly products: ProductsFacade,
    private readonly identity: IdentityFacade,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async list(userId: number): Promise<RestocksDto> {
    const rows = await RestockSubscriptionModel.findAll({
      where: { userId },
      order: [['id', 'DESC']],
      limit: MAX_SUBSCRIPTIONS,
    });
    const products = await this.products.findSaleItems(rows.map(({ productId }) => productId));
    return rows.map(({ productId, isActive, notifiedAt }) => {
      const product = products.get(productId);
      return {
        productId,
        isActive,
        notifiedAt: notifiedAt?.toISOString() ?? null,
        product: product?.isSellable ? { slug: product.slug, name: product.name, stock: product.stock } : null,
      };
    });
  }

  /** Starts or stops waiting for a product. Doing either again changes nothing. */
  async follow(userId: number, productId: number, isActive: boolean): Promise<RestockDto> {
    await this.sequelize.transaction(async (transaction) => {
      // Two requests of one customer could each see 99 subscriptions.
      await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('restock_subscriptions'), :userId)`, {
        replacements: { userId },
        transaction,
      });
      const row = await RestockSubscriptionModel.findOne({ where: { userId, productId }, transaction, lock: true });
      if (!isActive) await row?.update({ isActive }, { transaction });
      else if (!row?.isActive) await this.start(userId, productId, row, transaction);
    });
    return { productId, isActive };
  }

  /** The minute job: whoever waited hears it once and then no longer waits. */
  announce(): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const products = await this.listBackOnSale(transaction);
      const userIds = await this.listWaiting([...products.keys()], transaction);
      if (userIds.length === 0) return;
      const taken = await this.sequelize.query<TakenRow>(TAKE_RESTOCKED, {
        replacements: { productIds: [...products.keys()], userIds, limit: BATCH_SIZE },
        type: QueryTypes.SELECT,
        transaction: toSequelizeTransaction(transaction),
      });
      const events = taken.flatMap((subscription) => {
        const product = products.get(subscription.productId);
        if (!product) return [];
        const { name: productName, slug, stock } = product;
        return [productRestockedEvent.of({ ...subscription, productName, slug, stock })];
      });
      if (events.length > 0) await this.events.publish(events, { transaction });
    });
  }

  /** Only goods that are on sale now, so that ones that stay sold out never hold up the others. */
  private async listBackOnSale(transaction: ITransaction): Promise<ReadonlyMap<number, ISaleItem>> {
    const productIds = await this.distinct('productId', { isActive: true }, transaction);
    const products = await this.products.findSaleItems(productIds, transaction);
    return new Map([...products].filter(([, { isSellable, stock }]) => isSellable && stock > 0));
  }

  /** Whoever may still sign in; the others would hold up the queue as well. */
  private async listWaiting(productIds: readonly number[], transaction: ITransaction): Promise<number[]> {
    if (productIds.length === 0) return [];
    const userIds = await this.distinct('userId', { isActive: true, productId: [...productIds] }, transaction);
    const contacts = await this.identity.contactsOf(userIds, transaction);
    return userIds.filter((id) => contacts.get(id)?.isActive);
  }

  private async distinct(
    column: 'userId' | 'productId',
    where: WhereOptions,
    transaction: ITransaction,
  ): Promise<number[]> {
    const rows = await RestockSubscriptionModel.findAll({
      attributes: [column],
      where,
      group: [column],
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map((row) => row[column]);
  }

  private async start(
    userId: number,
    productId: number,
    row: RestockSubscriptionModel | null,
    transaction: Transaction,
  ): Promise<void> {
    const product = (await this.products.findSaleItems([productId])).get(productId);
    if (!product?.isSellable) throw new NotFoundError('The product was not found.');
    if (product.stock > 0) throw new ConflictError('The product is in stock now.', { reason: 'RESTOCK_AVAILABLE' });
    if (row) {
      await row.update({ isActive: true, cycle: row.cycle + 1, notifiedAt: null }, { transaction });
      return;
    }
    if ((await RestockSubscriptionModel.count({ where: { userId }, transaction })) >= MAX_SUBSCRIPTIONS)
      throw new ConflictError(`Wait for at most ${MAX_SUBSCRIPTIONS} products.`, { reason: 'RESTOCK_LIMIT' });
    await RestockSubscriptionModel.create({ userId, productId }, { transaction });
  }
}
