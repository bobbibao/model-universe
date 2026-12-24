import { Inject, Injectable } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { GetReturnOptionsQuery } from './application/queries/get-return-options/get-return-options.query.js';
import type { IReturnOptionsView } from './application/queries/return.view.js';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { type IReturnRepository, RETURN_REPOSITORY } from './application/ports/return.repository.interface.js';
import type { IReturnProps } from './domain/return.entity.js';

type ICustomerReturn = Pick<IReturnProps, 'id' | 'orderId' | 'status' | 'createdAt'>;

/** What other modules may ask of returns. */
@Injectable()
export class ReturnsFacade {
  constructor(
    private readonly queryBus: QueryBus,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
  ) {}

  /** What this customer asked to return; those that wait for the shop come first. */
  async listOfCustomer(customerUserId: number, page: IPageRequest): Promise<IPage<ICustomerReturn>> {
    const found = await this.returns.search({ customerUserId, ...page });
    const items = found.items.map(({ props: { id, orderId, status, createdAt } }) => ({
      id,
      orderId,
      status,
      createdAt,
    }));
    return { ...found, items };
  }

  /** What this customer can still return of an order; somebody else's order is "not found". */
  getOptions(orderId: number, customerUserId: number): Promise<IReturnOptionsView> {
    return this.queryBus.execute(new GetReturnOptionsQuery(orderId, customerUserId));
  }
}
