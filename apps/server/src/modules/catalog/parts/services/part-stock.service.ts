import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { addDays, businessTime } from '#common/domain/business-day.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { type AdjustmentReason, StockFacade } from '../../inventory/index.js';
import { PartProductsFacade } from '../../products/index.js';
import {
  type CountPartDto,
  type IssuePartDto,
  type ListMovementsDto,
  movementCauseOf,
  type MovementPageDto,
  type PartStockDto,
  type ReceivePartDto,
} from '../dto/part-stock.dto.js';
import { PartSearchRepository } from '../repositories/part-search.repository.js';
import type { IPartUser } from '../policies/part-rights.policy.js';
import { PartRecords } from './part.records.js';

/** Units of parts come and go through the stock of the shop, which keeps every change and what the units cost. */
@Injectable()
export class PartStockService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly records: PartRecords,
    private readonly products: PartProductsFacade,
    private readonly stock: StockFacade,
    private readonly search: PartSearchRepository,
  ) {}

  /** The same key of the same person is the same receipt. A part that was sold out is on sale again. */
  receive(partId: number, receipt: ReceivePartDto, user: IPartUser, requestKey: string): Promise<PartStockDto> {
    const { quantity, unitCostVnd, source, supplierId, location, note } = receipt;
    return this.change(partId, async (transaction) => {
      const line = { productId: partId, quantity, importPriceVnd: unitCostVnd ?? 0, location };
      const request = { createdByUserId: user.userId, requestKey };
      await this.stock.receive({ supplierId, source, note, items: [line] }, request, transaction);
      if (location !== null) await this.records.move(partId, location, transaction);
    });
  }

  /** Units leave without an order: broken, lost, given away. */
  issue(partId: number, issue: IssuePartDto, { userId }: IPartUser): Promise<PartStockDto> {
    const { quantity, expectedStock, reason, note } = issue;
    if (quantity > expectedStock) throw new ConflictError('There are not that many units.', { reason: 'STOCK_RANGE' });
    return this.correct(partId, { stock: expectedStock - quantity, expectedStock, reason, note }, userId);
  }

  count(partId: number, count: CountPartDto, { userId }: IPartUser): Promise<PartStockDto> {
    return this.correct(partId, count, userId);
  }

  /** Every change of the stock, the newest first. */
  async listMovements(
    { page, perPage, partId, q, direction, from, to }: ListMovementsDto,
    user: IPartUser,
  ): Promise<MovementPageDto> {
    const productIds = partId === undefined ? await this.search.listIds({ search: q }, 'staff') : [partId];
    const movements = await this.stock.listMovements(
      {
        ...{ productIds, direction },
        after: from === undefined ? undefined : businessTime(from),
        before: to === undefined ? undefined : businessTime(addDays(to, 1)),
      },
      { page, perPage },
    );
    const parts = await this.products.find([...new Set(movements.items.map(({ productId }) => productId))]);
    const items = movements.items.flatMap(({ productId, cause, unitCostVnd, createdAt, ...movement }) => {
      const part = parts.get(productId);
      if (!part) return [];
      const { id, sku, name, imageUrl } = part;
      return {
        ...movement,
        ...{ part: { id, sku, name, imageUrl }, cause: movementCauseOf(cause), createdAt: createdAt.toISOString() },
        unitCostVnd: user.maySeeCosts ? unitCostVnd : null,
      };
    });
    return { items, page, perPage, total: movements.total };
  }

  private correct(
    productId: number,
    { reason, ...count }: Omit<CountPartDto, 'reason'> & { readonly reason: AdjustmentReason },
    adjustedByUserId: number,
  ): Promise<PartStockDto> {
    return this.change(productId, async (transaction) => {
      await this.stock.correct({ ...count, reason, productId, adjustedByUserId }, transaction);
    });
  }

  private change(partId: number, work: (transaction: ITransaction) => Promise<void>): Promise<PartStockDto> {
    return this.unitOfWork.run(async (transaction) => {
      if (!(await this.products.find([partId], transaction)).has(partId))
        throw new NotFoundError('The part was not found.');
      await work(transaction);
      const stock = (await this.products.find([partId], transaction)).get(partId)?.stock ?? 0;
      return { partId, stock };
    });
  }
}
