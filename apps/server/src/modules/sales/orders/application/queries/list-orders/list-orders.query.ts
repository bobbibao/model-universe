import { Query } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import type { IOrderSearch } from '../../ports/order.reader.interface.js';
import type { IAdminOrderRowView } from '../order.view.js';

/** The orders of the shop, searched, filtered and sorted. */
export class ListOrdersQuery extends Query<IPage<IAdminOrderRowView>> {
  constructor(readonly search: IOrderSearch) {
    super();
  }
}
