import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import {
  type IDraftOverview,
  type IMarketingOverview,
  MARKETING_OVERVIEW,
} from '../../../campaigns/ports/marketing-overview.interface.js';
import { GetDraftQuery } from './get-draft.query.js';

@QueryHandler(GetDraftQuery)
export class GetDraftHandler implements IQueryHandler<GetDraftQuery> {
  constructor(@Inject(MARKETING_OVERVIEW) private readonly overview: IMarketingOverview) {}

  async execute({ draftId }: GetDraftQuery): Promise<IDraftOverview> {
    const draft = await this.overview.findDraft(draftId);
    if (!draft) throw new NotFoundError('The draft was not found.');
    return draft;
  }
}
