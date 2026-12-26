import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import {
  type IDraftOverview,
  type IMarketingOverview,
  MARKETING_OVERVIEW,
} from '../../../campaigns/ports/marketing-overview.interface.js';
import { ListDraftsQuery } from './list-drafts.query.js';

@QueryHandler(ListDraftsQuery)
export class ListDraftsHandler implements IQueryHandler<ListDraftsQuery> {
  constructor(@Inject(MARKETING_OVERVIEW) private readonly overview: IMarketingOverview) {}

  execute({ page }: ListDraftsQuery): Promise<IPage<IDraftOverview>> {
    return this.overview.listDrafts(page);
  }
}
