import { Query } from '@nestjs/cqrs';
import type { Audience, ConnectionScope } from '../../../domain/connection-scope.js';
import type { IBrowser } from '../../ports/authorization-server.interface.js';

export interface IConnectionRequestView {
  readonly application: string;
  /** Who gets the answer, as opposed to the name anybody can give themselves. */
  readonly returnHost: string;
  /** The answer goes to a program on the computer of the person. */
  readonly isOnOwnComputer: boolean;
  readonly scopes: readonly ConnectionScope[];
}

/** What the person is asked before an application gets in. */
export class GetConnectionRequestQuery extends Query<IConnectionRequestView> {
  constructor(
    readonly requestId: string,
    readonly audience: Audience,
    readonly browser: IBrowser,
  ) {
    super();
  }
}
