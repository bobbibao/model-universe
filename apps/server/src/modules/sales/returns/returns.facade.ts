import { Inject, Injectable } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { type IReturnRepository, RETURN_REPOSITORY } from './application/ports/return.repository.interface.js';
import { GetReturnOptionsQuery } from './application/queries/get-return-options/get-return-options.query.js';
import type { IReturnOptionsView } from './application/queries/return.view.js';

/** What other modules may ask of returns. */
@Injectable()
export class ReturnsFacade {
  constructor(
    private readonly queryBus: QueryBus,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
  ) {}

  /** The orders this customer asked to return something of, the latest request first. */
  async listOrdersOf(customerUserId: number): Promise<{ readonly orderId: number; readonly isWaiting: boolean }[]> {
    return (await this.returns.listOrdersOf(customerUserId)).toReversed();
  }

  /** What this customer can still return of an order; somebody else's order is "not found". */
  getOptions(orderId: number, customerUserId: number): Promise<IReturnOptionsView> {
    return this.queryBus.execute(new GetReturnOptionsQuery(orderId, customerUserId));
  }
}
