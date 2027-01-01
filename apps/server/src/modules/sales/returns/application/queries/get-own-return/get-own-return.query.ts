import { Query } from '@nestjs/cqrs';
import type { IReturnDetailView } from '../return.view.js';

export class GetOwnReturnQuery extends Query<IReturnDetailView> {
  constructor(
    readonly returnId: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
