import { Query } from '@nestjs/cqrs';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { OrderTab } from '../../ports/order.reader.interface.js';
import type { IOwnOrderView } from '../order.view.js';

/** The orders of a customer, the latest first. */
export class ListOwnOrdersQuery extends Query<IPage<IOwnOrderView>> {
  constructor(
    readonly customerUserId: number,
    readonly tab: OrderTab,
    readonly page: IPageRequest,
  ) {
    super();
  }
}
