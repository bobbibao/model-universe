import { Query } from '@nestjs/cqrs';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IDraftOverview } from '../../../campaigns/ports/marketing-overview.interface.js';

export class ListDraftsQuery extends Query<IPage<IDraftOverview>> {
  constructor(readonly page: IPageRequest) {
    super();
  }
}
