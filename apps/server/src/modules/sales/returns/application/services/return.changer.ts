import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { type IOrder, OrdersFacade } from '../../../orders/index.js';
import type { ReturnRequest } from '../../domain/return.entity.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../ports/return.repository.interface.js';

export const returnNotFound = () => new NotFoundError('The return was not found.');

/** Locks the order of a return, then the return: everybody takes them in this order, and products last. */
@Injectable()
export class ReturnChanger {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    private readonly orders: OrdersFacade,
  ) {}

  /** Saves the return after `work`. `customerUserId`: only a return of this customer is found. */
  change(
    returnId: number,
    work: (request: ReturnRequest, order: IOrder, transaction: ITransaction) => Promise<void>,
    {
      customerUserId,
      before,
    }: {
      readonly customerUserId?: number;
      /** What has to be locked before the order. */
      readonly before?: ((transaction: ITransaction) => Promise<void>) | undefined;
    } = {},
  ): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const found = (await this.returns.find(returnId, transaction))?.props;
      if (!found || (customerUserId !== undefined && found.customerUserId !== customerUserId)) throw returnNotFound();
      await before?.(transaction);
      const order = (await this.orders.lock([found.orderId], transaction)).get(found.orderId);
      const request = await this.returns.lock(returnId, transaction);
      if (!order || !request) throw returnNotFound();
      await work(request, order, transaction);
      await this.returns.save(request, transaction);
    });
  }
}
