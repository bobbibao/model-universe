import { Query } from '@nestjs/cqrs';
import type { ConnectionScope } from '../../../domain/connection-scope.js';
import type { IConnectionSwitch } from '../../ports/connection-switch.repository.interface.js';

interface IConnectionView {
  readonly id: number;
  readonly application: string;
  readonly returnHost: string;
  readonly scopes: readonly ConnectionScope[];
  /** Who allowed it, in whose name it works. */
  readonly allowedBy: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly lastUsedAt: Date | null;
}

export interface IConnectionsView extends IConnectionSwitch {
  /** Whether the server has the key it needs before anybody can turn it on. */
  readonly isConfigured: boolean;
  readonly connections: readonly IConnectionView[];
}

/** The switch and the open connections: all of them for the owner of the shop, their own for another admin. */
export class GetConnectionsQuery extends Query<IConnectionsView> {
  constructor(readonly actor: { readonly userId: number; readonly isOwner: boolean }) {
    super();
  }
}
