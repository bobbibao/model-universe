import { Query } from '@nestjs/cqrs';
import type { IDraftOverview } from '../../../campaigns/ports/marketing-overview.interface.js';

export class GetDraftQuery extends Query<IDraftOverview> {
  constructor(readonly draftId: number) {
    super();
  }
}
