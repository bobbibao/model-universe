import { Query } from '@nestjs/cqrs';
import type { IAdminReturnView } from '../return.view.js';

/** Everything about a return, for the admin; staff get it `withoutMoneyWork`. */
export class GetReturnQuery extends Query<IAdminReturnView> {
  constructor(readonly returnId: number) {
    super();
  }
}
