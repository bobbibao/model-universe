import { Query } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import type { IReturnSearch } from '../../ports/return.repository.interface.js';
import type { IAdminReturnRowView } from '../return.view.js';

export class ListReturnsQuery extends Query<IPage<IAdminReturnRowView>> {
  constructor(readonly search: IReturnSearch) {
    super();
  }
}
